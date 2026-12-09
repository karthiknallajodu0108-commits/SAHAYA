import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createBackendApp } from './backend/src/app.ts';
import { logStartupEnvironmentSummary } from './backend/src/utils/env.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer(): Promise<void> {
  const app = createBackendApp();
  const isProd = process.env.NODE_ENV === 'production';
  const port =
    !isProd || process.env.NGINX_PORT || process.env.DEFAULT_APP_PORT
      ? Number(process.env.DEFAULT_APP_PORT || 3000)
      : Number(process.env.PORT || 3000);

  logStartupEnvironmentSummary();

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) {
          next();
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[SAHAYA] Full-stack platform listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[SAHAYA] Fatal startup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
