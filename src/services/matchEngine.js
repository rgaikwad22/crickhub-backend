// Pure functions that transform match state. Nothing here talks to the
// database or HTTP - it just knows the rules of scoring an innings.
// The same rules that ran in the browser prototype run here, server-side,
// so the API is the single source of truth for match state.

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function freshInnings(battingTeam, bowlingTeam, battingPlayers, bowlingPlayers, target) {
  const batsmen = {};
  battingPlayers.forEach((p) => {
    batsmen[p] = { runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: '' };
  });
  const bowlers = {};
  bowlingPlayers.forEach((p) => {
    bowlers[p] = { balls: 0, runs: 0, wickets: 0 };
  });

  return {
    battingTeam,
    bowlingTeam,
    battingPlayers,
    bowlingPlayers,
    batsmen,
    bowlers,
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatsmanIdx: 2,
    needOpeningBattersSelection: true,
    needBatsmanSelection: false,
    pendingBatsmanSlot: null,
    currentBowler: null,
    prevBowler: null,
    needBowlerSelection: true,
    score: 0,
    wickets: 0,
    legalBalls: 0,
    thisOver: [],
    overHistory: [],
    target: target || null,
    ended: false,
    allOut: false,
    resultText: '',
    undoStack: []
  };
}

function parsePlayers(list, fallbackPrefix) {
  let arr = (list || []).map((s) => String(s).trim()).filter(Boolean);
  if (arr.length < 2) {
    arr = [];
    for (let i = 1; i <= 8; i++) arr.push(`${fallbackPrefix} Player ${i}`);
  }
  return arr;
}

function createMatch({ teamA, teamB, playersA, playersB, overs }) {
  const ta = (teamA || 'Team A').trim() || 'Team A';
  const tb = (teamB || 'Team B').trim() || 'Team B';
  const pa = parsePlayers(playersA, 'A');
  const pb = parsePlayers(playersB, 'B');
  const ov = Math.max(1, Math.min(20, parseInt(overs, 10) || 5));

  return {
    teamA: ta,
    teamB: tb,
    playersA: pa,
    playersB: pb,
    overs: ov,
    screen: 'toss',
    innings: 1,
    battingFirst: null,
    inn: null,
    inn1Summary: null
  };
}

function doToss(state, battingFirst) {
  const s = clone(state);
  if (s.screen !== 'toss') throw new Error('Toss has already been decided for this match.');
  if (!['A', 'B'].includes(battingFirst)) throw new Error('battingFirst must be "A" or "B".');

  s.battingFirst = battingFirst;
  const bat = battingFirst === 'A' ? s.teamA : s.teamB;
  const bowl = battingFirst === 'A' ? s.teamB : s.teamA;
  const batP = battingFirst === 'A' ? s.playersA : s.playersB;
  const bowlP = battingFirst === 'A' ? s.playersB : s.playersA;

  s.inn = freshInnings(bat, bowl, batP, bowlP, null);
  s.innings = 1;
  s.screen = 'scoring';
  return s;
}

function selectBowler(state, name) {
  const s = clone(state);
  if (s.screen !== 'scoring') throw new Error('Match is not in a scoring state.');
  const inn = s.inn;
  if (inn.needOpeningBattersSelection || inn.needBatsmanSelection) throw new Error('Select the batters before choosing a bowler.');
  if (!inn.needBowlerSelection) throw new Error('A bowler is already set for this over.');
  if (!inn.bowlingPlayers.includes(name)) throw new Error('That player is not in the bowling side.');
  if (name === inn.prevBowler) throw new Error('The same bowler cannot bowl consecutive overs.');

  inn.currentBowler = name;
  inn.needBowlerSelection = false;
  inn.thisOver = [];
  return s;
}

function selectOpeners(state, striker, nonStriker) {
  const s = clone(state);
  if (s.screen !== 'scoring') throw new Error('Match is not in a scoring state.');
  const inn = s.inn;
  if (!inn.needOpeningBattersSelection) throw new Error('Opening batters have already been selected.');
  if (!inn.battingPlayers.includes(striker) || !inn.battingPlayers.includes(nonStriker) || striker === nonStriker) {
    throw new Error('Choose two different players from the batting team.');
  }
  inn.strikerIdx = inn.battingPlayers.indexOf(striker);
  inn.nonStrikerIdx = inn.battingPlayers.indexOf(nonStriker);
  inn.nextBatsmanIdx = 0;
  inn.needOpeningBattersSelection = false;
  return s;
}

