import { DNA_CATEGORIES } from '../data/campaignData';
import { DAILY_QUEST_TEMPLATES } from '../data/sparringData';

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
    boardTheme: 'midnight',
    muted: false,
    broadcastOn: false,
    xrayOn: false,
    dna,
    quests: defaultQuests(),
    sparringStats: {
      gamesPlayed: 0,
      wins: 0,
      totalMoves: 0,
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

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    const base = getDefaultState();

    // Reset daily quests cleanly if date rolled over
    const today = getTodayKey();
    const quests =
      parsed.quests && parsed.quests.date === today
        ? {
            date: today,
            progress: { ...base.quests.progress, ...(parsed.quests.progress || {}) },
            claimed: Array.isArray(parsed.quests.claimed) ? parsed.quests.claimed : [],
          }
        : defaultQuests();

    const dna = { ...base.dna };
    if (parsed.dna) {
      for (const cat of DNA_CATEGORIES) {
        if (parsed.dna[cat]) {
          dna[cat] = { ...dna[cat], ...parsed.dna[cat] };
        }
      }
    }

    return {
      ...base,
      ...parsed,
      dna,
      quests,
      starsByMission: { ...(parsed.starsByMission || {}) },
      sparringStats: { ...base.sparringStats, ...(parsed.sparringStats || {}) },
      blitzStats: { ...base.blitzStats, ...(parsed.blitzStats || {}) },
      openingStats: {
        ...base.openingStats,
        ...(parsed.openingStats || {}),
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

export function getNemesisCategory(dna) {
  let worstCat = DNA_CATEGORIES[0];
  let worstScore = -Infinity;
  for (const cat of DNA_CATEGORIES) {
    const entry = dna[cat] || { mistakes: 0, drilled: 0, mastery: 50 };
    // Prioritize categories with more mistakes and lower mastery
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
