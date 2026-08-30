const prisma = require('../config/prisma');
const engine = require('../services/matchEngine');

function toApiTournament(t) {
  return {
    id: t.id, name: t.name, format: t.format, status: t.status,
    startDate: t.startDate, description: t.description, overs: t.overs,
    createdAt: t.createdAt, updatedAt: t.updatedAt,
    teams: t.teams.map((entry) => ({ id: entry.team.id, name: entry.team.name, logoUrl: entry.team.logoUrl })),
    fixtures: (t.fixtures || []).map((f) => ({ id: f.id, teamA: f.teamA.name, teamB: f.teamB.name, scheduledAt: f.scheduledAt, status: f.status, matchId: f.match?.id || null }))
  };
}

const includeTeams = { teams: { include: { team: { select: { id: true, name: true, logoUrl: true } } } }, fixtures: { include: { teamA: true, teamB: true, match: { select: { id: true } } }, orderBy: { id: 'asc' } } };

async function listTournaments(req, res) {
  const tournaments = await prisma.tournament.findMany({ where: { organizerId: req.user.id }, include: includeTeams, orderBy: { updatedAt: 'desc' } });
  res.json({ tournaments: tournaments.map(toApiTournament) });
}

async function createTournament(req, res) {
  const { name, format, startDate, description, teamIds, overs } = req.body;
  const uniqueTeamIds = [...new Set((teamIds || []).map(Number).filter(Number.isInteger))];
  if (!name?.trim()) return res.status(400).json({ error: 'Tournament name is required.' });
  if (!['LEAGUE', 'KNOCKOUT'].includes(format)) return res.status(400).json({ error: 'Choose League or Knockout format.' });
  if (uniqueTeamIds.length < 2) return res.status(400).json({ error: 'Select at least two teams.' });

  const teams = await prisma.team.findMany({ where: { id: { in: uniqueTeamIds }, members: { some: { userId: req.user.id } } }, select: { id: true } });
  if (teams.length !== uniqueTeamIds.length) return res.status(403).json({ error: 'You can only add teams you belong to.' });

  const tournament = await prisma.tournament.create({
    data: {
      organizerId: req.user.id, name: name.trim(), format,
      startDate: startDate ? new Date(startDate) : null,
      description: description?.trim() || null, overs: Math.max(1, Math.min(50, Number(overs) || 5)),
      teams: { create: uniqueTeamIds.map((teamId) => ({ teamId })) }
    }, include: includeTeams
  });
  res.status(201).json({ tournament: toApiTournament(tournament) });
}

async function getTournament(req, res) {
  const tournament = await prisma.tournament.findFirst({ where: { id: Number(req.params.id), organizerId: req.user.id }, include: includeTeams });
  if (!tournament) return res.status(404).json({ error: 'Tournament not found.' });
  res.json({ tournament: toApiTournament(tournament) });
}

async function generateFixtures(req, res) {
  const tournament = await prisma.tournament.findFirst({ where: { id: Number(req.params.id), organizerId: req.user.id }, include: { teams: true, fixtures: true } });
  if (!tournament) return res.status(404).json({ error: 'Tournament not found.' });
  if (tournament.fixtures.length) return res.status(400).json({ error: 'Fixtures have already been generated.' });
  const ids = tournament.teams.map((entry) => entry.teamId);
  if (ids.length < 2) return res.status(400).json({ error: 'At least two teams are required.' });
  const fixtures = [];
  for (let a = 0; a < ids.length; a += 1) for (let b = a + 1; b < ids.length; b += 1) fixtures.push({ tournamentId: tournament.id, teamAId: ids[a], teamBId: ids[b] });
  await prisma.$transaction(fixtures.map((data) => prisma.tournamentFixture.create({ data })));
  const updated = await prisma.tournament.findUnique({ where: { id: tournament.id }, include: includeTeams });
  res.json({ tournament: toApiTournament(updated) });
}

async function scheduleFixture(req, res) {
  const fixture = await prisma.tournamentFixture.findFirst({ where: { id: Number(req.params.fixtureId), tournament: { id: Number(req.params.id), organizerId: req.user.id } } });
  if (!fixture) return res.status(404).json({ error: 'Fixture not found.' });
  // A datetime-local field has no timezone. Tournament schedules are always
  // entered as Indian Standard Time, so preserve that wall-clock time in UTC.
  const scheduledAt = req.body.scheduledAt ? new Date(`${req.body.scheduledAt}+05:30`) : null;
  const updated = await prisma.tournamentFixture.update({ where: { id: fixture.id }, data: { scheduledAt } });
  res.json({ fixture: updated });
}

async function startFixture(req, res) {
  const fixture = await prisma.tournamentFixture.findFirst({ where: { id: Number(req.params.fixtureId), tournament: { id: Number(req.params.id), organizerId: req.user.id } }, include: { tournament: true, match: { select: { id: true } }, teamA: { include: { members: { where: { status: 'ACTIVE' }, include: { user: true } } } }, teamB: { include: { members: { where: { status: 'ACTIVE' }, include: { user: true } } } } } });
  if (!fixture) return res.status(404).json({ error: 'Fixture not found.' });
  if (fixture.match) return res.status(400).json({ error: 'This fixture already has a match.' });
  const roster = (members) => members.map((m) => ({ name: m.user?.name || m.playerName, userId: m.userId })).filter((p) => p.name);
  const a = roster(fixture.teamA.members); const b = roster(fixture.teamB.members);
  if (a.length < 2 || b.length < 2) return res.status(400).json({ error: 'Both fixture teams need at least two active players.' });
  const state = engine.createMatch({ teamA: fixture.teamA.name, teamB: fixture.teamB.name, playersA: a.map((p) => p.name), playersB: b.map((p) => p.name), overs: fixture.tournament.overs });
  const match = await prisma.$transaction(async (tx) => {
    const row = await tx.match.create({ data: { userId: req.user.id, fixtureId: fixture.id, teamA: state.teamA, teamB: state.teamB, teamAId: fixture.teamAId, teamBId: fixture.teamBId, overs: state.overs, screen: state.screen, state } });
    await tx.matchPlayer.createMany({ data: [...a.map((p) => ({ matchId: row.id, side: 'A', name: p.name, userId: p.userId })), ...b.map((p) => ({ matchId: row.id, side: 'B', name: p.name, userId: p.userId }))] });
    await tx.tournamentFixture.update({ where: { id: fixture.id }, data: { status: 'IN_PROGRESS' } });
    return row;
  });
  res.status(201).json({ matchId: match.id });
}

module.exports = { listTournaments, createTournament, getTournament, generateFixtures, scheduleFixture, startFixture };
