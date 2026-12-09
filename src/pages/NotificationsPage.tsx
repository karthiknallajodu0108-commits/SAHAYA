import { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCheck } from 'lucide-react';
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

export function NotificationsPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [filter, setFilter] = useState<'all' | 'unread' | 'critical' | 'warning'>('all');

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={5} />;
  if (!workspace) return null;

  const list = workspace.notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'critical') return n.severity === 'critical';
    if (filter === 'warning') return n.severity === 'warning';
    return true;
  });

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Operational alerts from the Master Orchestrator, inventory shortage watchers, weather risk changes, and dynamic simulation events."
        actions={
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction(
                'mark-all-read',
                () => apiRequest('/api/notifications/mark-all-read', { method: 'POST' }),
                'All notifications marked as read.'
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-white/80 border border-slate-200/80 rounded-xl w-fit">
        {(['all', 'unread', 'critical', 'warning'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors ${
              filter === tab ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <GlassPanel className="divide-y divide-slate-200/70 overflow-hidden">
        {list.length === 0 ? (
          <EmptyState
            title="No notifications in this view"
            description="You are all caught up. New orchestrator, inventory, and weather alerts will appear here."
          />
        ) : (
          list.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                n.read ? 'bg-transparent' : 'bg-sky-50/45'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <StatusText
                    label={n.severity.toUpperCase()}
                    tone={
                      n.severity === 'critical'
                        ? 'danger'
                        : n.severity === 'warning'
                          ? 'warning'
                          : n.severity === 'success'
                            ? 'success'
                            : 'info'
                    }
                  />
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500 capitalize">{n.category}</span>
                  <span className="text-slate-300">·</span>
                  <ProvenanceLabel source={n.dataSource} />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">{n.title}</p>
                <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{n.message}</p>
              </div>
              <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0">
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {formatDateTime(n.createdAt)}
                </span>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() =>
                      runAction(`read-${n.id}`, () =>
                        apiRequest(`/api/notifications/${n.id}/read`, { method: 'PATCH' })
                      )
                    }
                    className="text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </GlassPanel>
    </motion.div>
  );
}
