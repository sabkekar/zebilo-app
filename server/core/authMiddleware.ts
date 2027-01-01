import type { Request, Response, NextFunction } from 'express';
import type { AccessTokenPayload } from './crypto.ts';
import { authenticateAccessToken } from '../modules/auth.ts';

declare global {
  namespace Express {
    interface Request {
      pgAuth?: AccessTokenPayload;
    }
  }
}

export function readBearerToken(req: Request): string {
  const header = String(req.headers.authorization || '').trim();
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return String(req.headers['x-zabilo-token'] || '').trim();
}

export function getClientIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
  return forwarded || req.socket.remoteAddress || '';
}

export async function requirePgAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = readBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
    return;
  }
  try {
    const auth = await authenticateAccessToken(token);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'نشست کاربری معتبر نیست یا منقضی شده است.' });
      return;
    }
    req.pgAuth = auth;
    next();
  } catch {
    res.status(503).json({ ok: false, message: 'خطای موقت در بررسی حساب کاربری.' });
  }
}

export async function optionalPgAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = readBearerToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const auth = await authenticateAccessToken(token);
    if (auth) req.pgAuth = auth;
  } catch {
    // Non-fatal on optional public routes
  }
  next();
}