function selectNextBatsman(state, name) {
  const s = clone(state);
  if (s.screen !== 'scoring') throw new Error('Match is not in a scoring state.');
  const inn = s.inn;
  if (!inn.needBatsmanSelection || !['striker', 'nonStriker'].includes(inn.pendingBatsmanSlot)) {
    throw new Error('A new batter is not required right now.');
  }
  const idx = inn.battingPlayers.indexOf(name);
  if (idx < 0 || inn.batsmen[name].out || idx === inn.strikerIdx || idx === inn.nonStrikerIdx) {
    throw new Error('Choose an available batter from the batting team.');
  }
  inn[inn.pendingBatsmanSlot === 'striker' ? 'strikerIdx' : 'nonStrikerIdx'] = idx;
  inn.needBatsmanSelection = false;
  inn.pendingBatsmanSlot = null;
  return s;
}

function oversStr(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function checkOverComplete(inn) {
  if (inn.legalBalls > 0 && inn.legalBalls % 6 === 0) {
    const t = inn.strikerIdx;
    inn.strikerIdx = inn.nonStrikerIdx;
    inn.nonStrikerIdx = t;
    inn.prevBowler = inn.currentBowler;
    inn.currentBowler = null;
    inn.needBowlerSelection = true;
    inn.overHistory.push(inn.thisOver);
    inn.thisOver = [];
  }
}

function bringNextBatsman(inn) {
  if (inn.nextBatsmanIdx < inn.battingPlayers.length) {
    inn.strikerIdx = inn.nextBatsmanIdx;
    inn.nextBatsmanIdx += 1;
  } else {
    inn.allOut = true;
  }
}

function checkInningsEnd(s) {
  const inn = s.inn;
  const overDone = inn.legalBalls >= s.overs * 6;
  const target = inn.target;
  const chaseWon = target !== null && inn.score >= target;

  if (inn.allOut || overDone || chaseWon) {
    inn.ended = true;
    if (s.innings === 1) {
      s.screen = 'inningsBreak';
    } else {
      if (chaseWon) {
        const wLeft = inn.battingPlayers.length - 1 - inn.wickets;
        inn.resultText = `${inn.battingTeam} won by ${wLeft} wicket${wLeft === 1 ? '' : 's'}`;
      } else if (inn.score === target - 1) {
        inn.resultText = 'Match tied';
      } else if (inn.score < target - 1) {
        const margin = target - 1 - inn.score;
        inn.resultText = `${inn.bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      } else {
        inn.resultText = `${inn.battingTeam} won`;
      }
      s.screen = 'result';
    }
  }
}

function pushUndoSnapshot(inn) {
  const snap = clone(inn);
  delete snap.undoStack;
  inn.undoStack.push(snap);
  if (inn.undoStack.length > 30) inn.undoStack.shift();
}

function requireActiveBall(s) {
  if (s.screen !== 'scoring') throw new Error('Match is not in a scoring state.');
  if (s.inn.needOpeningBattersSelection || s.inn.needBatsmanSelection) throw new Error('Select the required batter before scoring.');
  if (s.inn.needBowlerSelection) throw new Error('Select a bowler before scoring the next ball.');
}

function scoreBall(state, payload) {
  const s = clone(state);
  requireActiveBall(s);
  const inn = s.inn;
  const { type } = payload;

  pushUndoSnapshot(inn);

  if (type === 'run') {
    const runs = parseInt(payload.runs, 10);
    if (![0, 1, 2, 3, 4, 6].includes(runs)) throw new Error('runs must be one of 0,1,2,3,4,6.');
    const striker = inn.battingPlayers[inn.strikerIdx];
    const b = inn.batsmen[striker];
    b.runs += runs;
    b.balls += 1;
    if (runs === 4) b.fours += 1;
    if (runs === 6) b.sixes += 1;
    inn.score += runs;
    const bw = inn.bowlers[inn.currentBowler];
    bw.balls += 1;
    bw.runs += runs;
    inn.legalBalls += 1;
    inn.thisOver.push({ label: String(runs), kind: runs >= 4 ? 'boundary' : 'run' });
    if (runs % 2 === 1) {
      const t = inn.strikerIdx;
      inn.strikerIdx = inn.nonStrikerIdx;
      inn.nonStrikerIdx = t;
    }
    checkOverComplete(inn);
  } else if (type === 'wide') {
    inn.score += 1;
    inn.bowlers[inn.currentBowler].runs += 1;
    inn.thisOver.push({ label: 'wd', kind: 'extra' });
  } else if (type === 'noball') {
    inn.score += 1;
    inn.bowlers[inn.currentBowler].runs += 1;
    inn.thisOver.push({ label: 'nb', kind: 'extra' });
  } else if (type === 'bye' || type === 'legbye') {
    inn.score += 1;
    const striker = inn.battingPlayers[inn.strikerIdx];
    inn.batsmen[striker].balls += 1;
    inn.bowlers[inn.currentBowler].balls += 1;
    inn.legalBalls += 1;
    inn.thisOver.push({ label: type === 'bye' ? 'b' : 'lb', kind: 'extra' });
    const t = inn.strikerIdx;
    inn.strikerIdx = inn.nonStrikerIdx;
    inn.nonStrikerIdx = t;
    checkOverComplete(inn);
  } else if (type === 'wicket') {
    const dismissal = payload.dismissal;
    const valid = ['Bowled', 'Caught', 'LBW', 'Stumped', 'Run out'];
    if (!valid.includes(dismissal)) throw new Error(`dismissal must be one of ${valid.join(', ')}.`);
    const striker = inn.battingPlayers[inn.strikerIdx];
    const b = inn.batsmen[striker];
    b.out = true;
    b.balls += 1;
    b.howOut = dismissal;
    inn.wickets += 1;
    const bw = inn.bowlers[inn.currentBowler];
    bw.balls += 1;
    if (dismissal !== 'Run out') bw.wickets += 1;
    inn.legalBalls += 1;
    inn.thisOver.push({ label: 'W', kind: 'wicket' });
    const dismissedIdx = inn.strikerIdx;
    checkOverComplete(inn);
    checkInningsEnd(s);
    if (s.screen === 'scoring') {
      const hasAvailableBatter = inn.battingPlayers.some((player, idx) => idx !== inn.strikerIdx && idx !== inn.nonStrikerIdx && !inn.batsmen[player].out);
      if (hasAvailableBatter) {
        inn.needBatsmanSelection = true;
        inn.pendingBatsmanSlot = inn.strikerIdx === dismissedIdx ? 'striker' : 'nonStriker';
      } else {
        inn.allOut = true;
        checkInningsEnd(s);
      }
    }
    return s;
  } else {
    throw new Error('Unknown ball type.');
  }

  checkInningsEnd(s);
  return s;
}

function undo(state) {
  const s = clone(state);
  if (s.screen !== 'scoring') throw new Error('Can only undo during live scoring.');
  const inn = s.inn;
  if (!inn.undoStack.length) throw new Error('Nothing to undo.');
  const prevSnapshot = inn.undoStack.pop();
  const savedStack = inn.undoStack;
  s.inn = prevSnapshot;
  s.inn.undoStack = savedStack;
  return s;
}

function startSecondInnings(state) {
  const s = clone(state);
  if (s.screen !== 'inningsBreak') throw new Error('First innings has not finished yet.');
  const inn = s.inn;

  s.inn1Summary = {
    team: inn.battingTeam,
    score: inn.score,
    wickets: inn.wickets,
    overs: oversStr(inn.legalBalls),
    batsmen: inn.batsmen,
    bowlers: inn.bowlers,
    bowlingTeam: inn.bowlingTeam
  };

  const bat = inn.bowlingTeam;
  const bowl = inn.battingTeam;
  const batP = inn.bowlingPlayers;
  const bowlP = inn.battingPlayers;

  s.inn = freshInnings(bat, bowl, batP, bowlP, s.inn1Summary.score + 1);
  s.innings = 2;
  s.screen = 'scoring';
  return s;
}

module.exports = {
  createMatch,
  doToss,
  selectBowler,
  selectOpeners,
  selectNextBatsman,
  scoreBall,
  undo,
  startSecondInnings,
  oversStr
};
