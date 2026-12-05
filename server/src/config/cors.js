import { env } from './env.js';
import { AppError } from '../middleware/errorHandler.js';

export function isSameHostOrigin(origin, req) {
  if (!origin || !req?.headers) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
        : '';
    const host =
      typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
    return Boolean(originHost && (originHost === forwardedHost || originHost === host));
  } catch {
    return false;
  }
}

export function isOriginAllowed(origin, req) {
  if (!origin) return true;
  if (env.clientOrigins.includes(origin)) return true;
  if (env.allowSameOrigin && isSameHostOrigin(origin, req)) return true;
  return false;
}

export function corsOptionsDelegate(req, callback) {
  const origin = req?.headers?.origin;
  if (isOriginAllowed(origin, req)) {
    return callback(null, { origin: true, credentials: true });
  }
  return callback(new AppError('Origin not allowed by CORS', 403));
}
