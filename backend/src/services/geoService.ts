import crypto from 'node:crypto';
import type { CandidateRoute, ReliefCenter, RoadHazard, WeatherObservation } from '../types/domain.ts';
import { loadEnv } from '../utils/env.ts';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function wmoCodeToCondition(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy to overcast';
  if (code <= 48) return 'Fog / low visibility';
  if (code <= 57) return 'Drizzle';
  if (code <= 65) return 'Moderate to heavy rain';
  if (code <= 67) return 'Freezing rain';
  if (code <= 77) return 'Snow / sleet';
  if (code <= 82) return 'Heavy rain showers';
  if (code >= 95) return 'Thunderstorm activity';
  return 'Mixed precipitation';
}

export function classifyWeatherRisk(
  precipMm: number,
  rain24hMm: number,
  windKmh: number,
  gustsKmh: number
): { riskLevel: 'high' | 'moderate' | 'low'; notes: string } {
  if (precipMm >= 8 || rain24hMm >= 40 || windKmh >= 45 || gustsKmh >= 65) {
    return {
      riskLevel: 'high',
      notes:
        'Elevated rainfall or wind gusts detected. Expect potential loading delays, low visibility, and heightened watershed runoff risk.',
    };
  }
  if (precipMm >= 2 || rain24hMm >= 15 || windKmh >= 25 || gustsKmh >= 40) {
    return {
      riskLevel: 'moderate',
      notes:
        'Active precipitation or breezy conditions. Allow extra transit buffer and monitor local civil advisories.',
    };
  }
  return {
    riskLevel: 'low',
    notes:
      'Mild current meteorological conditions. Continue verifying local ground reports before dispatch.',
  };
}

const WEATHER_DISCLAIMER =
  'Meteorological forecast data indicates atmospheric rainfall and wind conditions only; it does not prove road safety, bridge integrity, or local flood depth.';

const ROUTE_DISCLAIMER =
  'Candidate route calculated from OpenStreetMap road topology; it does not guarantee verified road safety or real-time passability.';

export function buildSimulatedFloodWeather(center: ReliefCenter): WeatherObservation {
  const now = new Date();
  const isLowElevation = center.elevationMeters < 15;
  const precip = isLowElevation ? 11.4 : 5.2;
  const rain24h = isLowElevation ? 62.5 : 31.8;
  const wind = isLowElevation ? 48.2 : 34.6;
  const gusts = isLowElevation ? 68.5 : 51.0;
  const temp = isLowElevation ? 12.6 : 11.2;
  const risk = classifyWeatherRisk(precip, rain24h, wind, gusts);

  const hourlyForecast = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(now.getTime() + i * 3600_000);
    const wave = Math.sin((i / 12) * Math.PI);
    return {
      time: dt.toISOString(),
      precipitationMm: Number((precip * (0.65 + 0.55 * wave)).toFixed(1)),
      windSpeedKmh: Number((wind * (0.85 + 0.25 * wave)).toFixed(1)),
      temperatureC: Number((temp - i * 0.15).toFixed(1)),
    };
  });

  return {
    id: crypto.randomUUID(),
    reliefCenterId: center.id,
    reliefCenterName: center.name,
    lat: center.lat,
    lng: center.lng,
    temperatureC: temp,
    precipitationMm: precip,
    rainfallNext24hMm: rain24h,
    windSpeedKmh: wind,
    windGustsKmh: gusts,
    weatherCode: 65,
    conditionSummary: 'SIMULATED — Heavy atmospheric river rainfall',
    riskLevel: risk.riskLevel,
    riskNotes: `[SIMULATED FLOOD WEATHER] ${risk.notes}`,
    disclaimer: WEATHER_DISCLAIMER,
    hourlyForecast,
    observedAt: now.toISOString(),
    dataSource: 'simulated_weather',
    apiError: null,
  };
}

