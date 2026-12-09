import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  StatusText,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';
import type { UserRole } from '../types/resqgrid';

export function SettingsPage() {
  const { user, organization, members, workspace, workspaceLoading, busyAction, refreshAccount, runAction } =
    useWorkspace();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [title, setTitle] = useState(user?.title || '');
  const [orgName, setOrgName] = useState(organization?.name || '');
  const [orgRegion, setOrgRegion] = useState(organization?.region || '');
  const [orgEmail, setOrgEmail] = useState(organization?.contactEmail || '');

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={5} />;
  if (!workspace || !user) return null;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'save-profile',
      () => apiRequest('/api/auth/profile', { method: 'PATCH', body: { fullName, title } }),
      'Operator profile updated.'
    );
    if (res) await refreshAccount();
  };

  const handleOrgSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'save-org',
      () =>
        apiRequest('/api/auth/organization', {
          method: 'PATCH',
          body: { name: orgName, region: orgRegion, contactEmail: orgEmail },
        }),
      'Organization settings updated.'
    );
    if (res) await refreshAccount();
  };

  const handleRoleChange = async (memberId: string, role: UserRole) => {
    const res = await runAction(
      `role-${memberId}`,
      () => apiRequest(`/api/auth/members/${memberId}/role`, { method: 'PATCH', body: { role } }),
      `Updated member role to ${role}.`
    );
    if (res) await refreshAccount();
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage operator profile, organization workspace, role-based access control, and server connectivity status."
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Operator Profile */}
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Operator Profile</h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                disabled
                value={user.email}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Operational role title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl"
            >
              Save Profile
            </button>
          </form>
        </GlassPanel>

        {/* Organization Settings */}
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Organization Workspace</h2>
          <form onSubmit={handleOrgSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Organization name</label>
              <input
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Primary coverage region</label>
              <input
                required
                value={orgRegion}
                onChange={(e) => setOrgRegion(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Command contact email</label>
              <input
                type="email"
                required
                value={orgEmail}
                onChange={(e) => setOrgEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction !== null || (user.role !== 'admin' && user.role !== 'coordinator')}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl"
            >
              Update Organization
            </button>
          </form>
        </GlassPanel>
      </div>

      {/* Team Members & RBAC */}
      <GlassPanel className="p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Team Members &amp; Role Access</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Server-side RBAC enforces role checks on all inventory, fleet, and orchestration endpoints.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700">
            <ShieldCheck className="w-4 h-4" /> Your role: {user.role}
          </span>
        </div>

        <div className="divide-y divide-slate-200/70">
          {members.map((m) => (
            <div key={m.id} className="py-3 flex items-center justify-between gap-4 text-sm">
              <div>
                <p className="font-semibold text-slate-900">{m.fullName}</p>
                <p className="text-xs font-mono text-slate-500">{m.email}</p>
              </div>
              <select
                aria-label={`Role for ${m.fullName}`}
                disabled={user.role !== 'admin' || busyAction !== null}
                value={m.role}
                onChange={(e) => handleRoleChange(m.id, e.target.value as UserRole)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white disabled:opacity-60"
              >
                <option value="admin">Admin</option>
                <option value="coordinator">Coordinator</option>
                <option value="dispatcher">Dispatcher</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
          ))}
        </div>
      </GlassPanel>

      {/* Server Environment Diagnostics (Read-Only, Zero Secret Exposure) */}
      <GlassPanel className="p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-3">
          Backend Service &amp; Environment Readiness
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-3 border-y border-slate-200/70 text-xs">
          <div>
            <p className="text-slate-500">Data Backend</p>
            <div className="mt-1">
              <StatusText
                label={
                  workspace.system.supabaseConfigured
                    ? 'Supabase PostgreSQL Connected'
                    : 'Local Simulation Store'
                }
                tone={workspace.system.supabaseConfigured ? 'success' : 'info'}
              />
            </div>
          </div>
          <div>
            <p className="text-slate-500">Gemini AI Engine (Server-Only)</p>
            <div className="mt-1">
              <StatusText
                label={
                  workspace.system.geminiConfigured
                    ? `Active (${workspace.system.geminiModel})`
                    : 'Deterministic Fallback Mode'
                }
                tone={workspace.system.geminiConfigured ? 'success' : 'warning'}
              />
            </div>
          </div>
          <div>
            <p className="text-slate-500">Weather Provider</p>
            <p className="mt-1 font-mono text-slate-800 truncate">{workspace.system.openMeteoBaseUrl}</p>
          </div>
          <div>
            <p className="text-slate-500">Routing Engine</p>
            <p className="mt-1 font-mono text-slate-800 truncate">{workspace.system.osrmBaseUrl}</p>
          </div>
        </div>
        {workspace.system.missingEnvWarnings.length > 0 && (
          <div className="mt-4 space-y-1.5 text-xs text-slate-600">
            {workspace.system.missingEnvWarnings.map((w, idx) => (
              <p key={idx}>• {w}</p>
            ))}
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
