import { env } from './env.js';
import { AppError } from '../middleware/errorHandler.js';

export function isSameHostOrigin(origin, req) {
  if (!origin || !req?.headers) return false;
  try {
    const parsed = new URL(origin);
    const originHost = parsed.host.toLowerCase();
    const originProto = parsed.protocol.replace(':', '').toLowerCase();

    const trustProxy = Boolean(env.trustProxy);
    const rawHost =
      trustProxy && typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
        : typeof req.headers.host === 'string'
          ? req.headers.host.trim().toLowerCase()
          : '';

    const rawProto =
      trustProxy && typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
        : (req.protocol || 'http').toLowerCase();

    return Boolean(originHost && rawHost && originHost === rawHost && originProto === rawProto);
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
