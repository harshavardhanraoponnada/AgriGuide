import type { Request, Response, NextFunction } from 'express';

export function sanitizePathForLog(rawUrl: string): string {
  const [pathOnly] = rawUrl.split('?');
  return pathOnly || '/';
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  res.on('finish', () => {
    if (!req.originalUrl.startsWith('/api')) return;
    const durationMs = Date.now() - startedAt;
    // Never log Authorization headers, cookies, API keys, or query payloads
    console.info(
      JSON.stringify({
        event: 'http_request',
        method: req.method,
        path: sanitizePathForLog(req.originalUrl),
        status: res.statusCode,
        duration_ms: durationMs,
      }),
    );
  });
  next();
}

export function parsePagination(
  rawLimit: unknown,
  rawOffset: unknown,
  defaultLimit = 20,
  maxLimit = 100,
): { limit: number; offset: number } {
  const parsedLimit = Number(rawLimit);
  const parsedOffset = Number(rawOffset);

  const limit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.min(Math.floor(parsedLimit), maxLimit)
      : defaultLimit;
  const offset =
    Number.isFinite(parsedOffset) && parsedOffset >= 0 ? Math.floor(parsedOffset) : 0;

  return { limit, offset };
}
