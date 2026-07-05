const prisma = require('../config/prisma');
const { toPublicUser } = require('./auth.controller');

async function getMe(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ error: 'User not found.' });
  return res.json({ user: toPublicUser(user) });
}

async function updateMe(req, res) {
  try {
    const { name, phone, bio, avatarUrl } = req.body;
    const data = {};
    if (name !== undefined) {
      if (!name.trim()) return res.status(400).json({ error: 'Name cannot be empty.' });
      data.name = name.trim();
    }
    if (phone !== undefined) data.phone = phone || null;
    if (bio !== undefined) {
      if (bio.length > 280) return res.status(400).json({ error: 'Bio must be 280 characters or fewer.' });
      data.bio = bio || null;
    }
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl || null;

    const updated = await prisma.user.update({ where: { id: req.user.id }, data });
    return res.json({ user: toPublicUser(updated) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not update profile.' });
  }
}

module.exports = { getMe, updateMe };
