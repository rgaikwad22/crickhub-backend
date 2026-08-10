const prisma = require('../config/prisma');

function toApiProfile(p) {
  if (!p) return null;
  return {
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle,
    playingRole: p.playingRole,
    dateOfBirth: p.dateOfBirth
  };
}

// New linked-team matches record immutable delivery rows with player IDs.
// This is the authoritative source for their career stats; older matches
// still use the JSON fallback below until they are replayed or migrated.
async function computeNormalizedStats(userId) {
  const deliveries = await prisma.delivery.findMany({
    where: { OR: [{ strikerUserId: userId }, { bowlerUserId: userId }] },
    orderBy: [{ matchId: 'asc' }, { innings: 'asc' }, { sequence: 'asc' }]
  });
  if (!deliveries.length) return null;

  const totals = {
    matchIds: new Set(), runs: 0, ballsFaced: 0, fours: 0, sixes: 0,
    dismissals: 0, highestScore: 0, wickets: 0, runsConceded: 0, ballsBowled: 0,
    battingInnings: new Map(), bowlingInnings: new Map()
  };

  for (const delivery of deliveries) {
    totals.matchIds.add(delivery.matchId);
    const key = `${delivery.matchId}:${delivery.innings}`;
    if (delivery.strikerUserId === userId) {
      totals.runs += delivery.runsOffBat;
      if (delivery.isLegal) totals.ballsFaced += 1;
      if (delivery.runsOffBat === 4) totals.fours += 1;
      if (delivery.runsOffBat === 6) totals.sixes += 1;
      if (delivery.isWicket) totals.dismissals += 1;
      totals.battingInnings.set(key, (totals.battingInnings.get(key) || 0) + delivery.runsOffBat);
    }
    if (delivery.bowlerUserId === userId) {
      totals.runsConceded += delivery.bowlerRuns;
      if (delivery.isLegal) totals.ballsBowled += 1;
      const current = totals.bowlingInnings.get(key) || { wickets: 0, runs: 0 };
      current.runs += delivery.bowlerRuns;
      if (delivery.isWicket && delivery.dismissal !== 'Run out') {
        totals.wickets += 1;
        current.wickets += 1;
      }
      totals.bowlingInnings.set(key, current);
    }
  }

  for (const score of totals.battingInnings.values()) totals.highestScore = Math.max(totals.highestScore, score);
  let bestBowling = null;
  for (const figures of totals.bowlingInnings.values()) {
    if (!bestBowling || figures.wickets > bestBowling.wickets || (figures.wickets === bestBowling.wickets && figures.runs < bestBowling.runs)) {
      bestBowling = figures;
    }
  }

  return {
    matches: totals.matchIds.size,
    runs: totals.runs,
    ballsFaced: totals.ballsFaced,
    fours: totals.fours,
    sixes: totals.sixes,
    highestScore: totals.highestScore,
    battingAverage: totals.dismissals > 0 ? Number((totals.runs / totals.dismissals).toFixed(2)) : null,
    strikeRate: totals.ballsFaced > 0 ? Number(((totals.runs / totals.ballsFaced) * 100).toFixed(2)) : null,
    wickets: totals.wickets,
    runsConceded: totals.runsConceded,
    ballsBowled: totals.ballsBowled,
    economy: totals.ballsBowled > 0 ? Number((totals.runsConceded / (totals.ballsBowled / 6)).toFixed(2)) : null,
    bestBowling: bestBowling ? `${bestBowling.wickets}/${bestBowling.runs}` : null,
    source: 'deliveries'
  };
}

