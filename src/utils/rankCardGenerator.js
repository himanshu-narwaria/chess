import { MISSIONS } from '../data/campaignData';
import { getRankForXp } from '../data/sparringData';

export const STRATEGY_AXES = [
  'Tactics',
  'Openings',
  'Strategy',
  'Endgames',
  'King Safety',
  'Calculation',
];

/**
 * Live 6-Axis Strategy Radar computed directly from localStorage state.
 * Scales smoothly from ~25 (fresh 400 Elo baseline) up toward 99 as progress builds.
 */
export function computeStrategyAxes(state) {
  const stars = state.starsByMission || {};
  const dna = state.dna || {};

  const tierStars = (tier) =>
    MISSIONS.filter((m) => m.worldId === tier).reduce((acc, m) => acc + (stars[m.id] || 0), 0);

  const dnaDelta = (cat) => ((dna[cat]?.mastery ?? 50) - 50) * 0.65;
  const clamp = (v) => Math.max(20, Math.min(99, Math.round(v)));

  const tactics = clamp(
    28 +
      dnaDelta('Hanging Pieces') +
      dnaDelta('Missed Forks & Tactics') +
      (tierStars(1) + tierStars(2)) * 1.9 +
      Math.min(20, (state.blitzStats?.bestScore || 0) / 90)
  );

  const openings = clamp(
    24 +
      (state.openingStats?.masteredSystems?.length || 0) * 14 +
      Math.min(20, (state.openingStats?.survivalMoves || 0) * 1.8) +
      ((stars['t1-m2'] || 0) + (stars['t2-m5'] || 0)) * 4.5
  );

  const strategy = clamp(
    26 +
      dnaDelta('Passive Pieces & Outposts') +
      dnaDelta('Structure & Prophylaxis') +
      (tierStars(3) + tierStars(4)) * 1.7 +
      (state.masterPlanStats?.completed?.length || 0) * 9
  );

  const endgames = clamp(
    24 +
      dnaDelta('Endgame Technique') * 1.1 +
      tierStars(4) * 2.1 +
      tierStars(5) * 1.6 +
      (state.sparringStats?.wins || 0) * 5
  );

  const kingSafety = clamp(
    26 +
      dnaDelta('Ignored King Safety') * 1.1 +
      ((stars['t1-m3'] || 0) + (stars['t1-m6'] || 0) + (stars['t2-m6'] || 0) + (stars['t3-m6'] || 0)) *
        4.2
  );

  const calculation = clamp(
    25 +
      Math.min(28, (state.bestStreak || 0) * 4.8) +
      Math.min(22, (state.blitzStats?.bestScore || 0) / 75) +
      (state.masterPlanStats?.bestAvgScore || 0) * 0.24
  );

  return [
    { axis: 'Tactics', score: tactics },
    { axis: 'Openings', score: openings },
    { axis: 'Strategy', score: strategy },
    { axis: 'Endgames', score: endgames },
    { axis: 'King Safety', score: kingSafety },
    { axis: 'Calculation', score: calculation },
  ];
}

export function estimateProtocolElo(state) {
  const totalStars = Object.values(state.starsByMission || {}).reduce((a, b) => a + b, 0);
  const base = 420 + Math.round((state.xp || 0) * 0.38) + totalStars * 14;
  const bonus =
    (state.openingStats?.masteredSystems?.length || 0) * 35 +
    (state.masterPlanStats?.completed?.length || 0) * 45 +
    Math.min(180, Math.round((state.blitzStats?.bestScore || 0) / 12));
  return Math.min(2350, base + bonus);
}

/**
 * Draws a sleek 1200x630 Apple-inspired Rank Card PNG onto a canvas.
 */
