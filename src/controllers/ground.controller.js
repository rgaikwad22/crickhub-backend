const prisma = require('../config/prisma');

function toApiGround(g) {
  return {
    id: g.id,
    name: g.name,
    address: g.address,
    city: g.city,
    contactPhone: g.contactPhone,
    createdById: g.createdById,
    createdByName: g.createdBy ? g.createdBy.name : undefined,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt
  };
}

async function listGrounds(req, res) {
  const { search } = req.query;
  const grounds = await prisma.ground.findMany({
    where: search
      ? {
          OR: [
            { name: { contains: String(search) } },
            { city: { contains: String(search) } }
          ]
        }
      : undefined,
    include: { createdBy: { select: { name: true } } },
    orderBy: { updatedAt: 'desc' }
  });
  return res.json({ grounds: grounds.map(toApiGround) });
}

async function createGround(req, res) {
  const { name, address, city, contactPhone } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Ground name is required.' });

  const ground = await prisma.ground.create({
    data: {
      name: name.trim(),
      address: address || null,
      city: city || null,
      contactPhone: contactPhone || null,
      createdById: req.user.id
    },
    include: { createdBy: { select: { name: true } } }
  });
  return res.status(201).json({ ground: toApiGround(ground) });
}

async function getGround(req, res) {
  const id = Number(req.params.id);
  const ground = await prisma.ground.findUnique({
    where: { id },
    include: { createdBy: { select: { name: true } } }
  });
  if (!ground) return res.status(404).json({ error: 'Ground not found.' });
  return res.json({ ground: toApiGround(ground) });
}

async function updateGround(req, res) {
  const id = Number(req.params.id);
  const existing = await prisma.ground.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: 'Ground not found.' });
  if (existing.createdById !== req.user.id) {
    return res.status(403).json({ error: 'Only the ground creator can edit this.' });
  }

  const { name, address, city, contactPhone } = req.body;
  const data = {};
  if (name !== undefined) {
    if (!name.trim()) return res.status(400).json({ error: 'Ground name cannot be empty.' });
    data.name = name.trim();
  }
  if (address !== undefined) data.address = address || null;
  if (city !== undefined) data.city = city || null;
  if (contactPhone !== undefined) data.contactPhone = contactPhone || null;

  const ground = await prisma.ground.update({
    where: { id },
    data,
    include: { createdBy: { select: { name: true } } }
  });
  return res.json({ ground: toApiGround(ground) });
}

async function deleteGround(req, res) {
  const id = Number(req.params.id);
  const existing = await prisma.ground.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: 'Ground not found.' });
  if (existing.createdById !== req.user.id) {
    return res.status(403).json({ error: 'Only the ground creator can delete this.' });
  }
  await prisma.ground.delete({ where: { id } });
  return res.status(204).send();
}

module.exports = { listGrounds, createGround, getGround, updateGround, deleteGround };