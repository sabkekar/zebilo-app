import type { Request, Response, NextFunction } from 'express';
import { getAllowedCorsOrigins } from './config.ts';

export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedOrigins: Set<string>
): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  return allowedOrigins.has(normalized);
}

export function createStrictCorsMiddleware() {
  const allowedOrigins = getAllowedCorsOrigins();

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (origin && isAllowedCorsOrigin(origin, allowedOrigins)) {
      res.setHeader('Access-Control-Allow-Origin', origin.trim().replace(/\/+$/, ''));
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Requested-With, X-Zabilo-Token, X-App-Version'
      );
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      if (!origin || isAllowedCorsOrigin(origin, allowedOrigins)) {
        res.status(204).end();
        return;
      }
      res.status(403).json({ ok: false, message: 'مبدأ درخواست مجاز نیست.' });
      return;
    }

    next();
  };
}
