import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { ResqGridLogo } from '../components/ResqGridLogo';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest } from '../services/api';

type AuthMode = 'login' | 'signup' | 'recover';

export function AuthPage({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const { login, signup, startDemoSession } = useWorkspace();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('Andhra Pradesh Emergency Logistics Command');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [issuedLocalCode, setIssuedLocalCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate('/');
      } else if (mode === 'signup') {
        await signup({ email, password, fullName, organizationName });
        navigate('/');
      } else if (mode === 'recover') {
        if (!issuedLocalCode) {
          const res = await apiRequest<{ message: string; localSimulationResetCode?: string }>(
            '/api/auth/recover',
            { method: 'POST', body: { email }, skipAuth: true }
          );
          setStatusMessage(res.message);
          if (res.localSimulationResetCode) {
            setIssuedLocalCode(res.localSimulationResetCode);
            setResetCode(res.localSimulationResetCode);
          }
        } else {
          const res = await apiRequest<{ message: string }>('/api/auth/recover/confirm', {
            method: 'POST',
            body: { email, resetCode, newPassword },
            skipAuth: true,
          });
          setStatusMessage(res.message);
          setIssuedLocalCode(null);
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication request failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoAccess = async (role: 'admin' | 'dispatcher') => {
    setError(null);
    setSubmitting(true);
    try {
      await startDemoSession(role);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open demo workspace');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen resq-canvas flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="w-full max-w-md glass-surface rounded-2xl p-7 sm:p-8"
      >
        <div className="mb-6">
          <ResqGridLogo size={34} />
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
            {mode === 'login'
              ? 'Sign in to SAHAYA'
              : mode === 'signup'
                ? 'Create operator account'
                : 'Recover account access'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Autonomous emergency response &amp; relief supply-chain coordination.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
          {(['login', 'signup', 'recover'] as AuthMode[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setMode(tab);
                setError(null);
                setStatusMessage(null);
              }}
              className={`py-1.5 text-xs font-semibold rounded-lg transition-colors capitalize ${
                mode === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'login' ? 'Sign In' : tab === 'signup' ? 'Sign Up' : 'Recover'}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="mb-4 rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-sky-900">
            {statusMessage}
            {issuedLocalCode && (
              <div className="mt-1.5 font-mono font-semibold text-sky-800">
                Verification code: {issuedLocalCode}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jordan Rivera"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Organization</label>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Work email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@agency.org"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
            />
          </div>

          {mode !== 'recover' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
              />
            </div>
          )}

          {mode === 'recover' && issuedLocalCode && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reset code</label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">New password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 transition-colors"
          >
            {mode === 'login' && (
              <>
                Sign In <ArrowRight className="w-4 h-4" />
              </>
            )}
            {mode === 'signup' && (
              <>
                Create Account <ShieldCheck className="w-4 h-4" />
              </>
            )}
            {mode === 'recover' && (
              <>
                {issuedLocalCode ? 'Update Password' : 'Request Recovery Code'}{' '}
                <KeyRound className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200/80 space-y-2.5">
          <p className="text-xs text-slate-500">
            Evaluating the flood logistics simulation? Launch a server-authenticated demo session:
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDemoAccess('admin')}
              className="py-2 px-3 rounded-xl text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 transition-colors"
            >
              Demo Admin
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDemoAccess('dispatcher')}
              className="py-2 px-3 rounded-xl text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 transition-colors"
            >
              Demo Dispatcher
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
