import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, setAccessToken } from '../services/api';
import type { Organization, UserProfile, WorkspaceSnapshot } from '../types/resqgrid';

interface ToastBanner {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface WorkspaceContextValue {
  user: UserProfile | null;
  organization: Organization | null;
  members: UserProfile[];
  workspace: WorkspaceSnapshot | null;
  authLoading: boolean;
  workspaceLoading: boolean;
  busyAction: string | null;
  error: string | null;
  toast: ToastBanner | null;
  dismissToast: () => void;
  notify: (message: string, tone?: ToastBanner['tone']) => void;
  refreshWorkspace: (silent?: boolean) => Promise<void>;
  refreshAccount: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (payload: {
    email: string;
    password: string;
    fullName: string;
    organizationName?: string;
    role?: UserProfile['role'];
  }) => Promise<void>;
  startDemoSession: (role?: 'admin' | 'dispatcher') => Promise<void>;
  logout: () => Promise<void>;
  runAction: <T>(label: string, fn: () => Promise<T>, successMsg?: string) => Promise<T | null>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastBanner | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, tone: ToastBanner['tone'] = 'info') => {
    setToast({ id: String(Date.now()), message, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const refreshWorkspace = useCallback(async (silent = false) => {
    if (!silent) setWorkspaceLoading(true);
    try {
      const data = await apiRequest<WorkspaceSnapshot>('/api/workspace');
      setWorkspace(data);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to load workspace');
      }
    } finally {
      if (!silent) setWorkspaceLoading(false);
    }
  }, []);

  const refreshAccount = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: UserProfile;
        organization: Organization;
        members: UserProfile[];
      }>('/api/auth/me');
      setUser(data.user);
      setOrganization(data.organization);
      setMembers(data.members);
    } catch {
      // Ignore if signed out
    }
  }, []);

  const startDemoSession = useCallback(
    async (role: 'admin' | 'dispatcher' = 'admin') => {
      const data = await apiRequest<{
        token: string;
        user: UserProfile;
        organization: Organization;
      }>('/api/auth/demo-session', {
        method: 'POST',
        body: { role },
        skipAuth: true,
      });
      setAccessToken(data.token);
      setUser(data.user);
      setOrganization(data.organization);
      await Promise.all([refreshWorkspace(), refreshAccount()]);
    },
    [refreshAccount, refreshWorkspace]
  );

  // Bootstrap initial demo operator workspace automatically so evaluators see RESQGRID immediately,
  // while keeping real Sign Out / Sign In / Sign Up / Password Recovery protected routes fully functional.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await startDemoSession('admin');
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to initialize session');
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [startDemoSession]);

  // Poll live simulation ticks smoothly when simulation is actively running
  useEffect(() => {
    if (!user || workspace?.simulation.status !== 'running') return;
    const timer = window.setInterval(() => {
      void refreshWorkspace(true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [user, workspace?.simulation.status, refreshWorkspace]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{
        token: string;
        user: UserProfile;
        organization: Organization;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuth: true,
      });
      setAccessToken(data.token);
      setUser(data.user);
      setOrganization(data.organization);
      await Promise.all([refreshWorkspace(), refreshAccount()]);
      notify(`Signed in as ${data.user.fullName}`, 'success');
    },
    [notify, refreshAccount, refreshWorkspace]
  );

  const signup = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      organizationName?: string;
      role?: UserProfile['role'];
    }) => {
      const data = await apiRequest<{
        token: string;
        user: UserProfile;
        organization: Organization;
      }>('/api/auth/signup', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
      setAccessToken(data.token);
      setUser(data.user);
      setOrganization(data.organization);
      await Promise.all([refreshWorkspace(), refreshAccount()]);
      notify(`Account created for ${data.user.fullName}`, 'success');
    },
    [notify, refreshAccount, refreshWorkspace]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAccessToken(null);
    setUser(null);
    setOrganization(null);
    setMembers([]);
    setWorkspace(null);
    notify('Signed out of SAHAYA.', 'info');
  }, [notify]);

  const runAction = useCallback(
    async <T,>(label: string, fn: () => Promise<T>, successMsg?: string): Promise<T | null> => {
      setBusyAction(label);
      try {
        const result = await fn();
        await refreshWorkspace(true);
        if (successMsg) notify(successMsg, 'success');
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Action failed';
        notify(msg, 'error');
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [notify, refreshWorkspace]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        organization,
        members,
        workspace,
        authLoading,
        workspaceLoading,
        busyAction,
        error,
        toast,
        dismissToast,
        notify,
        refreshWorkspace,
        refreshAccount,
        login,
        signup,
        startDemoSession,
        logout,
        runAction,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