export function renderRankCardToCanvas(canvas, state) {
  if (!canvas) return;
  const W = 1200;
  const H = 630;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const fontSans = '-apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif';
  const fontMono = 'ui-monospace, "SF Mono", Menlo, Monaco, monospace';

  // Refined Obsidian Slate Matte Backdrop
  ctx.fillStyle = '#0A0A0C';
  ctx.fillRect(0, 0, W, H);

  // Crisp elevated matte card panel (concentric 28px padding -> 28px radius)
  ctx.fillStyle = '#151518';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(28, 28, W - 56, H - 56, 28);
  ctx.fill();
  ctx.stroke();

  const { current: rank } = getRankForXp(state.xp || 0);
  const elo = estimateProtocolElo(state);
  const axes = computeStrategyAxes(state);
  const strongest = [...axes].sort((a, b) => b.score - a.score)[0];
  const totalStars = Object.values(state.starsByMission || {}).reduce((a, b) => a + b, 0);

  // Header branding
  ctx.fillStyle = '#0A84FF';
  ctx.font = `600 16px ${fontMono}`;
  ctx.fillText('CHECKMATE PROTOCOL · PLAYER DOSSIER', 68, 86);

  ctx.fillStyle = '#F5F5F7';
  ctx.font = `700 50px ${fontSans}`;
  ctx.fillText(rank.name, 68, 148);

  // Elo Tier Pill (Apple Blue)
  ctx.fillStyle = 'rgba(10, 132, 255, 0.16)';
  ctx.strokeStyle = 'rgba(10, 132, 255, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(68, 174, 210, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4DA3FF';
  ctx.font = `600 22px ${fontMono}`;
  ctx.fillText(`${elo} ELO TIER`, 92, 206);

  // Peak Skill Pill (Apple Green)
  ctx.fillStyle = 'rgba(48, 209, 88, 0.14)';
  ctx.strokeStyle = 'rgba(48, 209, 88, 0.42)';
  ctx.beginPath();
  ctx.roundRect(294, 174, 330, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#30D158';
  ctx.font = `600 19px ${fontMono}`;
  ctx.fillText(`PEAK: ${strongest.axis.toUpperCase()} (${strongest.score}%)`, 320, 205);

  // Matte Stat Tiles
  const stats = [
    { label: 'TOTAL XP', value: `${state.xp || 0}` },
    { label: 'BEST STREAK', value: `${state.bestStreak || 0}x` },
    { label: 'CAMPAIGN STARS', value: `${totalStars}/90` },
    { label: 'BLITZ HIGH', value: `${state.blitzStats?.bestScore || 0}` },
  ];

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 68 + col * 280;
    const y = 262 + row * 124;

    ctx.fillStyle = '#1C1C20';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, 260, 104, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#A1A1AA';
    ctx.font = `600 13px ${fontMono}`;
    ctx.fillText(st.label, x + 22, y + 36);

    ctx.fillStyle = '#F5F5F7';
    ctx.font = `700 34px ${fontMono}`;
    ctx.fillText(st.value, x + 22, y + 80);
  });

  // Footer caption
  ctx.fillStyle = '#98989F';
  ctx.font = `500 15px ${fontSans}`;
  ctx.fillText('5-Tier Campaign · Stockfish 19 · Offline-Ready PWA', 68, 560);

  // Right Side: 6-Axis Strategy Radar Chart
  const cx = 918;
  const cy = 320;
  const maxR = 162;
  const n = axes.length;

  [0.25, 0.5, 0.75, 1].forEach((ring) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      const px = cx + Math.cos(a) * maxR * ring;
      const py = cy + Math.sin(a) * maxR * ring;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });

  axes.forEach((item, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const ex = cx + Math.cos(a) * maxR;
    const ey = cy + Math.sin(a) * maxR;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    const lx = cx + Math.cos(a) * (maxR + 42);
    const ly = cy + Math.sin(a) * (maxR + 30);
    ctx.fillStyle = '#A1A1AA';
    ctx.font = `600 14px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${item.axis} ${item.score}`, lx, ly);
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.beginPath();
  axes.forEach((item, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const ratio = item.score / 100;
    const px = cx + Math.cos(a) * maxR * ratio;
    const py = cy + Math.sin(a) * maxR * ratio;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(48, 209, 88, 0.2)';
  ctx.fill();
  ctx.strokeStyle = '#30D158';
  ctx.lineWidth = 3;
  ctx.stroke();

  axes.forEach((item, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const ratio = item.score / 100;
    const px = cx + Math.cos(a) * maxR * ratio;
    const py = cy + Math.sin(a) * maxR * ratio;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#30D158';
    ctx.fill();
    ctx.strokeStyle = '#151518';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}
