const prisma = require('../config/prisma');

async function getDashboard(req, res) {
  const userId = req.user.id;

  const [teamsCount, captainOf, matchesCount, recentMatches, myTeams] = await Promise.all([
    prisma.team.count({ where: { members: { some: { userId } } } }),
    prisma.teamMember.count({ where: { userId, role: { in: ['ADMIN', 'CAPTAIN'] } } }),
    prisma.match.count({ where: { userId } }),
    prisma.match.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: { id: true, teamA: true, teamB: true, screen: true, overs: true, updatedAt: true }
    }),
    prisma.team.findMany({
      where: { members: { some: { userId } } },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: { id: true, name: true, logoUrl: true, _count: { select: { members: true } } }
    })
  ]);

  return res.json({
    summary: {
      teamsCount,
      teamsLeading: captainOf,
      matchesCount
    },
    recentMatches,
    myTeams: myTeams.map((t) => ({ id: t.id, name: t.name, logoUrl: t.logoUrl, memberCount: t._count.members }))
  });
}

module.exports = { getDashboard };
