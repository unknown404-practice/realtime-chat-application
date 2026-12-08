import { logError } from '../utils/logger.js';

export class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

export function errorHandler(err, req, res, _next) {
  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Image exceeds maximum allowed file size' });
    }
    return res.status(400).json({ error: err.message || 'File upload error' });
  }

  if (err?.name === 'ValidationError') {
    const firstMessage = Object.values(err.errors || {})[0]?.message || 'Validation failed';
    return res.status(400).json({ error: firstMessage });
  }

  if (err?.code === 11000) {
    return res.status(409).json({ error: 'Resource already exists' });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid identifier format' });
  }

  const statusCode = err?.statusCode || 500;
  const message = statusCode >= 500 ? 'Internal server error' : err.message;
  if (statusCode >= 500) {
    logError('unhandled_request_error', {
      requestId: req?.id,
      error: err?.message,
    });
  }
  return res.status(statusCode).json({ error: message });
}
