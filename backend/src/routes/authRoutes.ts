import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { hashPassword, store, verifyPassword } from '../database/store.ts';
import { getSupabaseAuthClient } from '../database/supabaseClient.ts';
import {
  issueSessionToken,
  requireAuth,
  requireRole,
  revokeSessionToken,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import type { UserRole } from '../types/domain.ts';

const signupSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  organizationName: z.string().min(2).max(140).optional(),
  role: z.enum(['admin', 'coordinator', 'dispatcher', 'viewer']).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
});

const recoveryRequestSchema = z.object({
  email: z.string().email().max(160),
});

const recoveryConfirmSchema = z.object({
  email: z.string().email().max(160),
  resetCode: z.string().min(6).max(64),
  newPassword: z.string().min(8).max(128),
});

const profileUpdateSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  title: z.string().min(2).max(120).optional(),
});

const orgUpdateSchema = z.object({
  name: z.string().min(2).max(140),
  region: z.string().min(2).max(140),
  contactEmail: z.string().email().max(160),
});

const memberRoleSchema = z.object({
  role: z.enum(['admin', 'coordinator', 'dispatcher', 'viewer']),
});

export function createAuthRouter(): Router {
  const router = Router();

  // Sign up (supports Supabase Auth when configured, or secure scrypt local account store)
  router.post('/signup', async (req, res: Response) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid signup payload', details: parsed.error.flatten() });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = store.users.find((u) => u.email.toLowerCase() === email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const supabase = getSupabaseAuthClient();
    if (supabase) {
      try {
        const { error } = await supabase.auth.signUp({
          email,
          password: parsed.data.password,
          options: { data: { full_name: parsed.data.fullName } },
        });
        if (error && !error.message.toLowerCase().includes('fetch')) {
          res.status(400).json({ error: error.message });
          return;
        }
      } catch {
        // Continue with local server-side scrypt registration if Supabase Auth is unreachable
      }
    }

    const { hash, salt } = hashPassword(parsed.data.password);
    const org = store.organizations[0];
    // Never grant admin self-elevation arbitrarily if other admins already exist
    const assignedRole: UserRole =
      parsed.data.role && parsed.data.role !== 'admin' ? parsed.data.role : 'coordinator';

    const newUser = {
      id: crypto.randomUUID(),
      email,
      fullName: parsed.data.fullName.trim(),
      role: assignedRole,
      organizationId: org.id,
      organizationName: parsed.data.organizationName?.trim() || org.name,
      title: 'Emergency Operations Coordinator',
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
      resetToken: null,
      resetTokenExpiresAt: null,
    };

    store.users.push(newUser);
    store.addAuditLog(email, assignedRole, 'USER_SIGNED_UP', 'profile', newUser.id);

    const profile = store.getPublicProfile(newUser);
    const token = issueSessionToken(profile);
    res.status(201).json({ token, user: profile, organization: org });
  });

  // Login
  router.post('/login', async (req, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();

    const supabase = getSupabaseAuthClient();
    if (supabase) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: parsed.data.password,
        });
        if (!error && data.session && data.user) {
          const matched = store.users.find((u) => u.email.toLowerCase() === email);
          const profile = matched
            ? store.getPublicProfile(matched)
            : {
                id: data.user.id,
                email,
                fullName:
                  (data.user.user_metadata?.full_name as string | undefined) || email.split('@')[0],
                role: 'coordinator' as const,
                organizationId: store.getDefaultOrganizationId(),
                organizationName: store.organizations[0].name,
                title: 'Operations Coordinator',
                createdAt: data.user.created_at || new Date().toISOString(),
              };
          res.json({
            token: data.session.access_token,
            user: profile,
            organization: store.organizations[0],
          });
          return;
        }
      } catch {
        // Fall through to local verified credential store if Supabase Auth is unreachable
      }
    }

    const user = store.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const profile = store.getPublicProfile(user);
    const token = issueSessionToken(profile);
    store.addAuditLog(user.email, user.role, 'USER_SIGNED_IN', 'profile', user.id);
    res.json({ token, user: profile, organization: store.organizations[0] });
  });

  // Demo Operator Session (for evaluating simulated local workspace without hardcoding passwords in browser)
  router.post('/demo-session', (req, res: Response) => {
    const requestedRole = req.body?.role === 'dispatcher' ? 'dispatcher' : 'admin';
    const demoUser =
      store.users.find((u) => u.role === requestedRole) || store.users[0];
    const profile = store.getPublicProfile(demoUser);
    const token = issueSessionToken(profile);
    res.json({
      token,
      user: profile,
      organization: store.organizations[0],
      isDemoSession: true,
    });
  });

  // Logout
  router.post('/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      revokeSessionToken(header.slice('Bearer '.length).trim());
    }
    if (req.user) {
      store.addAuditLog(req.user.email, req.user.role, 'USER_SIGNED_OUT', 'profile', req.user.id);
    }
    res.json({ ok: true });
  });

  // Password recovery request
  router.post('/recover', async (req, res: Response) => {
    const parsed = recoveryRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const supabase = getSupabaseAuthClient();
    if (supabase) {
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        if (!error) {
          res.json({
            message:
              'If an account matches this email, a password recovery email has been dispatched via Supabase Auth.',
          });
          return;
        }
      } catch {
        // Fall back to local verification code flow
      }
    }

    const user = store.users.find((u) => u.email.toLowerCase() === email);
    let simulatedCode: string | undefined;
    if (user) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      user.resetToken = code;
      user.resetTokenExpiresAt = Date.now() + 15 * 60_000;
      simulatedCode = code;
      store.addAuditLog(email, user.role, 'PASSWORD_RECOVERY_REQUESTED', 'profile', user.id);
    }

    res.json({
      message:
        'Password recovery initiated. In local simulation mode (without SMTP/Supabase Auth), enter the temporary verification code shown below.',
      localSimulationResetCode: simulatedCode,
    });
  });

  // Password recovery confirmation (local mode)
  router.post('/recover/confirm', (req, res: Response) => {
    const parsed = recoveryConfirmSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid password reset payload.' });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = store.users.find((u) => u.email.toLowerCase() === email);
    if (
      !user ||
      !user.resetToken ||
      !user.resetTokenExpiresAt ||
      user.resetTokenExpiresAt < Date.now() ||
      user.resetToken !== parsed.data.resetCode.trim().toUpperCase()
    ) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
    }

    const { hash, salt } = hashPassword(parsed.data.newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    user.resetToken = null;
    user.resetTokenExpiresAt = null;
    store.addAuditLog(email, user.role, 'PASSWORD_RESET_COMPLETED', 'profile', user.id);

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  });

  // Get current authenticated profile + organization + team members
  router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const org = store.organizations.find((o) => o.id === req.user!.organizationId) || store.organizations[0];
    const members = store.users
      .filter((u) => u.organizationId === org.id)
      .map((u) => store.getPublicProfile(u));
    res.json({ user: req.user, organization: org, members });
  });

  // Update own profile
  router.patch('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update payload.' });
      return;
    }
    const record = store.users.find((u) => u.id === req.user!.id);
    if (!record) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    if (parsed.data.fullName) record.fullName = parsed.data.fullName.trim();
    if (parsed.data.title) record.title = parsed.data.title.trim();
    store.addAuditLog(record.email, record.role, 'PROFILE_UPDATED', 'profile', record.id);
    res.json({ user: store.getPublicProfile(record) });
  });

  // Update organization details (Admin / Coordinator)
  router.patch(
    '/organization',
    requireAuth,
    requireRole(['admin', 'coordinator']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = orgUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid organization payload.' });
        return;
      }
      const org = store.organizations[0];
      org.name = parsed.data.name.trim();
      org.region = parsed.data.region.trim();
      org.contactEmail = parsed.data.contactEmail.trim();
      for (const u of store.users) {
        if (u.organizationId === org.id) {
          u.organizationName = org.name;
        }
      }
      store.addAuditLog(req.user!.email, req.user!.role, 'ORGANIZATION_UPDATED', 'organization', org.id);
      res.json({ organization: org });
    }
  );

  // Update member role (Admin only)
  router.patch(
    '/members/:id/role',
    requireAuth,
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = memberRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid role value.' });
        return;
      }
      const member = store.users.find((u) => u.id === req.params.id);
      if (!member) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }
      member.role = parsed.data.role;
      store.addAuditLog(req.user!.email, req.user!.role, 'MEMBER_ROLE_CHANGED', 'profile', member.id, {
        newRole: member.role,
      });
      res.json({ member: store.getPublicProfile(member) });
    }
  );

  return router;
}
