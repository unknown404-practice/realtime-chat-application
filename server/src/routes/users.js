import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many search requests, please slow down' },
});

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', requireAuth, searchLimiter, async (req, res, next) => {
  try {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQ.length > 50) {
      return res.status(400).json({ error: 'Search query cannot exceed 50 characters' });
    }
    const safeLimit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 30);

    const filter = { _id: { $ne: req.user._id } };
    if (rawQ.length > 0) {
      const regex = new RegExp(escapeRegex(rawQ), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(filter)
      .select('_id name email avatarColor createdAt')
      .sort({ name: 1 })
      .limit(safeLimit)
      .lean();

    return res.status(200).json({ users });
  } catch (err) {
    next(err);
  }
});

export default router;
