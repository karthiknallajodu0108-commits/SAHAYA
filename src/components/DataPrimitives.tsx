import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { DataProvenance } from '../types/resqgrid';

/**
 * Clean, zero-pill typographic data provenance label.
 * Clearly distinguishes Live API, Database, Simulated, and AI-generated recommendations.
 */
export function ProvenanceLabel({ source }: { source: DataProvenance | 'open_meteo_live' | 'simulated_weather' | 'osrm_live' | 'osrm_fallback_simulated' }) {
  const map: Record<string, { text: string; color: string }> = {
    live_api: { text: 'Live API', color: 'text-emerald-700' },
    open_meteo_live: { text: 'Live Open-Meteo API', color: 'text-emerald-700' },
    osrm_live: { text: 'Live OSRM Route', color: 'text-emerald-700' },
    database: { text: 'Database Record', color: 'text-sky-700' },
    simulated: { text: 'Simulated Data', color: 'text-amber-700' },
    simulated_weather: { text: 'SIMULATED Weather', color: 'text-amber-700' },
    osrm_fallback_simulated: { text: 'Simulated Fallback Route', color: 'text-amber-700' },
    ai_recommendation: { text: 'AI Recommendation (Validated)', color: 'text-blue-700' },
  };
  const info = map[source] || { text: source, color: 'text-slate-600' };
  return (
    <span className={`font-mono text-[11px] font-medium tracking-tight ${info.color}`}>
      {info.text}
    </span>
  );
}

/**
 * Semantic text status indicator (zero-pill discipline: color paired with explicit text, never candy capsules).
 */
export function StatusText({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const toneClasses: Record<string, string> = {
    neutral: 'text-slate-600',
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-rose-700',
    info: 'text-sky-700',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${toneClasses[tone]}`}>
      {label}
    </span>
  );
}

export function GlassPanel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <section className={`glass-surface rounded-2xl ${className}`}>{children}</section>;
}

export function PageHeader({
  title,
  description,
  provenance,
  actions,
}: {
  title: string;
  description: string;
  provenance?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          {provenance && (
            <>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              {provenance}
            </>
          )}
        </div>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl leading-relaxed">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="glass-surface rounded-2xl p-6 space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 rounded-lg bg-slate-200/60 animate-pulse" />
      ))}
    </div>
  );
}

export function ErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="glass-surface rounded-2xl p-5 flex items-start justify-between gap-4 border-rose-200 bg-rose-50/60">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-rose-900">Operational data notice</p>
          <p className="text-sm text-rose-800/90 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-800 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
