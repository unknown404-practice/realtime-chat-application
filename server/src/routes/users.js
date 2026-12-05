import { Router } from 'express';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQ.length > 50) {
      return res.status(400).json({ error: 'Search query cannot exceed 50 characters' });
    }

    const filter = { _id: { $ne: req.user._id } };
    if (rawQ.length > 0) {
      const regex = new RegExp(escapeRegex(rawQ), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(filter)
      .select('_id name email avatarColor createdAt')
      .sort({ name: 1 })
      .limit(20)
      .lean();

    return res.status(200).json({ users });
  } catch (err) {
    next(err);
  }
});

export default router;
