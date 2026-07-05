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

// Match state stores batting/bowling entries keyed by player *name*, not
// by user id, because matches aren't linked to real Team/Player records
// yet (that's a follow-up once Match Management is rebuilt). So these
// stats only cover matches this user themselves scored, and only count
// entries whose name exactly matches the player's account name - a
// reasonable stand-in for now, not a substitute for real cross-team
// career stats once matches reference actual players.
async function computeStats(userId, playerName) {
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
    bestBowling: totals.bestBowling ? `${totals.bestBowling.wickets}/${totals.bestBowling.runs}` : null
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
  const stats = await computeStats(userId, user.name);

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