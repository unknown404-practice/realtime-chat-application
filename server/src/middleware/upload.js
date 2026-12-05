import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxUploadBytes,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(new AppError('Unsupported image format. Allowed: JPEG, PNG, GIF, WebP', 400));
    }
    cb(null, true);
  },
}).single('image');
