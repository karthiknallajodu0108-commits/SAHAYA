import { useEffect } from 'react';
import { motion } from 'motion/react';
import { CloudRain, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  EmptyState,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatDateTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';

export function WeatherPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();

  const observations = workspace?.weatherObservations ?? [];
  const useSimulatedWeather = workspace?.simulation.useSimulatedWeather ?? false;

  const fetchWeather = (simulated: boolean) =>
    runAction(
      'weather-refresh',
      () =>
        apiRequest('/api/weather/refresh', {
          method: 'POST',
          body: { useSimulatedWeather: simulated },
        }),
      simulated
        ? 'Loaded SIMULATED flood weather observations.'
        : 'Refreshed live weather forecasts from Open-Meteo.'
    );

  // Auto-fetch live Open-Meteo weather once when opening page if empty
  useEffect(() => {
    if (workspace && workspace.weatherObservations.length === 0 && !busyAction) {
      void fetchWeather(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.weatherObservations.length]);

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Weather Intelligence"
        description="Meteorological rainfall and wind analysis associated with each relief center via Open-Meteo. Weather data reflects atmospheric conditions only and does not prove road safety or flood depth."
        provenance={
          <ProvenanceLabel
            source={
              observations.length > 0 && observations.every((o) => o.dataSource === 'open_meteo_live')
                ? 'open_meteo_live'
                : 'simulated_weather'
            }
          />
        }
        actions={
          <>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => fetchWeather(!useSimulatedWeather)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap"
            >
              {useSimulatedWeather ? 'Switch to Live Open-Meteo' : 'Use SIMULATED Storm Weather'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => fetchWeather(useSimulatedWeather)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {busyAction === 'weather-refresh' ? 'Refreshing...' : 'Refresh Forecast'}
            </button>
          </>
        }
      />

      {observations.length === 0 ? (
        <GlassPanel>
          <EmptyState
            title="No weather observations loaded"
            description="Fetch live Open-Meteo weather data or activate the clearly labeled simulated storm profile."
            action={
              <button
                type="button"
                onClick={() => fetchWeather(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-xl"
              >
                <CloudRain className="w-4 h-4" />
                Fetch Open-Meteo Forecast
              </button>
            }
          />
        </GlassPanel>
      ) : (
        <div className="space-y-6">
          {/* Center Observation Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {observations.map((obs) => (
              <GlassPanel key={obs.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        {obs.reliefCenterName}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">{obs.conditionSummary}</p>
                    </div>
                    <StatusText
                      label={`${obs.riskLevel.toUpperCase()} RISK`}
                      tone={
                        obs.riskLevel === 'high'
                          ? 'danger'
                          : obs.riskLevel === 'moderate'
                            ? 'warning'
                            : 'success'
                      }
                    />
                  </div>

                  {obs.apiError && (
                    <p className="mt-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      Open-Meteo API error: {obs.apiError}
                    </p>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t border-slate-200/70">
                    <div>
                      <p className="text-[11px] text-slate-500">Current Rainfall</p>
                      <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {obs.precipitationMm} mm/h
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">24h Forecast Rain</p>
                      <p className="font-mono text-lg font-bold text-sky-700 tabular-nums">
                        {obs.rainfallNext24hMm} mm
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Wind / Gusts</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {obs.windSpeedKmh} / {obs.windGustsKmh} km/h
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Temperature</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {obs.temperatureC} °C
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/70 space-y-1.5">
                  <p className="text-xs text-slate-600 leading-relaxed">{obs.riskNotes}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <ProvenanceLabel source={obs.dataSource} />
                    <span className="font-mono tabular-nums">{formatDateTime(obs.observedAt)}</span>
                  </div>
                </div>
              </GlassPanel>
            ))}
          </div>

          {/* Hourly Rainfall & Wind Chart for Primary Center */}
          <GlassPanel className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  12-Hour Precipitation &amp; Wind Trend — {observations[0].reliefCenterName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{observations[0].disclaimer}</p>
              </div>
              <ProvenanceLabel source={observations[0].dataSource} />
            </div>

            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={observations[0].hourlyForecast.map((h) => ({
                    hour: new Date(h.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    precipitationMm: h.precipitationMm,
                    windSpeedKmh: h.windSpeedKmh,
                  }))}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="precipitationMm"
                    name="Precipitation (mm)"
                    stroke="#0284C7"
                    fill="#BAE6FD"
                    fillOpacity={0.55}
                  />
                  <Area
                    type="monotone"
                    dataKey="windSpeedKmh"
                    name="Wind Speed (km/h)"
                    stroke="#0891B2"
                    fill="#A5F3FC"
                    fillOpacity={0.3}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassPanel>
        </div>
      )}
    </motion.div>
  );
}
