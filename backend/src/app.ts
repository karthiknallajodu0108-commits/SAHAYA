import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { createAuthRouter } from './routes/authRoutes.ts';
import { createApiRouter } from './routes/apiRoutes.ts';
import { getSystemConfigStatus, loadEnv } from './utils/env.ts';

export function createBackendApp(): express.Express {
  const app = express();
  const env = loadEnv();

  app.set('trust proxy', 1);

  // Secure CORS policy (never wildcard with credentials)
  const allowedOrigins = new Set(
    [
      env.corsOrigin,
      process.env.APP_URL,
      'http://localhost:3000',
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
    ].filter((o): o is string => Boolean(o))
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin requests (no Origin header) or explicitly allowlisted origins
        if (!origin || allowedOrigins.has(origin) || origin.endsWith('.run.app') || origin.endsWith('.vercel.app')) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin not allowed'));
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Safe request logging without secrets, headers, or request bodies
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api')) {
        const ms = Date.now() - start;
        console.log(`[API] ${req.method} ${req.path} -> ${res.statusCode} (${ms}ms)`);
      }
    });
    next();
  });

  // Rate limiting on auth and general API routes
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'API rate limit exceeded. Please slow down.' },
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'sahaya-backend',
      timestamp: new Date().toISOString(),
      config: getSystemConfigStatus(),
    });
  });

  app.use('/api/auth', authLimiter, createAuthRouter());
  app.use('/api', apiLimiter, createApiRouter());

  // Safe API error handler (never leaks internal stack traces or secrets)
  app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api')) {
      next(err);
      return;
    }
    const status = err.message === 'CORS origin not allowed' ? 403 : 500;
    console.error(`[API ERROR] ${req.method} ${req.path}: ${err.message}`);
    res.status(status).json({
      error: status === 403 ? 'Origin not authorized.' : 'Internal server error.',
    });
  });

  return app;
}
