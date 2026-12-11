import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { buildHealthPayload } from './src/server/health.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { createRateLimitMiddleware } from './src/server/middleware/rateLimit.ts';
import { requestLogger } from './src/server/middleware/requestLogger.ts';
import { schemesRouter } from './src/server/routes/schemesRouter.ts';
import { conversationsRouter } from './src/server/routes/conversationsRouter.ts';
import { adminRouter } from './src/server/routes/adminRouter.ts';
import { nlpRouter } from './src/server/routes/nlpRouter.ts';
import { chatRouter } from './src/server/routes/chatRouter.ts';
import { voiceRouter } from './src/server/routes/voiceRouter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);
const IS_PRODUCTION = process.env['NODE_ENV'] === 'production';

function getAllowedOrigins(): Set<string> {
  const configured = (process.env['CORS_ALLOWED_ORIGINS'] ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origins = new Set<string>(configured);
  if (process.env['APP_URL']) {
    origins.add(process.env['APP_URL'].trim());
  }
  origins.add('http://localhost:3000');
  origins.add('http://127.0.0.1:3000');
  return origins;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Strict origin-validated CORS (never wildcard on authenticated routes)
  const allowedOrigins = getAllowedOrigins();
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(requestLogger);
  app.use('/api', createRateLimitMiddleware(120, 60_000));

  // --- Active API Routes (v1.0.0) ---
  app.get('/api/health', (_req: Request, res: Response) => {
    const health = buildHealthPayload(process.env);
    res.json({
      ...health,
      version: '1.0.0',
      phase: 'Phase 11 — Production Release & Documentation',
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ user: req.dbUser });
  });

  app.use('/api/nlp', nlpRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/voice', voiceRouter);
  app.use('/api/schemes', schemesRouter);
  app.use('/api', conversationsRouter);
  app.use('/api', adminRouter);

  // Catch-all for unimplemented /api/* routes so JSON clients never get HTML
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: 'API endpoint not found.',
      path: req.originalUrl,
    });
  });

  // --- Frontend Serving (Vite Dev Middleware or Static Build) ---
  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  // Centralized sanitized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriGuide server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AgriGuide server:', err);
  process.exit(1);
});
