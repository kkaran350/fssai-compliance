/**
 * A shared password in front of the whole app (pages and API), for hosts without their own sign-in (e.g. Render).
 * Set APP_PASSWORD on the server; the browser asks for it once (any user name). Without APP_PASSWORD the gate is off,
 * as for local development and Cloud Run behind Google sign-in.
 *
 * The password is compared in constant time, and an address that gets it wrong 10 times in 15 minutes is refused
 * for 15 minutes. Only use it over HTTPS (Render and Cloud Run always are), since the browser resends it with each request.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const MAX_FAILURES = 10;
export const WINDOW_MS = 15 * 60 * 1000;

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/** The password in an "Authorization: Basic ..." header, or null. */
export function basicPassword(header: string | undefined): string | null {
  const m = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header ?? '');
  if (!m) return null;
  const decoded = Buffer.from(m[1], 'base64').toString('utf8');
  const colon = decoded.indexOf(':');
  return colon < 0 ? null : decoded.slice(colon + 1);
}

export function passwordGate(password: string | undefined, now: () => number = Date.now) {
  const failures = new Map<string, { count: number; first: number }>();
  const expected = password ? digest(password) : null;
  return (req: Request, res: Response, next: NextFunction) => {
    if (!expected || req.path === '/healthz') return next();
    const ip = req.ip ?? 'unknown';
    const t = now();
    const f = failures.get(ip);
    if (f && t - f.first > WINDOW_MS) failures.delete(ip);
    const current = failures.get(ip);
    if (current && current.count >= MAX_FAILURES) {
      res.setHeader('Retry-After', String(Math.ceil((current.first + WINDOW_MS - t) / 1000)));
      return res.status(429).send('Too many wrong passwords. Try again in 15 minutes.');
    }
    const given = basicPassword(req.headers.authorization);
    if (given !== null && timingSafeEqual(digest(given), expected)) {
      failures.delete(ip);
      return next();
    }
    if (given !== null) {
      if (current) current.count++;
      else failures.set(ip, { count: 1, first: t });
    }
    res.setHeader('WWW-Authenticate', 'Basic realm="FSSAI compliance", charset="UTF-8"');
    return res.status(401).send('Enter the team password (any user name).');
  };
}
