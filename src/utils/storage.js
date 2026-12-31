import { DNA_CATEGORIES, MISSIONS } from '../data/campaignData';
import { BOARD_THEMES, DAILY_QUEST_TEMPLATES, SPARRING_BOTS } from '../data/sparringData';
import { normalizeGame } from '../engine/game';

const VALID_MISSION_IDS = new Set(MISSIONS.map((m) => m.id));
const VALID_THEME_IDS = new Set(Object.keys(BOARD_THEMES));
const VALID_BOT_IDS = new Set(SPARRING_BOTS.map((b) => b.id));

const count = (value) => Math.max(0, Math.round(Number(value) || 0));

const STORAGE_KEY = 'checkmate_protocol_state_v1';

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaultQuests() {
  return {
    date: getTodayKey(),
    progress: {
      cleanSolves: 0,
      xraySolves: 0,
      sparringMoves: 0,
      nemesisSolves: 0,
    },
    claimed: [],
  };
}

export function getDefaultState() {
  const dna = {};
  for (const cat of DNA_CATEGORIES) {
    dna[cat] = { mistakes: 0, drilled: 0, mastery: 50, nextReviewAt: 0 };
  }

  return {
    xp: 0,
    streak: 0,
    bestStreak: 0,
    starsByMission: {}, // { [missionId]: 1|2|3 }
    activeMissionId: 't1-m1',
    coachUnlockAll: false,
    colorScheme: 'dark',
    boardTheme: 'midnight',
    muted: false,
    broadcastOn: false,
    xrayOn: false,
    showEval: false,
    blunderAlerts: true,
    game: null, // the current or most recent game against a rival
    dna,
    quests: defaultQuests(),
    sparringStats: {
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      totalMoves: 0,
      beaten: [], // ids of rivals beaten at least once
    },
    blitzStats: {
      bestScore: 0,
      bestTimeLeft: 0,
      runs: 0,
    },
    openingStats: {
      masteredSystems: [],
      survivalMoves: 0,
    },
    masterPlanStats: {
      completed: [],
      bestAvgScore: 0,
      scoresById: {},
    },
  };
}

