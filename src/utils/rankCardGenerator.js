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
 */
export function computeStrategyAxes(state) {
  const stars = state.starsByMission || {};
  const dna = state.dna || {};

  const tierStars = (tier) =>
    MISSIONS.filter((m) => m.worldId === tier).reduce((acc, m) => acc + (stars[m.id] || 0), 0);

  const clamp = (v) => Math.max(25, Math.min(99, Math.round(v)));

  const tactics = clamp(
    ((dna['Hanging Pieces']?.mastery ?? 50) + (dna['Missed Forks & Tactics']?.mastery ?? 50)) * 0.45 +
      (tierStars(1) + tierStars(2)) * 1.4 +
      Math.min(18, (state.blitzStats?.bestScore || 0) / 100)
  );

  const openings = clamp(
    38 +
      (state.openingStats?.masteredSystems?.length || 0) * 12 +
      Math.min(18, (state.openingStats?.survivalMoves || 0) * 1.5) +
      ((stars['t1-m2'] || 0) + (stars['t2-m5'] || 0)) * 3.5
  );

  const strategy = clamp(
    ((dna['Passive Pieces & Outposts']?.mastery ?? 50) +
      (dna['Structure & Prophylaxis']?.mastery ?? 50)) *
      0.45 +
      (tierStars(3) + tierStars(4)) * 1.3 +
      (state.masterPlanStats?.completed?.length || 0) * 8
  );

  const endgames = clamp(
    (dna['Endgame Technique']?.mastery ?? 50) * 0.72 +
      tierStars(4) * 1.8 +
      tierStars(5) * 1.2 +
      (state.sparringStats?.wins || 0) * 4
  );

  const kingSafety = clamp(
    (dna['Ignored King Safety']?.mastery ?? 50) * 0.75 +
      ((stars['t1-m3'] || 0) + (stars['t1-m6'] || 0) + (stars['t2-m6'] || 0) + (stars['t3-m6'] || 0)) *
        3.2
  );

  const calculation = clamp(
    35 +
      Math.min(25, (state.bestStreak || 0) * 4.5) +
      Math.min(20, (state.blitzStats?.bestScore || 0) / 80) +
      ((state.masterPlanStats?.bestAvgScore || 0) * 0.2)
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
  const base = 420 + Math.round(state.xp * 0.38) + totalStars * 14;
  const bonus =
    (state.openingStats?.masteredSystems?.length || 0) * 35 +
    (state.masterPlanStats?.completed?.length || 0) * 45 +
    Math.min(180, Math.round((state.blitzStats?.bestScore || 0) / 12));
  return Math.min(2350, base + bonus);
}

/**
 * Draws a sleek 1200x630 cyber-tactical PNG Rank Card onto a canvas.
 */
export function renderRankCardToCanvas(canvas, state) {
  if (!canvas) return;
  const W = 1200;
  const H = 630;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Obsidian gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#050810');
  bg.addColorStop(0.55, '#0b1220');
  bg.addColorStop(1, '#09101d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle tactical glow orbs
  const glow1 = ctx.createRadialGradient(210, 110, 20, 210, 110, 420);
  glow1.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
  glow1.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(960, 480, 20, 960, 480, 380);
  glow2.addColorStop(0, 'rgba(99, 102, 241, 0.2)');
  glow2.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 28);
  ctx.stroke();

  const { current: rank } = getRankForXp(state.xp || 0);
  const elo = estimateProtocolElo(state);
  const axes = computeStrategyAxes(state);
  const strongest = [...axes].sort((a, b) => b.score - a.score)[0];
  const totalStars = Object.values(state.starsByMission || {}).reduce((a, b) => a + b, 0);

  // Header branding
  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('CHECKMATE PROTOCOL // PLAYER DOSSIER', 68, 86);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 54px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(rank.name.toUpperCase(), 68, 152);

  // Elo Tier Pill
  ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(68, 178, 210, 50, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#67e8f9';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText(`${elo} ELO TIER`, 88, 212);

  // Strongest Skill Pill
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
  ctx.beginPath();
  ctx.roundRect(294, 178, 320, 50, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(`PEAK: ${strongest.axis.toUpperCase()} (${strongest.score}%)`, 314, 210);

  // Stat Tiles
  const stats = [
    { label: 'TOTAL XP', value: `${state.xp || 0}` },
    { label: 'BEST STREAK', value: `${state.bestStreak || 0}x` },
    { label: 'CAMPAIGN STARS', value: `${totalStars}/90` },
    { label: 'BLITZ HIGH', value: `${state.blitzStats?.bestScore || 0}` },
  ];

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 68 + col * 282;
    const y = 266 + row * 124;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, 260, 104, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(st.label, x + 22, y + 36);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 36px "JetBrains Mono", monospace';
    ctx.fillText(st.value, x + 22, y + 82);
  });

  // Footer caption
  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px "Inter", system-ui, sans-serif';
  ctx.fillText('Master Chess Strategy · 5-Tier Campaign · Stockfish 19 Powered', 68, 566);

  // Right Side: 6-Axis Strategy Radar Chart
  const cx = 920;
  const cy = 320;
  const maxR = 165;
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
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Axis Spokes + Labels
  axes.forEach((item, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const ex = cx + Math.cos(a) * maxR;
    const ey = cy + Math.sin(a) * maxR;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.stroke();

    const lx = cx + Math.cos(a) * (maxR + 42);
    const ly = cy + Math.sin(a) * (maxR + 30);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${item.axis} ${item.score}`, lx, ly);
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Radar Data Polygon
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
  ctx.fillStyle = 'rgba(34, 211, 238, 0.24)';
  ctx.fill();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  axes.forEach((item, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const ratio = item.score / 100;
    const px = cx + Math.cos(a) * maxR * ratio;
    const py = cy + Math.sin(a) * maxR * ratio;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#22d3ee';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}