export async function fetchOpenMeteoForCenter(
  center: ReliefCenter,
  forceSimulated = false
): Promise<WeatherObservation> {
  if (forceSimulated) {
    return buildSimulatedFloodWeather(center);
  }

  const { openMeteoBaseUrl } = loadEnv();
  const url = `${openMeteoBaseUrl}/forecast?latitude=${encodeURIComponent(center.lat)}&longitude=${encodeURIComponent(center.lng)}&current=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code&hourly=temperature_2m,precipitation,wind_speed_10m&forecast_days=1&timezone=auto`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation?: number;
        wind_speed_10m?: number;
        wind_gusts_10m?: number;
        weather_code?: number;
        time?: string;
      };
      hourly?: {
        time?: string[];
        precipitation?: number[];
        wind_speed_10m?: number[];
        temperature_2m?: number[];
      };
    };

    const precip = Number(data.current?.precipitation ?? 0);
    const wind = Number(data.current?.wind_speed_10m ?? 0);
    const gusts = Number(data.current?.wind_gusts_10m ?? wind);
    const temp = Number(data.current?.temperature_2m ?? 15);
    const code = Number(data.current?.weather_code ?? 0);

    const times = data.hourly?.time ?? [];
    const precips = data.hourly?.precipitation ?? [];
    const winds = data.hourly?.wind_speed_10m ?? [];
    const temps = data.hourly?.temperature_2m ?? [];

    const rain24h = Number(precips.slice(0, 24).reduce((sum, v) => sum + Number(v || 0), 0).toFixed(1));
    const hourlyForecast = times.slice(0, 12).map((t, idx) => ({
      time: t,
      precipitationMm: Number((precips[idx] ?? 0).toFixed(1)),
      windSpeedKmh: Number((winds[idx] ?? 0).toFixed(1)),
      temperatureC: Number((temps[idx] ?? temp).toFixed(1)),
    }));

    const risk = classifyWeatherRisk(precip, rain24h, wind, gusts);

    return {
      id: crypto.randomUUID(),
      reliefCenterId: center.id,
      reliefCenterName: center.name,
      lat: center.lat,
      lng: center.lng,
      temperatureC: Number(temp.toFixed(1)),
      precipitationMm: Number(precip.toFixed(1)),
      rainfallNext24hMm: rain24h,
      windSpeedKmh: Number(wind.toFixed(1)),
      windGustsKmh: Number(gusts.toFixed(1)),
      weatherCode: code,
      conditionSummary: wmoCodeToCondition(code),
      riskLevel: risk.riskLevel,
      riskNotes: risk.notes,
      disclaimer: WEATHER_DISCLAIMER,
      hourlyForecast,
      observedAt: new Date().toISOString(),
      dataSource: 'open_meteo_live',
      apiError: null,
    };
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'Unable to reach Open-Meteo API';
    // Honest error reporting — never pretend fallback data is live Open-Meteo data
    const fallback = buildSimulatedFloodWeather(center);
    return {
      ...fallback,
      conditionSummary: 'Open-Meteo unreachable — SIMULATED fallback active',
      riskNotes: `Live Open-Meteo API request failed (${errMessage}). Displaying clearly labeled SIMULATED flood weather for continuity.`,
      apiError: errMessage,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function evaluateRouteHazards(
  geometry: [number, number][],
  hazards: RoadHazard[]
): string[] {
  const warnings: string[] = [];
  const activeHazards = hazards.filter((h) => h.active);

  for (const hazard of activeHazards) {
    const radiusKm = Math.max(hazard.radiusMeters / 1000, 0.35);
    const hits = geometry.some(
      ([lat, lng]) => haversineKm(lat, lng, hazard.lat, hazard.lng) <= radiusKm + 0.45
    );
    if (hits) {
      warnings.push(
        `${hazard.title} (${hazard.hazardType.replace('_', ' ')}, ${hazard.severity} severity)`
      );
    }
  }
  return warnings;
}

function buildFallbackCorridor(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number,
  hazards: RoadHazard[],
  offsetDeg = 0,
  label = 'Primary Corridor (Simulated Fallback)'
): CandidateRoute {
  const steps = 12;
  const geometry: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arc = Math.sin(t * Math.PI) * offsetDeg;
    geometry.push([
      Number((originLat + (destLat - originLat) * t + arc).toFixed(5)),
      Number((originLng + (destLng - originLng) * t - arc * 0.7).toFixed(5)),
    ]);
  }
  const straightKm = haversineKm(originLat, originLng, destLat, destLng);
  const distanceKm = Number((straightKm * (1.28 + Math.abs(offsetDeg) * 18)).toFixed(2));
  const durationMinutes = Number(((distanceKm / 42) * 60).toFixed(1));
  const hazardWarnings = evaluateRouteHazards(geometry, hazards);

  return {
    id: crypto.randomUUID(),
    originLat,
    originLng,
    destinationLat: destLat,
    destinationLng: destLng,
    distanceKm,
    durationMinutes: Number((durationMinutes + hazardWarnings.length * 14).toFixed(1)),
    geometry,
    hazardWarnings,
    routeLabel: label,
    source: 'osrm_fallback_simulated',
    disclaimer: ROUTE_DISCLAIMER,
  };
}