// Match state stores batting/bowling entries keyed by player *name*, not
// by user id, because matches aren't linked to real Team/Player records
// yet (that's a follow-up once Match Management is rebuilt). So these
// stats only cover matches this user themselves scored, and only count
// entries whose name exactly matches the player's account name - a
// reasonable stand-in for now, not a substitute for real cross-team
// career stats once matches reference actual players.
async function computeLegacyStats(userId, playerName) {
  const matches = await prisma.match.findMany({ where: { userId } });

  const totals = {
    matches: 0,
    runs: 0,
    ballsFaced: 0,
    fours: 0,
    sixes: 0,
    dismissals: 0,
    highestScore: 0,
    wickets: 0,
    runsConceded: 0,
    ballsBowled: 0,
    bestBowling: null // { wickets, runs }
  };

  for (const match of matches) {
    const state = match.state;
    const innings = [state?.inn1Summary, state?.inn].filter(Boolean);
    let appeared = false;

    for (const inn of innings) {
      const bat = inn.batsmen && inn.batsmen[playerName];
      if (bat) {
        appeared = true;
        totals.runs += bat.runs;
        totals.ballsFaced += bat.balls;
        totals.fours += bat.fours;
        totals.sixes += bat.sixes;
        if (bat.out) totals.dismissals += 1;
        if (bat.runs > totals.highestScore) totals.highestScore = bat.runs;
      }

      const bowl = inn.bowlers && inn.bowlers[playerName];
      if (bowl) {
        appeared = true;
        totals.wickets += bowl.wickets;
        totals.runsConceded += bowl.runs;
        totals.ballsBowled += bowl.balls;
        if (
          !totals.bestBowling ||
          bowl.wickets > totals.bestBowling.wickets ||
          (bowl.wickets === totals.bestBowling.wickets && bowl.runs < totals.bestBowling.runs)
        ) {
          if (bowl.balls > 0) totals.bestBowling = { wickets: bowl.wickets, runs: bowl.runs };
        }
      }
    }

    if (appeared) totals.matches += 1;
  }

  return {
    matches: totals.matches,
    runs: totals.runs,
    ballsFaced: totals.ballsFaced,
    fours: totals.fours,
    sixes: totals.sixes,
    highestScore: totals.highestScore,
    battingAverage: totals.dismissals > 0 ? Number((totals.runs / totals.dismissals).toFixed(2)) : null,
    strikeRate: totals.ballsFaced > 0 ? Number(((totals.runs / totals.ballsFaced) * 100).toFixed(2)) : null,
    wickets: totals.wickets,
    runsConceded: totals.runsConceded,
    ballsBowled: totals.ballsBowled,
    economy: totals.ballsBowled > 0 ? Number((totals.runsConceded / (totals.ballsBowled / 6)).toFixed(2)) : null,
    bestBowling: totals.bestBowling ? `${totals.bestBowling.wickets}/${totals.bestBowling.runs}` : null,
    source: 'legacy-state'
  };
}

async function getPlayer(req, res) {
  const userId = Number(req.params.userId);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, avatarUrl: true }
  });
  if (!user) return res.status(404).json({ error: 'Player not found.' });

  const profile = await prisma.playerProfile.findUnique({ where: { userId } });
  const stats = (await computeNormalizedStats(userId)) || (await computeLegacyStats(userId, user.name));

  return res.json({ user, profile: toApiProfile(profile), stats });
}

async function getMe(req, res) {
  req.params = { ...req.params, userId: String(req.user.id) };
  return getPlayer(req, res);
}

async function updateMe(req, res) {
  try {
    const { battingStyle, bowlingStyle, playingRole, dateOfBirth } = req.body;

    const validBatting = ['RIGHT_HANDED', 'LEFT_HANDED'];
    const validBowling = ['NONE', 'RIGHT_ARM_FAST', 'RIGHT_ARM_MEDIUM', 'RIGHT_ARM_SPIN', 'LEFT_ARM_FAST', 'LEFT_ARM_MEDIUM', 'LEFT_ARM_SPIN'];
    const validRole = ['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER'];

    const data = {};
    if (battingStyle !== undefined) {
      if (!validBatting.includes(battingStyle)) return res.status(400).json({ error: 'Invalid battingStyle.' });
      data.battingStyle = battingStyle;
    }
    if (bowlingStyle !== undefined) {
      if (!validBowling.includes(bowlingStyle)) return res.status(400).json({ error: 'Invalid bowlingStyle.' });
      data.bowlingStyle = bowlingStyle;
    }
    if (playingRole !== undefined) {
      if (!validRole.includes(playingRole)) return res.status(400).json({ error: 'Invalid playingRole.' });
      data.playingRole = playingRole;
    }
    if (dateOfBirth !== undefined) {
      data.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
    }

    const profile = await prisma.playerProfile.upsert({
      where: { userId: req.user.id },
      update: data,
      create: { userId: req.user.id, ...data }
    });

    return res.json({ profile: toApiProfile(profile) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not update player profile.' });
  }
}

module.exports = { getPlayer, getMe, updateMe };
