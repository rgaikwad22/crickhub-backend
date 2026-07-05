const prisma = require('../config/prisma');

function toApiTeam(team) {
  return {
    id: team.id,
    name: team.name,
    logoUrl: team.logoUrl,
    adminId: team.adminId,
    createdAt: team.createdAt,
    updatedAt: team.updatedAt,
    members: (team.members || []).map((m) => ({
      id: m.id,
      role: m.role,
      status: m.status,
      jerseyNo: m.jerseyNo,
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      avatarUrl: m.user.avatarUrl
    }))
  };
}

async function requireMembership(teamId, userId) {
  return prisma.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
}

async function requireAdmin(teamId, userId) {
  const membership = await requireMembership(teamId, userId);
  return membership && membership.role === 'ADMIN' ? membership : null;
}

async function listTeams(req, res) {
  const teams = await prisma.team.findMany({
    where: { members: { some: { userId: req.user.id } } },
    include: { members: { include: { user: true } } },
    orderBy: { updatedAt: 'desc' }
  });
  return res.json({ teams: teams.map(toApiTeam) });
}

async function createTeam(req, res) {
  try {
    const { name, logoUrl } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Team name is required.' });

    const team = await prisma.team.create({
      data: {
        name: name.trim(),
        logoUrl: logoUrl || null,
        adminId: req.user.id,
        members: {
          create: { userId: req.user.id, role: 'ADMIN', status: 'ACTIVE' }
        }
      },
      include: { members: { include: { user: true } } }
    });
    return res.status(201).json({ team: toApiTeam(team) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not create team.' });
  }
}

async function getTeam(req, res) {
  const teamId = Number(req.params.id);
  const membership = await requireMembership(teamId, req.user.id);
  if (!membership) return res.status(404).json({ error: 'Team not found.' });

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { members: { include: { user: true } } }
  });
  if (!team) return res.status(404).json({ error: 'Team not found.' });
  return res.json({ team: toApiTeam(team) });
}

async function updateTeam(req, res) {
  const teamId = Number(req.params.id);
  if (!(await requireAdmin(teamId, req.user.id))) {
    return res.status(403).json({ error: 'Only the team admin can update this team.' });
  }
  const { name, logoUrl } = req.body;
  const data = {};
  if (name !== undefined) {
    if (!name.trim()) return res.status(400).json({ error: 'Team name cannot be empty.' });
    data.name = name.trim();
  }
  if (logoUrl !== undefined) data.logoUrl = logoUrl || null;

  const team = await prisma.team.update({
    where: { id: teamId },
    data,
    include: { members: { include: { user: true } } }
  });
  return res.json({ team: toApiTeam(team) });
}

async function deleteTeam(req, res) {
  const teamId = Number(req.params.id);
  if (!(await requireAdmin(teamId, req.user.id))) {
    return res.status(403).json({ error: 'Only the team admin can delete this team.' });
  }
  await prisma.team.delete({ where: { id: teamId } });
  return res.status(204).send();
}

// Simplified invitations: if the invited email already has an account,
// they're added as a member with status ACTIVE right away. A real email
// invite flow (invite by email for non-users, accept/decline) is a
// natural next step once Notifications/Email is built.
async function addMember(req, res) {
  const teamId = Number(req.params.id);
  if (!(await requireAdmin(teamId, req.user.id))) {
    return res.status(403).json({ error: 'Only the team admin can add players.' });
  }
  const { email, role, jerseyNo } = req.body;
  if (!email) return res.status(400).json({ error: 'email is required.' });

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(404).json({ error: 'No account found with that email yet.' });

  const existing = await requireMembership(teamId, user.id);
  if (existing) return res.status(409).json({ error: 'That player is already on the team.' });

  const member = await prisma.teamMember.create({
    data: {
      teamId,
      userId: user.id,
      role: role === 'CAPTAIN' ? 'CAPTAIN' : 'PLAYER',
      status: 'ACTIVE',
      jerseyNo: jerseyNo || null
    },
    include: { user: true }
  });
  return res.status(201).json({
    member: {
      id: member.id,
      role: member.role,
      status: member.status,
      jerseyNo: member.jerseyNo,
      userId: member.user.id,
      name: member.user.name,
      email: member.user.email,
      avatarUrl: member.user.avatarUrl
    }
  });
}

async function updateMember(req, res) {
  const teamId = Number(req.params.id);
  const memberId = Number(req.params.memberId);
  if (!(await requireAdmin(teamId, req.user.id))) {
    return res.status(403).json({ error: 'Only the team admin can change player roles.' });
  }
  const { role, jerseyNo } = req.body;
  const data = {};
  if (role !== undefined) {
    if (!['ADMIN', 'CAPTAIN', 'PLAYER'].includes(role)) {
      return res.status(400).json({ error: 'role must be ADMIN, CAPTAIN or PLAYER.' });
    }
    data.role = role;
  }
  if (jerseyNo !== undefined) data.jerseyNo = jerseyNo || null;

  const existing = await prisma.teamMember.findFirst({ where: { id: memberId, teamId } });
  if (!existing) return res.status(404).json({ error: 'Team member not found.' });

  const member = await prisma.teamMember.update({
    where: { id: memberId },
    data,
    include: { user: true }
  });

  return res.json({
    member: {
      id: member.id,
      role: member.role,
      status: member.status,
      jerseyNo: member.jerseyNo,
      userId: member.user.id,
      name: member.user.name,
      email: member.user.email,
      avatarUrl: member.user.avatarUrl
    }
  });
}

async function removeMember(req, res) {
  const teamId = Number(req.params.id);
  const memberId = Number(req.params.memberId);
  if (!(await requireAdmin(teamId, req.user.id))) {
    return res.status(403).json({ error: 'Only the team admin can remove players.' });
  }
  const member = await prisma.teamMember.findFirst({ where: { id: memberId, teamId } });
  if (!member) return res.status(404).json({ error: 'Team member not found.' });
  if (member.role === 'ADMIN') {
    return res.status(400).json({ error: 'The team admin cannot be removed. Delete the team instead.' });
  }
  await prisma.teamMember.delete({ where: { id: memberId } });
  return res.status(204).send();
}

module.exports = { listTeams, createTeam, getTeam, updateTeam, deleteTeam, addMember, updateMember, removeMember };