export async function calculateOsrmCandidateRoutes(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number,
  hazards: RoadHazard[]
): Promise<{ routes: CandidateRoute[]; osrmError: string | null }> {
  const { osrmBaseUrl } = loadEnv();
  const url = `${osrmBaseUrl}/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson&alternatives=true`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: [number, number][] };
      }>;
    };

    if (!data.routes || data.routes.length === 0) {
      throw new Error('OSRM returned no candidate routes');
    }

    const candidates: CandidateRoute[] = data.routes.slice(0, 3).map((r, idx) => {
      const coords: [number, number][] = (r.geometry?.coordinates ?? []).map(([lng, lat]) => [
        lat,
        lng,
      ]);
      const hazardWarnings = evaluateRouteHazards(coords, hazards);
      const distanceKm = Number((r.distance / 1000).toFixed(2));
      const baseMinutes = r.duration / 60;
      const durationMinutes = Number((baseMinutes + hazardWarnings.length * 12).toFixed(1));

      return {
        id: crypto.randomUUID(),
        originLat,
        originLng,
        destinationLat: destLat,
        destinationLng: destLng,
        distanceKm,
        durationMinutes,
        geometry: coords.length >= 2 ? coords : [[originLat, originLng], [destLat, destLng]],
        hazardWarnings,
        routeLabel: idx === 0 ? 'Primary OSRM Route' : `Alternative OSRM Route ${idx}`,
        source: 'osrm_live',
        disclaimer: ROUTE_DISCLAIMER,
      };
    });

    // If only 1 route came back and it hits a hazard, also synthesize an explicit bypass candidate
    if (candidates.length === 1 && candidates[0].hazardWarnings.length > 0) {
      candidates.push(
        buildFallbackCorridor(
          originLat,
          originLng,
          destLat,
          destLng,
          hazards,
          0.025,
          'Bypass Candidate (Simulated Detour)'
        )
      );
    }

    // Prefer fewer hazard warnings, then shorter duration
    candidates.sort((a, b) => {
      if (a.hazardWarnings.length !== b.hazardWarnings.length) {
        return a.hazardWarnings.length - b.hazardWarnings.length;
      }
      return a.durationMinutes - b.durationMinutes;
    });

    return { routes: candidates, osrmError: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OSRM routing unavailable';
    const primary = buildFallbackCorridor(
      originLat,
      originLng,
      destLat,
      destLng,
      hazards,
      0.008,
      'Primary Corridor (OSRM Fallback — Simulated)'
    );
    const alternate = buildFallbackCorridor(
      originLat,
      originLng,
      destLat,
      destLng,
      hazards,
      -0.024,
      'Detour Corridor (OSRM Fallback — Simulated)'
    );
    const routes = [primary, alternate].sort((a, b) => {
      if (a.hazardWarnings.length !== b.hazardWarnings.length) {
        return a.hazardWarnings.length - b.hazardWarnings.length;
      }
      return a.durationMinutes - b.durationMinutes;
    });
    return { routes, osrmError: msg };
  } finally {
    clearTimeout(timeout);
  }
}

export async function geocodeAddressNominatim(
  query: string
): Promise<{ lat: number; lng: number; displayName: string; source: 'nominatim_live' } | null> {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 200) return null;

  const { nominatimBaseUrl } = loadEnv();
  const url = `${nominatimBaseUrl}/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SAHAYA-Emergency-Logistics/1.0',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (!data.length) return null;
    return {
      lat: Number(data[0].lat),
      lng: Number(data[0].lon),
      displayName: data[0].display_name,
      source: 'nominatim_live',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
