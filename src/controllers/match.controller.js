const prisma = require('../config/prisma');
const engine = require('../services/matchEngine');

function toApiMatch(row) {
  return {
    id: row.id,
    teamA: row.teamA,
    teamB: row.teamB,
    teamAId: row.teamAId,
    teamBId: row.teamBId,
    groundId: row.groundId,
    groundName: row.ground ? row.ground.name : null,
    overs: row.overs,
    screen: row.screen,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    state: row.state
  };
}

async function getOwnedMatch(matchId, userId) {
  return prisma.match.findFirst({ where: { id: matchId, userId }, include: { ground: true } });
}

async function listMatches(req, res) {
  const rows = await prisma.match.findMany({
    where: { userId: req.user.id },
    include: { ground: true },
    orderBy: { updatedAt: 'desc' }
  });
  return res.json({ matches: rows.map(toApiMatch) });
}

// Resolves a request body into the fields the match engine and Prisma
// need. If teamAId/teamBId are given, the team's name and active roster
// are pulled from the database and override any free-text teamA/playersA
// - so once a real team is linked, its actual name and current players
// are always what gets used, not stale text the user typed.
async function resolveTeamSide(teamId) {
  if (!teamId) return null;
  const team = await prisma.team.findUnique({
    where: { id: Number(teamId) },
    include: { members: { where: { status: 'ACTIVE' }, include: { user: true } } }
  });
  if (!team) return { notFound: true };
  return {
    id: team.id,
    name: team.name,
    players: team.members.map((m) => m.user.name)
  };
}

async function createMatch(req, res) {
  try {
    const { teamAId, teamBId, groundId, overs } = req.body;
    let teamA = req.body.teamA;
    let teamB = req.body.teamB;
    let playersA = req.body.playersA;
    let playersB = req.body.playersB;
    let resolvedTeamAId = null;
    let resolvedTeamBId = null;
    let resolvedGroundId = null;

    if (teamAId) {
      const side = await resolveTeamSide(teamAId);
      if (!side || side.notFound) return res.status(404).json({ error: 'Team A not found.' });
      teamA = side.name;
      playersA = side.players;
      resolvedTeamAId = side.id;
    }

    if (teamBId) {
      const side = await resolveTeamSide(teamBId);
      if (!side || side.notFound) return res.status(404).json({ error: 'Team B not found.' });
      teamB = side.name;
      playersB = side.players;
      resolvedTeamBId = side.id;
    }

    if (resolvedTeamAId && resolvedTeamBId && resolvedTeamAId === resolvedTeamBId) {
      return res.status(400).json({ error: 'Team A and Team B must be different teams.' });
    }

    if (groundId) {
      const ground = await prisma.ground.findUnique({ where: { id: Number(groundId) } });
      if (!ground) return res.status(404).json({ error: 'Ground not found.' });
      resolvedGroundId = ground.id;
    }

    const state = engine.createMatch({ teamA, teamB, playersA, playersB, overs });

    const row = await prisma.match.create({
      data: {
        userId: req.user.id,
        teamA: state.teamA,
        teamB: state.teamB,
        teamAId: resolvedTeamAId,
        teamBId: resolvedTeamBId,
        groundId: resolvedGroundId,
        overs: state.overs,
        screen: state.screen,
        state
      },
      include: { ground: true }
    });
    return res.status(201).json({ match: toApiMatch(row) });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

async function getMatch(req, res) {
  const row = await getOwnedMatch(Number(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: 'Match not found.' });
  return res.json({ match: toApiMatch(row) });
}

async function withEngine(req, res, fn) {
  try {
    const matchId = Number(req.params.id);
    const row = await getOwnedMatch(matchId, req.user.id);
    if (!row) return res.status(404).json({ error: 'Match not found.' });

    const nextState = fn(row.state);
    const updated = await prisma.match.update({
      where: { id: matchId },
      data: { state: nextState, screen: nextState.screen },
      include: { ground: true }
    });
    return res.json({ match: toApiMatch(updated) });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

async function toss(req, res) {
  return withEngine(req, res, (state) => engine.doToss(state, req.body.battingFirst));
}

async function selectBowler(req, res) {
  return withEngine(req, res, (state) => engine.selectBowler(state, req.body.name));
}

async function ball(req, res) {
  return withEngine(req, res, (state) => engine.scoreBall(state, req.body));
}

async function undoBall(req, res) {
  return withEngine(req, res, (state) => engine.undo(state));
}

async function secondInnings(req, res) {
  return withEngine(req, res, (state) => engine.startSecondInnings(state));
}

async function deleteMatch(req, res) {
  const matchId = Number(req.params.id);
  const row = await getOwnedMatch(matchId, req.user.id);
  if (!row) return res.status(404).json({ error: 'Match not found.' });
  await prisma.match.delete({ where: { id: matchId } });
  return res.status(204).send();
}

module.exports = {
  listMatches,
  createMatch,
  getMatch,
  toss,
  selectBowler,
  ball,
  undoBall,
  secondInnings,
  deleteMatch
};