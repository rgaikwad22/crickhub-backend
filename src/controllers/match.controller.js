const prisma = require('../config/prisma');
const engine = require('../services/matchEngine');

function toApiMatch(row) {
  return {
    id: row.id,
    teamA: row.teamA,
    teamB: row.teamB,
    overs: row.overs,
    screen: row.screen,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    state: row.state
  };
}

async function getOwnedMatch(matchId, userId) {
  return prisma.match.findFirst({ where: { id: matchId, userId } });
}

async function listMatches(req, res) {
  const rows = await prisma.match.findMany({
    where: { userId: req.user.id },
    orderBy: { updatedAt: 'desc' }
  });
  return res.json({ matches: rows.map(toApiMatch) });
}

async function createMatch(req, res) {
  try {
    const state = engine.createMatch(req.body);
    const row = await prisma.match.create({
      data: {
        userId: req.user.id,
        teamA: state.teamA,
        teamB: state.teamB,
        overs: state.overs,
        screen: state.screen,
        state
      }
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
      data: { state: nextState, screen: nextState.screen }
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
