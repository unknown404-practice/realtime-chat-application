import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw) =>
  (raw || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173'))
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const parseTrustProxy = (raw) => {
  if (raw === undefined || raw === '') return 1;
  if (raw === 'false' || raw === '0') return false;
  if (raw === 'true') return true;
  const num = Number(raw);
  return Number.isNaN(num) ? raw : num;
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-change-in-production' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
  allowSameOrigin: process.env.ALLOW_SAME_ORIGIN === 'true',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES) || 5 * 1024 * 1024,
  redisUrl: process.env.REDIS_URL || '',
};

const PLACEHOLDER_SECRETS = new Set([
  'replace-with-a-long-random-secret',
  'dev-secret',
  'changeme',
  'secret',
]);

export function validateEnv() {
  if (!env.jwtSecret) {
    throw new Error('JWT_SECRET environment variable is required');
  }
  if (env.nodeEnv === 'production') {
    if (PLACEHOLDER_SECRETS.has(env.jwtSecret) || env.jwtSecret.length < 8) {
      throw new Error('JWT_SECRET must be a non-default secret of at least 8 characters in production');
    }
    if (env.jwtSecret.length < 32) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          time: new Date().toISOString(),
          msg: 'weak_jwt_secret',
          detail: 'JWT_SECRET is shorter than 32 characters; consider rotating to a 32+ char secret',
        })
      );
    }
  }
  if (!env.mongodbUri && env.nodeEnv !== 'test') {
    throw new Error('MONGODB_URI environment variable is required');
  }
  if (env.nodeEnv === 'production' && env.clientOrigins.length === 0 && !env.allowSameOrigin) {
    throw new Error('CLIENT_ORIGIN or ALLOW_SAME_ORIGIN=true is required in production');
  }
}
