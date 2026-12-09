import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { store } from '../database/store.ts';
import { getSupabaseAuthClient } from '../database/supabaseClient.ts';
import type { UserProfile, UserRole } from '../types/domain.ts';
import { loadEnv } from '../utils/env.ts';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

interface SignedPayload {
  sub: string;
  email: string;
  role: UserRole;
  orgId: string;
  exp: number;
}

const revokedTokens = new Set<string>();

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function issueSessionToken(user: UserProfile, ttlHours = 12): string {
  const { authTokenSecret } = loadEnv();
  const payload: SignedPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    orgId: user.organizationId,
    exp: Date.now() + ttlHours * 3600_000,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'RESQ' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', authTokenSecret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  return `${headerB64}.${payloadB64}.${sig}`;
}

export function revokeSessionToken(token: string): void {
  revokedTokens.add(token);
  if (revokedTokens.size > 2000) {
    revokedTokens.clear();
  }
}

export function verifyLocalSessionToken(token: string): SignedPayload | null {
  if (revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const { authTokenSecret } = loadEnv();
  const expectedSig = crypto
    .createHmac('sha256', authTokenSecret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(base64UrlDecode(payloadB64)) as SignedPayload;
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }

  // 1. Check local signed session token
  const localPayload = verifyLocalSessionToken(token);
  if (localPayload) {
    const userRecord = store.users.find((u) => u.id === localPayload.sub);
    if (!userRecord) {
      res.status(401).json({ error: 'Session user no longer exists.' });
      return;
    }
    req.user = store.getPublicProfile(userRecord);
    next();
    return;
  }

  // 2. If Supabase is configured, validate Supabase JWT server-side
  const supabase = getSupabaseAuthClient();
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data.user && data.user.email) {
        const existing = store.users.find((u) => u.email.toLowerCase() === data.user!.email!.toLowerCase());
        req.user = existing
          ? store.getPublicProfile(existing)
          : {
              id: data.user.id,
              email: data.user.email,
              fullName:
                (data.user.user_metadata?.full_name as string | undefined) ||
                data.user.email.split('@')[0],
              role: 'coordinator',
              organizationId: store.getDefaultOrganizationId(),
              organizationName: store.organizations[0]?.name || 'SAHAYA Command',
              title: 'Operations Coordinator',
              createdAt: data.user.created_at || new Date().toISOString(),
            };
        next();
        return;
      }
    } catch {
      // Fall through to 401
    }
  }

  res.status(401).json({ error: 'Invalid or expired session token.' });
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
