const prisma = require('../config/prisma');
const engine = require('../services/matchEngine');

function toApiMatch(row, canScore = false) {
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
    state: row.state,
    canScore
  };
}

async function getOwnedMatch(matchId, userId) {
  return prisma.match.findFirst({ where: { id: matchId, userId }, include: { ground: true } });
}

// The owner can always score. For matches linked to real teams, either
// team's admin or captain can score too; everyone else can still view the
// live scorecard as a spectator.
async function canScoreMatch(row, userId) {
  if (row.userId === userId) return true;

  const teamIds = [row.teamAId, row.teamBId].filter((id) => id !== null);
  if (!teamIds.length) return false;

  const [teamAdmin, captain] = await Promise.all([
    prisma.team.findFirst({ where: { id: { in: teamIds }, adminId: userId }, select: { id: true } }),
    prisma.teamMember.findFirst({
      where: { teamId: { in: teamIds }, userId, status: 'ACTIVE', role: 'CAPTAIN' },
      select: { id: true }
    })
  ]);
  return Boolean(teamAdmin || captain);
}

async function toApiMatchForUser(row, userId) {
  return toApiMatch(row, await canScoreMatch(row, userId));
}

function emitMatchUpdate(req, matchId) {
  req.app.get('io')?.to(`match:${matchId}`).emit('match:update', { id: matchId });
}

async function listMatches(req, res) {
  const rows = await prisma.match.findMany({
    include: { ground: true },
    orderBy: { updatedAt: 'desc' }
  });
  return res.json({ matches: await Promise.all(rows.map((row) => toApiMatchForUser(row, req.user.id))) });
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
    players: team.members.map((m) => m.user.name),
    roster: team.members.map((m) => ({ name: m.user.name, userId: m.userId }))
  };
}

function playerSnapshots(players, side, roster = []) {
  return players.map((name) => ({
    name,
    side,
    userId: roster.find((player) => player.name === name)?.userId || null
  }));
}

async function createDelivery(tx, matchId, state, payload) {
  const inn = state.inn;
  const battingSide = state.innings === 1
    ? state.battingFirst
    : state.battingFirst === 'A' ? 'B' : 'A';
  const bowlingSide = battingSide === 'A' ? 'B' : 'A';
  const strikerName = inn.battingPlayers[inn.strikerIdx];
  const bowlerName = inn.currentBowler;
  const [striker, bowler, sequence] = await Promise.all([
    tx.matchPlayer.findFirst({ where: { matchId, side: battingSide, name: strikerName }, select: { userId: true } }),
    tx.matchPlayer.findFirst({ where: { matchId, side: bowlingSide, name: bowlerName }, select: { userId: true } }),
    tx.delivery.count({ where: { matchId, innings: state.innings } })
  ]);
  const runsOffBat = payload.type === 'run' ? Number(payload.runs) : 0;
  const extras = ['wide', 'noball', 'bye', 'legbye'].includes(payload.type) ? 1 : 0;

  return tx.delivery.create({
    data: {
      matchId,
      innings: state.innings,
      sequence: sequence + 1,
      overNumber: Math.floor(inn.legalBalls / 6) + 1,
      ballInOver: (inn.legalBalls % 6) + 1,
      strikerName,
      strikerUserId: striker?.userId || null,
      bowlerName,
      bowlerUserId: bowler?.userId || null,
      type: payload.type,
      runsOffBat,
      extras,
      bowlerRuns: payload.type === 'run' || payload.type === 'wide' || payload.type === 'noball' ? runsOffBat + extras : 0,
      isLegal: !['wide', 'noball'].includes(payload.type),
      dismissal: payload.dismissal || null,
      isWicket: payload.type === 'wicket'
    }
  });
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
    let rosterA = [];
    let rosterB = [];

    if (teamAId) {
      const side = await resolveTeamSide(teamAId);
      if (!side || side.notFound) return res.status(404).json({ error: 'Team A not found.' });
      if (side.players.length < 2) return res.status(400).json({ error: 'Team A needs at least two active players before it can be used in a match.' });
      teamA = side.name;
      playersA = side.players;
      rosterA = side.roster;
      resolvedTeamAId = side.id;
    }

    if (teamBId) {
      const side = await resolveTeamSide(teamBId);
      if (!side || side.notFound) return res.status(404).json({ error: 'Team B not found.' });
      if (side.players.length < 2) return res.status(400).json({ error: 'Team B needs at least two active players before it can be used in a match.' });
      teamB = side.name;
      playersB = side.players;
      rosterB = side.roster;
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

    const row = await prisma.$transaction(async (tx) => {
      const match = await tx.match.create({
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
      await tx.matchPlayer.createMany({
        data: [
          ...playerSnapshots(state.playersA, 'A', rosterA),
          ...playerSnapshots(state.playersB, 'B', rosterB)
        ].map((player) => ({ ...player, matchId: match.id }))
      });
      return match;
    });
    return res.status(201).json({ match: toApiMatch(row, true) });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

async function getMatch(req, res) {
  const row = await prisma.match.findUnique({ where: { id: Number(req.params.id) }, include: { ground: true } });
  if (!row) return res.status(404).json({ error: 'Match not found.' });
  return res.json({ match: await toApiMatchForUser(row, req.user.id) });
}

async function withEngine(req, res, fn, deliveryAction = null) {
  try {
    const matchId = Number(req.params.id);
    const row = await prisma.match.findUnique({ where: { id: matchId }, include: { ground: true } });
    if (!row) return res.status(404).json({ error: 'Match not found.' });
    if (!(await canScoreMatch(row, req.user.id))) {
      return res.status(403).json({ error: 'Only the match owner or a team admin/captain can score.' });
    }

    const nextState = fn(row.state);
    const updated = await prisma.$transaction(async (tx) => {
      if (deliveryAction === 'ball') await createDelivery(tx, matchId, row.state, req.body);
      if (deliveryAction === 'undo') {
        const latest = await tx.delivery.findFirst({
          where: { matchId, innings: row.state.innings },
          orderBy: { sequence: 'desc' },
          select: { id: true }
        });
        if (latest) await tx.delivery.delete({ where: { id: latest.id } });
      }
      return tx.match.update({
        where: { id: matchId },
        data: { state: nextState, screen: nextState.screen },
        include: { ground: true }
      });
    });
    emitMatchUpdate(req, matchId);
    return res.json({ match: await toApiMatchForUser(updated, req.user.id) });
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

async function selectOpeners(req, res) {
  return withEngine(req, res, (state) => engine.selectOpeners(state, req.body.striker, req.body.nonStriker));
}

async function selectNextBatsman(req, res) {
  return withEngine(req, res, (state) => engine.selectNextBatsman(state, req.body.name));
}

async function ball(req, res) {
  return withEngine(req, res, (state) => engine.scoreBall(state, req.body), 'ball');
}

async function undoBall(req, res) {
  return withEngine(req, res, (state) => engine.undo(state), 'undo');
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
  selectOpeners,
  selectNextBatsman,
  ball,
  undoBall,
  secondInnings,
  deleteMatch
};