export function normalizeState(parsed, { preserveQuestDate = false } = {}) {
  const base = getDefaultState();
  if (!parsed || typeof parsed !== 'object') return base;

  const today = getTodayKey();
  const quests =
    parsed.quests && (preserveQuestDate || parsed.quests.date === today)
      ? {
          date: preserveQuestDate ? parsed.quests.date || today : today,
          progress: { ...base.quests.progress, ...(parsed.quests.progress || {}) },
          claimed: Array.isArray(parsed.quests.claimed) ? parsed.quests.claimed : [],
        }
      : defaultQuests();

  const dna = { ...base.dna };
  if (parsed.dna && typeof parsed.dna === 'object') {
    for (const cat of DNA_CATEGORIES) {
      if (parsed.dna[cat] && typeof parsed.dna[cat] === 'object') {
        dna[cat] = {
          mistakes: Math.max(0, Number(parsed.dna[cat].mistakes) || 0),
          drilled: Math.max(0, Number(parsed.dna[cat].drilled) || 0),
          mastery: Math.min(100, Math.max(0, Number(parsed.dna[cat].mastery ?? 50))),
          nextReviewAt: Number(parsed.dna[cat].nextReviewAt) || 0,
        };
      }
    }
  }

  const starsByMission = {};
  if (parsed.starsByMission && typeof parsed.starsByMission === 'object') {
    for (const [k, v] of Object.entries(parsed.starsByMission)) {
      const s = Number(v);
      if (s >= 1 && s <= 3) starsByMission[k] = Math.round(s);
    }
  }

  return {
    ...base,
    ...parsed,
    xp: Math.max(0, Math.round(Number(parsed.xp) || 0)),
    streak: Math.max(0, Math.round(Number(parsed.streak) || 0)),
    bestStreak: Math.max(0, Math.round(Number(parsed.bestStreak) || 0)),
    activeMissionId: VALID_MISSION_IDS.has(parsed.activeMissionId)
      ? parsed.activeMissionId
      : base.activeMissionId,
    boardTheme: VALID_THEME_IDS.has(parsed.boardTheme)
      ? parsed.boardTheme
      : base.boardTheme,
    colorScheme: parsed.colorScheme === 'light' ? 'light' : 'dark',
    muted: Boolean(parsed.muted),
    broadcastOn: Boolean(parsed.broadcastOn),
    xrayOn: Boolean(parsed.xrayOn),
    coachUnlockAll: Boolean(parsed.coachUnlockAll),
    showEval: Boolean(parsed.showEval),
    blunderAlerts: parsed.blunderAlerts !== false,
    game: normalizeGame(parsed.game, VALID_BOT_IDS),
    dna,
    quests,
    starsByMission,
    sparringStats: {
      gamesPlayed: count(parsed.sparringStats?.gamesPlayed),
      wins: count(parsed.sparringStats?.wins),
      losses: count(parsed.sparringStats?.losses),
      draws: count(parsed.sparringStats?.draws),
      totalMoves: count(parsed.sparringStats?.totalMoves),
      beaten: Array.isArray(parsed.sparringStats?.beaten)
        ? parsed.sparringStats.beaten.filter((id) => VALID_BOT_IDS.has(id))
        : [],
    },
    blitzStats: {
      bestScore: Math.max(0, Math.round(Number(parsed.blitzStats?.bestScore) || 0)),
      bestTimeLeft: Math.max(0, Math.round(Number(parsed.blitzStats?.bestTimeLeft) || 0)),
      runs: Math.max(0, Math.round(Number(parsed.blitzStats?.runs) || 0)),
    },
    openingStats: {
      survivalMoves: Math.max(0, Math.round(Number(parsed.openingStats?.survivalMoves) || 0)),
      masteredSystems: Array.isArray(parsed.openingStats?.masteredSystems)
        ? parsed.openingStats.masteredSystems
        : [],
    },
    masterPlanStats: {
      ...base.masterPlanStats,
      ...(parsed.masterPlanStats || {}),
      completed: Array.isArray(parsed.masterPlanStats?.completed)
        ? parsed.masterPlanStats.completed
        : [],
      scoresById: { ...(parsed.masterPlanStats?.scoresById || {}) },
    },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return getDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function serializeProgressBackup(state) {
  return JSON.stringify(
    {
      app: 'checkmate-protocol',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2
  );
}

export function triggerBackupDownload(state) {
  const payload = serializeProgressBackup(state);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `checkmate-protocol-backup-${getTodayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseProgressBackup(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Backup file is empty.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON syntax — please choose a Checkmate Protocol backup file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup structure.');
  }

  const candidate =
    parsed.app === 'checkmate-protocol' && parsed.state && typeof parsed.state === 'object'
      ? parsed.state
      : parsed;

  const hasValidMarkers =
    parsed.app === 'checkmate-protocol' ||
    (typeof candidate.xp === 'number' &&
      candidate.dna &&
      typeof candidate.dna === 'object' &&
      candidate.starsByMission &&
      typeof candidate.starsByMission === 'object');

  if (!hasValidMarkers) {
    throw new Error('Unrecognized file — expected a Checkmate Protocol progress JSON backup.');
  }

  return normalizeState(candidate, { preserveQuestDate: false });
}

export function getNemesisCategory(dna) {
  let worstCat = DNA_CATEGORIES[0];
  let worstScore = -Infinity;
  for (const cat of DNA_CATEGORIES) {
    const entry = dna[cat] || { mistakes: 0, drilled: 0, mastery: 50 };
    const score = entry.mistakes * 25 + (100 - entry.mastery) - entry.drilled * 8;
    if (score > worstScore) {
      worstScore = score;
      worstCat = cat;
    }
  }
  return worstCat;
}

export function getQuestCards(quests) {
  return DAILY_QUEST_TEMPLATES.map((tpl) => {
    const current = Math.min(tpl.target, quests?.progress?.[tpl.metric] || 0);
    const claimed = quests?.claimed?.includes(tpl.id) || false;
    return {
      ...tpl,
      current,
      completed: current >= tpl.target,
      claimed,
    };
  });
}
