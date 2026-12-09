import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type { AgentRunRecord, ReliefCenter, WeatherObservation } from '../types/domain.ts';
import { fetchOpenMeteoForCenter } from '../services/geoService.ts';
import { requestGeminiWeatherBrief } from '../services/geminiService.ts';

export interface WeatherAgentResult {
  observations: WeatherObservation[];
  highestRisk: 'high' | 'moderate' | 'low';
  operationalSummary: string;
  runRecord: AgentRunRecord;
}

export async function runWeatherIntelligenceAgent(
  store: ResqGridStore,
  orchestrationId: string,
  targetCenters?: ReliefCenter[]
): Promise<WeatherAgentResult> {
  const startedAt = new Date();
  const centers = targetCenters && targetCenters.length > 0 ? targetCenters : store.reliefCenters;
  const forceSimulated = store.simulation.useSimulatedWeather;

  const observations = await Promise.all(
    centers.map((center) => fetchOpenMeteoForCenter(center, forceSimulated))
  );

  // Merge latest observations into store
  for (const obs of observations) {
    const existingIdx = store.weatherObservations.findIndex(
      (w) => w.reliefCenterId === obs.reliefCenterId
    );
    if (existingIdx >= 0) {
      store.weatherObservations[existingIdx] = obs;
    } else {
      store.weatherObservations.push(obs);
    }
  }

  const highestRisk: 'high' | 'moderate' | 'low' = observations.some((o) => o.riskLevel === 'high')
    ? 'high'
    : observations.some((o) => o.riskLevel === 'moderate')
      ? 'moderate'
      : 'low';

  const geminiBrief = await requestGeminiWeatherBrief({
    centers: observations.map((o) => ({
      name: o.reliefCenterName,
      precipitationMm: o.precipitationMm,
      rainfallNext24hMm: o.rainfallNext24hMm,
      windSpeedKmh: o.windSpeedKmh,
      riskLevel: o.riskLevel,
      source: o.dataSource,
    })),
  });

  const operationalSummary =
    geminiBrief.data?.operationalSummary ||
    `Analyzed ${observations.length} relief centers. Highest weather risk is ${highestRisk.toUpperCase()}. Weather data indicates precipitation/wind conditions only and does not prove road safety or flood depth.`;

  const errors = observations
    .filter((o) => o.apiError)
    .map((o) => `${o.reliefCenterName}: ${o.apiError}`);

  const decisions = observations.map(
    (o) =>
      `${o.reliefCenterName}: ${o.riskLevel.toUpperCase()} risk (${o.precipitationMm} mm/h, wind ${o.windSpeedKmh} km/h, source: ${o.dataSource === 'open_meteo_live' ? 'Open-Meteo Live' : 'SIMULATED'})`
  );

  const completedAt = new Date();
  const runRecord: AgentRunRecord = {
    id: crypto.randomUUID(),
    orchestrationId,
    agentName: 'Weather Intelligence Agent',
    status: 'Completed',
    currentTask: `Meteorological assessment across ${observations.length} relief center(s)`,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
    inputSummary: {
      centerCount: centers.length,
      forceSimulatedWeather: forceSimulated,
    },
    outputSummary: {
      highestRisk,
      operationalSummary,
      liveCount: observations.filter((o) => o.dataSource === 'open_meteo_live').length,
      simulatedCount: observations.filter((o) => o.dataSource === 'simulated_weather').length,
    },
    decisions,
    errors,
    usedGemini: geminiBrief.usedGemini,
    aiFallbackReason: geminiBrief.fallbackReason,
    dataSource: observations.every((o) => o.dataSource === 'open_meteo_live')
      ? 'live_api'
      : 'simulated',
  };

  store.recordAgentRun(runRecord);
  return { observations, highestRisk, operationalSummary, runRecord };
}
