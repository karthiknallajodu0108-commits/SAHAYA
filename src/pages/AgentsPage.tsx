import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ChevronDown, ChevronRight, Play, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  EmptyState,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatShortTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';
import type { AgentName } from '../types/resqgrid';

const AGENT_ORDER: AgentName[] = [
  'Master Orchestrator',
  'Weather Intelligence Agent',
  'Supply Intelligence Agent',
  'Fleet Management Agent',
  'Route Intelligence Agent',
  'Optimization Agent',
  'Delivery Operations Agent',
];

const AGENT_ROLES: Record<AgentName, string> = {
  'Master Orchestrator': 'Coordinates all 6 agents through the 13-step relief logistics lifecycle.',
  'Weather Intelligence Agent': 'Retrieves Open-Meteo forecasts, rainfall/wind metrics, and structured risk advisories.',
  'Supply Intelligence Agent': 'Inspects supplier stock, calculates available quantities, and flags shortages.',
  'Fleet Management Agent': 'Evaluates vehicle availability, capacity, payload limits, and cargo type fit.',
  'Route Intelligence Agent': 'Computes OSRM candidate routes against recorded road hazards and closures.',
  'Optimization Agent': 'Combines Gemini advisory scoring with mandatory deterministic backend constraint validation.',
  'Delivery Operations Agent': 'Executes atomic stock reservations, assigns vehicles, and tracks simulated deliveries.',
};

export function AgentsPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [selectedAgent, setSelectedAgent] = useState<AgentName>('Master Orchestrator');
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const { latestAgents, agentRuns, agentMessages } = workspace;
  const activeRun = latestAgents[selectedAgent];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="AI Agent Center"
        description="Inspect agent status, deterministic decision validations, and inter-agent communication across the Master Orchestrator and all six specialized agents."
        provenance={
          <ProvenanceLabel
            source={workspace.system.geminiConfigured ? 'ai_recommendation' : 'database'}
          />
        }
        actions={
          <>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction(
                  'agent-reopt',
                  () =>
                    apiRequest('/api/orchestrator/reoptimize', {
                      method: 'POST',
                      body: { reason: 'Agent Center reoptimization run' },
                    }),
                  'Reoptimization pipeline completed.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reoptimize
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction(
                  'agent-run',
                  () =>
                    apiRequest('/api/orchestrator/run', {
                      method: 'POST',
                      body: { reason: 'Agent Center manual orchestration' },
                    }),
                  'All 6 agents executed under Master Orchestrator.'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Execute Pipeline
            </button>
          </>
        }
      />

      {/* 7-Agent Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {AGENT_ORDER.map((name) => {
          const run = latestAgents[name];
          const isSelected = selectedAgent === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedAgent(name)}
              className={`text-left p-4 rounded-2xl transition-all border ${
                isSelected
                  ? 'bg-white border-sky-400 shadow-sm ring-2 ring-sky-500/15'
                  : 'glass-surface hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 truncate">{name}</span>
                <StatusText
                  label={run ? run.status : 'Idle'}
                  tone={
                    run?.status === 'Completed'
                      ? 'success'
                      : run?.status === 'Failed'
                        ? 'danger'
                        : run?.status === 'Running'
                          ? 'info'
                          : 'neutral'
                  }
                />
              </div>
              <p className="mt-2 text-xs text-slate-500 line-clamp-2 min-h-[32px]">
                {run ? run.currentTask : AGENT_ROLES[name]}
              </p>
              <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                <span>{run ? `${run.durationMs}ms` : 'No runs yet'}</span>
                <span>{run ? formatShortTime(run.completedAt) : '—'}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Agent Deep Inspector */}
      <GlassPanel className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200/70">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{selectedAgent}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{AGENT_ROLES[selectedAgent]}</p>
          </div>
          {activeRun && (
            <div className="flex items-center gap-3 text-xs font-mono text-slate-500 tabular-nums">
              <span>Duration: {activeRun.durationMs}ms</span>
              <span>·</span>
              <span>Gemini AI: {activeRun.usedGemini ? 'Active' : 'Deterministic'}</span>
            </div>
          )}
        </div>

        {!activeRun ? (
          <EmptyState
            title="Agent is currently Idle"
            description="Run the Master Orchestrator or Start the Flood Simulation to inspect decisions and validations for this agent."
          />
        ) : (
          <div className="pt-5">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">Decisions &amp; Validation</h3>
            {activeRun.decisions.length === 0 ? (
              <p className="text-xs text-slate-500">No decision entries recorded for this run.</p>
            ) : (
              <ul className="space-y-2 text-sm text-slate-700">
                {activeRun.decisions.map((d, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 leading-relaxed py-1.5 px-3 rounded-xl bg-slate-50/80 border border-slate-200/70"
                  >
                    <span className="text-sky-600 font-semibold mt-0.5">•</span>
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            )}
            {activeRun.aiFallbackReason && (
              <p className="mt-3 text-xs text-amber-700">{activeRun.aiFallbackReason}</p>
            )}
            {activeRun.errors.length > 0 && (
              <div className="mt-3 text-xs text-rose-700 space-y-1">
                {activeRun.errors.map((err, i) => (
                  <p key={i}>Error: {err}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </GlassPanel>

      {/* Execution Timeline & Agent Communication Viewer */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Execution Timeline</h2>
          {agentRuns.length === 0 ? (
            <EmptyState
              title="No execution history recorded"
              description="Click Execute Pipeline above to run a complete 13-step orchestration workflow."
            />
          ) : (
            <div className="divide-y divide-slate-200/70 max-h-[420px] overflow-y-auto pr-1">
              {agentRuns.slice(0, 25).map((run) => {
                const open = expandedRunId === run.id;
                return (
                  <div key={run.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRunId(open ? null : run.id)}
                      className="w-full flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {open ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {run.agentName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{run.currentTask}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <StatusText
                          label={run.status}
                          tone={run.status === 'Completed' ? 'success' : 'danger'}
                        />
                        <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {run.durationMs}ms · {formatShortTime(run.startedAt)}
                        </p>
                      </div>
                    </button>
                    {open && (
                      <div className="mt-2.5 ml-6 text-xs text-slate-600 space-y-1.5">
                        {run.decisions.map((d, idx) => (
                          <p key={idx}>• {d}</p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </GlassPanel>

        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Inter-Agent Communication Viewer
          </h2>
          {agentMessages.length === 0 ? (
            <EmptyState
              title="No agent handoff messages yet"
              description="When the Master Orchestrator runs, structured handoff messages between agents appear here."
            />
          ) : (
            <div className="divide-y divide-slate-200/70 max-h-[420px] overflow-y-auto pr-1">
              {agentMessages.slice(0, 30).map((m) => (
                <div key={m.id} className="py-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 min-w-0 truncate">
                      <span className="truncate">{m.fromAgent}</span>
                      <ArrowRight className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="truncate text-sky-800">{m.toAgent}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatShortTime(m.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{m.summary}</p>
                </div>
              ))}
            </div>
          )}
        </GlassPanel>
      </div>
    </motion.div>
  );
}
