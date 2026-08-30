const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

const PUBLIC_ROLES = ['ORGANIZER', 'TEAM_ADMIN', 'PLAYER', 'SCORER', 'VIEWER'];

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function toPublicUser(u) {
  return { id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, bio: u.bio, avatarUrl: u.avatarUrl };
}

async function register(req, res) {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'name, email and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const chosenRole = role && PUBLIC_ROLES.includes(role) ? role : 'VIEWER';

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await prisma.user.create({
      data: { name, email, passwordHash, role: chosenRole }
    });
    await prisma.teamMember.updateMany({ where: { userId: null, email }, data: { userId: created.id, playerName: null } });

    const user = toPublicUser(created);
    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not create account.' });
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required.' });
    }

    const dbUser = await prisma.user.findUnique({ where: { email } });
    if (!dbUser) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(password, dbUser.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = toPublicUser(dbUser);
    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not log in.' });
  }
}

async function me(req, res) {
  const dbUser = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!dbUser) return res.status(404).json({ error: 'User not found.' });
  return res.json({ user: toPublicUser(dbUser) });
}

module.exports = { register, login, me, toPublicUser, PUBLIC_ROLES };
