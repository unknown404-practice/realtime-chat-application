import { getCloudinaryClient } from '../config/cloudinary.js';
import { AppError } from '../middleware/errorHandler.js';

export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // GIF: GIF87a or GIF89a
  const gifHeader = buffer.subarray(0, 6).toString('ascii');
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
    return 'gif';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export async function uploadImageBuffer(buffer, folder = 'neochat/messages') {
  const detected = detectImageFormat(buffer);
  if (!detected) {
    throw new AppError('Invalid image file signature. Allowed: PNG, JPEG, GIF, WebP', 400);
  }

  const client = getCloudinaryClient();
  if (!client) {
    throw new AppError('Image upload service is not configured on the server', 503);
  }

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        timeout: 30000,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          return reject(new AppError('Failed to upload image to cloud storage', 502));
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format || detected,
        });
      }
    );
    stream.end(buffer);
  });
}

export async function deleteCloudinaryImages(publicIds = []) {
  const ids = (publicIds || []).filter(Boolean);
  if (ids.length === 0) return;

  const client = getCloudinaryClient();
  if (!client || typeof client.uploader?.destroy !== 'function') {
    return;
  }

  const BATCH_SIZE = 10;
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const batch = ids.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
      batch.map((publicId) =>
        client.uploader.destroy(publicId, { resource_type: 'image' })
      )
    );
  }
}
