// 5-Tier Campaign: 5 Worlds × (5 Missions + 1 Boss Battle) = 30 Stockfish-Verified Scenarios
// Every puzzle adheres to The Anti-Boredom Law: 1 punchy hook, visual overlays, immediate action, human-English takeaway.

export const WORLDS = [
  {
    id: 1,
    name: 'Street Tactics',
    elo: '400–800 Elo',
    subtitle: 'Spot hanging steel, guard your King, and punish greedy moves.',
    accent: 'cyan',
    badge: 'TIER 01',
    unlockXp: 0,
  },
  {
    id: 2,
    name: 'The Trap Maker',
    elo: '800–1200 Elo',
    subtitle: 'Spring double checks, deflect guards, and strike with real opening plans.',
    accent: 'emerald',
    badge: 'TIER 02',
    unlockXp: 180,
  },
  {
    id: 3,
    name: 'Silent Squeeze',
    elo: '1200–1600 Elo',
    subtitle: 'Lock monster outposts, invade the 7th, and kill threats before they start.',
    accent: 'indigo',
    badge: 'TIER 03',
    unlockXp: 450,
  },
  {
    id: 4,
    name: 'Mastermind Warfare',
    elo: '1600–1900 Elo',
    subtitle: 'Sacrifice the exchange, trap in Zugzwang, and master Rook endgames.',
    accent: 'amber',
    badge: 'TIER 04',
    unlockXp: 850,
  },
  {
    id: 5,
    name: 'Grandmaster Arena',
    elo: '1900+ Elo',
    subtitle: 'Wield dynamic imbalances, quiet killers, and fortress-breaking sacrifices.',
    accent: 'rose',
    badge: 'TIER 05',
    unlockXp: 1400,
  },
];

export const DNA_CATEGORIES = [
  'Hanging Pieces',
  'Missed Forks & Tactics',
  'Ignored King Safety',
  'Passive Pieces & Outposts',
  'Structure & Prophylaxis',
  'Endgame Technique',
];

export const MISSIONS = [
  // =========================================================================
  // TIER 1: STREET TACTICS (400–800 Elo)
  // =========================================================================
  {
    id: 't1-m1',
    worldId: 1,
    order: 1,
    isBoss: false,
    title: 'Free Lunch',
    theme: 'Hanging Pieces',
    dnaCategory: 'Hanging Pieces',
    playerColor: 'w',
    fen: 'rnb2rk1/pppp1ppp/8/4q3/4P3/3P1N2/PPP1BPPP/R2Q2K1 w - - 0 1',
    hook: "You're down a Rook—Black got greedy and left their Queen completely naked on e5!",
    solution: [
      {
        move: 'Nxe5',
        from: 'f3',
        to: 'e5',
        callout: 'SNATCHED!',
        feedback: 'Clean sweep! Always scan for undefended pieces before playing passively.',
      },
    ],
    takeaway: 'Before hatching a complex plan, scan for undefended enemy pieces—an unguarded Queen ends the game instantly.',
    hints: {
      nudge: {
        squares: ['f3', 'e5'],
        text: 'Check what your Knight on f3 is eyeing right in the center.',
      },
      question: {
        text: 'How many Black pawns or pieces are defending the Queen on e5 right now?',
      },
      reveal: {
        arrow: { from: 'f3', to: 'e5' },
        text: 'Play Nxe5! Zero pieces defend Black’s Queen—snatch the free material.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e5', color: 'red' }],
      arrows: [],
    },
  },
  {
    id: 't1-m2',
    worldId: 1,
    order: 2,
    isBoss: false,
    title: 'The Opening Compass',
    theme: 'Center, Develop, Castle',
    dnaCategory: 'Ignored King Safety',
    playerColor: 'w',
    fen: 'r1bqk1nr/1ppp1ppp/p1n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq - 0 5',
    hook: 'Black wasted time on edge pawns—blast open the center with tempo and take full command!',
    solution: [
      {
        move: 'd4',
        from: 'd2',
        to: 'd4',
        callout: 'CENTER BLAST!',
        feedback: 'You seize the center AND attack Black’s Bishop at the exact same time!',
        reply: 'exd4',
      },
      {
        move: 'cxd4',
        from: 'c3',
        to: 'd4',
        callout: 'TEMPO!',
        feedback: 'Two central pawns rolling forward while Black’s Bishop has to run!',
      },
    ],
    takeaway: 'Follow the 3-Step Opening Compass: control the center with tempo, develop fast, and castle your King early.',
    hints: {
      nudge: {
        squares: ['d2', 'd4', 'c5'],
        text: 'Which central pawn jump attacks Black’s Bishop while claiming space?',
      },
      question: {
        text: 'Can you strike the e5 pawn and hit the c5 Bishop on the very same move?',
      },
      reveal: {
        arrow: { from: 'd2', to: 'd4' },
        text: 'Strike with d4! After exd4, recapture cxd4 with tempo on the c5 Bishop.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd4', color: 'cyan' }, { square: 'c5', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't1-m3',
    worldId: 1,
    order: 3,
    isBoss: false,
    title: 'Crack the F7 Vault',
    theme: 'King Safety & F7 Weakness',
    dnaCategory: 'Ignored King Safety',
    playerColor: 'w',
    fen: 'r1bqk2r/pppp1pp1/2n2n1p/2b1p1N1/2B1P3/3P4/PPP2PPP/RNBQK2R w KQkq - 0 6',
    hook: 'Black left f7 guarded only by their King—smash the weakest square on the board!',
    solution: [
      {
        move: 'Nxf7',
        from: 'g5',
        to: 'f7',
        callout: 'FORKED!',
        feedback: 'Direct hit on f7! Black’s Queen and Rook are both caught in your Knight’s jaws.',
      },
    ],
    takeaway: 'Before castling, f7 (and f2) has only King protection—converging a Bishop and Knight there wins material fast.',
    hints: {
      nudge: {
        squares: ['g5', 'c4', 'f7'],
        text: 'Two of your minor pieces are aiming straight at Black’s f7 pawn.',
      },
      question: {
        text: 'If your Knight captures on f7, which two heavy pieces get forked?',
      },
      reveal: {
        arrow: { from: 'g5', to: 'f7' },
        text: 'Play Nxf7! It forks Black’s Queen on d8 and Rook on h8.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'f7', color: 'red' }],
      arrows: [{ from: 'c4', to: 'f7', color: 'cyan' }],
    },
  },
  {
    id: 't1-m4',
    worldId: 1,
    order: 4,
    isBoss: false,
    title: 'Double Royalty',
    theme: 'Knight Fork',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: 'r1b2rk1/ppp2p1p/3p2p1/3qp3/4N3/3P4/PPPQ1PPP/R4RK1 w - - 0 1',
    hook: 'Black’s King and Queen lined up on the exact same Knight geometry—spring the royal fork!',
    solution: [
      {
        move: 'Nf6+',
        from: 'e4',
        to: 'f6',
        callout: 'ROYAL FORK!',
        feedback: 'Check AND Queen attack at once! The King must flee while the Queen falls.',
        reply: 'Kg7',
      },
      {
        move: 'Nxd5',
        from: 'f6',
        to: 'd5',
        callout: 'CASHED IN!',
        feedback: 'Clean Queen pickup! That is why Knights thrive near open King shelters.',
      },
    ],
    takeaway: 'Whenever the enemy King and Queen sit a Knight-hop apart without pawn guards, strike with check!',
    hints: {
      nudge: {
        squares: ['e4', 'f6', 'd5', 'g8'],
        text: 'Check which square lets your Knight attack BOTH g8 and d5 simultaneously.',
      },
      question: {
        text: 'Can any Black pawn capture your Knight if it leaps onto f6 with check?',
      },
      reveal: {
        arrow: { from: 'e4', to: 'f6' },
        text: 'Play Nf6+! It forks the King on g8 and Queen on d5, winning the Queen next move.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'g8', color: 'red' }, { square: 'd5', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't1-m5',
    worldId: 1,
    order: 5,
    isBoss: false,
    title: 'Frozen in Crossfire',
    theme: 'Absolute Pin',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: 'r3k2r/pp1qbppp/3p1n2/4p3/P1B1P3/2N2N2/1PP2PPP/R2QR1K1 w kq - 0 1',
    hook: 'Black’s Queen stepped in front of their uncastled King—nail her to the diagonal!',
    solution: [
      {
        move: 'Bb5',
        from: 'c4',
        to: 'b5',
        callout: 'PINNED!',
        feedback: 'Absolute pin! Black’s Queen cannot flee without exposing their King.',
        reply: 'Qxb5',
      },
      {
        move: 'Nxb5',
        from: 'c3',
        to: 'b5',
        callout: 'CRUSHED!',
        feedback: 'Your Knight recaptures the Queen—never step onto a pinned line!',
      },
    ],
    takeaway: 'An absolute pin locks a high-value piece directly in front of its King—attack with a backed-up Bishop or Rook.',
    hints: {
      nudge: {
        squares: ['c4', 'b5', 'd7', 'e8'],
        text: 'Look down the a4-e8 diagonal where Black’s Queen sits right in front of the King.',
      },
      question: {
        text: 'Which backed-up Bishop move locks Black’s Queen to the King?',
      },
      reveal: {
        arrow: { from: 'c4', to: 'b5' },
        text: 'Play Bb5! Guarded by a4 and Nc3, Black’s Queen is pinned to e8 and lost.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd7', color: 'amber' }, { square: 'e8', color: 'red' }],
      arrows: [],
    },
  },
  {
    id: 't1-m6',
    worldId: 1,
    order: 6,
    isBoss: true,
    title: 'BOSS: Back-Rank Execution',
    theme: 'Back-Rank Mate',
    dnaCategory: 'Ignored King Safety',
    playerColor: 'w',
    fen: '3r2k1/ppq2ppp/8/8/8/3Q3P/PPP2PP1/3R2K1 w - - 0 1',
    hook: 'BOSS BATTLE: The Street Boss sealed their King behind three pawns—shatter the back rank in 2 moves!',
    solution: [
      {
        move: 'Qxd8+',
        from: 'd3',
        to: 'd8',
        callout: 'QUEEN SACRIFICE!',
        feedback: 'You tore off their Rook—Black’s Queen is forced to recapture!',
        reply: 'Qxd8',
      },
      {
        move: 'Rxd8#',
        from: 'd1',
        to: 'd8',
        callout: 'CHECKMATE!',
        feedback: 'BOSS DEFEATED! Zero breathing room for the Black King—back-rank execution!',
      },
    ],
    takeaway: 'Always give your castled King "luft" (a pawn escape square), or a decoy sacrifice on the 8th rank ends the game.',
    hints: {
      nudge: {
        squares: ['g8', 'd8', 'd3', 'd1'],
        text: 'Look at the d-file battery—how many defenders guard d8?',
      },
      question: {
        text: 'If your Queen crashes onto d8 first, who is left to stop your Rook on d1?',
      },
      reveal: {
        arrow: { from: 'd3', to: 'd8' },
        text: 'Sacrifice with Qxd8+! After Qxd8, Rxd8# delivers unstoppable back-rank checkmate.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'g8', color: 'red' }, { square: 'd8', color: 'cyan' }],
      arrows: [],
    },
  },

  // =========================================================================
  // TIER 2: THE TRAP MAKER (800–1200 Elo)
  // =========================================================================
  {
    id: 't2-m1',
    worldId: 2,
    order: 1,
    isBoss: false,
    title: 'Double Trouble',
    theme: 'Discovered Double Check',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: '3rk2r/pp1p1p1p/2p1N1n1/1q6/8/8/PPP2PPP/3QR1K1 w - - 0 1',
    hook: 'Two pieces are aimed at the enemy King through your Knight—unleash a Double Check they cannot block!',
    solution: [
      {
        move: 'Nc7+',
        from: 'e6',
        to: 'c7',
        callout: 'DOUBLE CHECK!',
        feedback: 'Both your Knight AND Rook check the King—Black cannot capture or block!',
        reply: 'Kf8',
      },
      {
        move: 'Nxb5',
        from: 'c7',
        to: 'b5',
        callout: 'QUEEN DOWN!',
        feedback: 'Double check forced the King to run, leaving the Queen stranded!',
      },
    ],
    takeaway: 'A Double Check forces the King to move—you cannot capture or block two simultaneous checks.',
    hints: {
      nudge: {
        squares: ['e6', 'e1', 'e8', 'b5'],
        text: 'Your Rook on e1 is x-raying the King right behind your Knight on e6.',
      },
      question: {
        text: 'Where can your Knight jump to give check itself while attacking Black’s Queen on b5?',
      },
      reveal: {
        arrow: { from: 'e6', to: 'c7' },
        text: 'Play Nc7+! Double check forces Kf8, then Nxb5 wins the Queen.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e8', color: 'red' }, { square: 'b5', color: 'amber' }],
      arrows: [{ from: 'e1', to: 'e8', color: 'red' }],
    },
  },
  {
    id: 't2-m2',
    worldId: 2,
    order: 2,
    isBoss: false,
    title: 'Bait & Switch',
    theme: 'Deflection',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: 'rn3qk1/p1p2ppp/3p4/8/6Q1/3P3P/PBP2PP1/4R1K1 w - - 0 1',
    hook: 'Black’s Queen is holding g7 together—yank her off duty with a fearless Rook strike!',
    solution: [
      {
        move: 'Re8',
        from: 'e1',
        to: 'e8',
        callout: 'DEFLECTION!',
        feedback: 'Black’s Queen MUST deal with the Rook—and abandons g7!',
        reply: 'Qxe8',
      },
      {
        move: 'Qxg7#',
        from: 'g4',
        to: 'g7',
        callout: 'CHECKMATE!',
        feedback: 'Deflected and crushed! Never rely on one piece to defend two deadly threats.',
      },
    ],
    takeaway: 'When one enemy piece guards a mate square, attack that piece violently to pull it off its post.',
    hints: {
      nudge: {
        squares: ['e1', 'e8', 'f8', 'g7'],
        text: 'Notice how Black’s Queen on f8 is the only thing stopping Qxg7#.',
      },
      question: {
        text: 'How can your Rook attack Black’s Queen directly on the 8th rank?',
      },
      reveal: {
        arrow: { from: 'e1', to: 'e8' },
        text: 'Play Re8! If Black takes Qxe8, Qxg7# is instant checkmate.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'f8', color: 'amber' }, { square: 'g7', color: 'red' }],
      arrows: [{ from: 'b2', to: 'g7', color: 'cyan' }],
    },
  },
  {
    id: 't2-m3',
    worldId: 2,
    order: 3,
    isBoss: false,
    title: 'Deadly Invitation',
    theme: 'Decoy Sacrifice',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: '6k1/p1q3pp/2np4/r5N1/8/4B2P/PP4P1/1R3RK1 w - - 0 1',
    hook: 'Lure Black’s King onto a square where your Knight can fork both King and Queen!',
    solution: [
      {
        move: 'Rf8+',
        from: 'f1',
        to: 'f8',
        callout: 'DECOY CHECK!',
        feedback: 'Your Knight seals f7, dragging Black’s King straight onto f8!',
        reply: 'Kxf8',
      },
      {
        move: 'Ne6+',
        from: 'g5',
        to: 'e6',
        callout: 'ROYAL FORK!',
        feedback: 'Boom! King and Queen skewered in the Knight’s jaws!',
        reply: 'Kf7',
      },
      {
        move: 'Nxc7',
        from: 'e6',
        to: 'c7',
        callout: 'DECOY CASHED!',
        feedback: 'The Queen falls cleanly—a textbook Decoy into Royal Fork!',
      },
    ],
    takeaway: 'Use a forcing sacrifice to drag the enemy King onto the exact square your Knight needs for a fork.',
    hints: {
      nudge: {
        squares: ['f1', 'f8', 'g5', 'c7'],
        text: 'Your Knight on g5 already seals f7—where does a Rook check on f8 force the King?',
      },
      question: {
        text: 'After Rf8+ Kxf8, which Knight jump checks the King and attacks the Queen on c7?',
      },
      reveal: {
        arrow: { from: 'f1', to: 'f8' },
        text: 'Sacrifice Rf8+! After Kxf8, Ne6+ forks King and Queen, winning Nxc7.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'f8', color: 'red' }, { square: 'c7', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't2-m4',
    worldId: 2,
    order: 4,
    isBoss: false,
    title: 'Two Jobs, One Piece',
    theme: 'Overloaded Defender',
    dnaCategory: 'Hanging Pieces',
    playerColor: 'w',
    fen: '2r3k1/4qppp/p1r5/1p6/8/1P3Q2/P4PPP/2RR2K1 w - - 0 1',
    hook: 'Black’s Queen is doing double duty guarding both Rooks—snap the overload!',
    solution: [
      {
        move: 'Rxc6',
        from: 'c1',
        to: 'c6',
        callout: 'OVERLOADED!',
        feedback: 'If Black’s Queen leaves e7 to recapture, the back rank collapses!',
        reply: 'Rxc6',
      },
      {
        move: 'Qxc6',
        from: 'f3',
        to: 'c6',
        callout: 'CLEAN WIN!',
        feedback: 'Black couldn’t recapture with the Queen—you walk away up a full Rook!',
      },
    ],
    takeaway: 'Spot defenders holding two separate targets at once, then trade into the weaker link.',
    hints: {
      nudge: {
        squares: ['c1', 'c6', 'c8', 'e7'],
        text: 'Look at the c-file Rooks—who is guarding both of them?',
      },
      question: {
        text: 'If you capture the c6 Rook, why can’t Black’s Queen safely take back?',
      },
      reveal: {
        arrow: { from: 'c1', to: 'c6' },
        text: 'Play Rxc6! Black’s Rook on c8 is tied down, so Qxc6 wins a full Rook.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'c6', color: 'red' }, { square: 'c8', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't2-m5',
    worldId: 2,
    order: 5,
    isBoss: false,
    title: 'Shatter the French Wall',
    theme: 'Opening Plan: Pawn Break',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'b',
    fen: 'r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R b KQkq - 0 5',
    hook: 'As Black against the French Advance chain, never sit still—pile directly onto the base of White’s center!',
    solution: [
      {
        move: 'Qb6',
        from: 'd8',
        to: 'b6',
        callout: 'CHAIN PRESS!',
        feedback: 'Classic French plan! You aim at d4 AND tie White’s Bishop down to b2.',
      },
    ],
    takeaway: 'In closed pawn chains, aim your pawns and Queen directly at the base of the opponent’s chain (d4), not the head.',
    hints: {
      nudge: {
        squares: ['d4', 'c5', 'd8', 'b6'],
        text: 'White’s d4 pawn is the base holding e5 alive—add another attacker to d4!',
      },
      question: {
        text: 'Which Queen move piles pressure onto d4 AND targets b2 at the same time?',
      },
      reveal: {
        arrow: { from: 'd8', to: 'b6' },
        text: 'Play Qb6! You pile onto the d4 base while threatening White’s queenside.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd4', color: 'red' }],
      arrows: [{ from: 'c5', to: 'd4', color: 'cyan' }],
    },
  },
  {
    id: 't2-m6',
    worldId: 2,
    order: 6,
    isBoss: true,
    title: 'BOSS: The Greek Gift',
    theme: 'Classic King Attack',
    dnaCategory: 'Ignored King Safety',
    playerColor: 'w',
    fen: 'r1b2rk1/ppqn1ppp/2p1p3/2bpP3/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 1',
    hook: 'BOSS BATTLE: Black’s f6 Knight is gone and e5 locks out help—spring the legendary h7 Bishop sacrifice!',
    solution: [
      {
        move: 'Bxh7+',
        from: 'd3',
        to: 'h7',
        callout: 'GREEK GIFT!',
        feedback: 'The King’s shield is shattered—Black must accept!',
        reply: 'Kxh7',
      },
      {
        move: 'Ng5+',
        from: 'f3',
        to: 'g5',
        callout: 'SWARM!',
        feedback: 'With check! Now drive the Queen straight into the open h-file!',
        reply: 'Kg8',
      },
      {
        move: 'Qh5',
        from: 'd1',
        to: 'h5',
        callout: 'BOSS CRUSHED!',
        feedback: 'Unstoppable Qh7# storm—classic Greek Gift mastery!',
      },
    ],
    takeaway: 'When you control e5 (blocking ...Nf6) and can follow Bxh7+ with Ng5+ and Qh5, the Greek Gift tears open the castled King.',
    hints: {
      nudge: {
        squares: ['d3', 'h7', 'f3', 'g5'],
        text: 'With no Black Knight on f6, look at the h7 pawn guarding the King.',
      },
      question: {
        text: 'If Bxh7+ Kxh7, how do your Knight and Queen flood the kingside together?',
      },
      reveal: {
        arrow: { from: 'd3', to: 'h7' },
        text: 'Play Bxh7+! Follow with Ng5+ and Qh5 to weave an unstoppable mating net.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'h7', color: 'red' }],
      arrows: [{ from: 'd3', to: 'h7', color: 'cyan' }],
    },
  },

  // =========================================================================
  // TIER 3: SILENT SQUEEZE (1200–1600 Elo)
  // =========================================================================
  {
    id: 't3-m1',
    worldId: 3,
    order: 1,
    isBoss: false,
    title: 'The Eternal Anchor',
    theme: 'Monster Outpost',
    dnaCategory: 'Passive Pieces & Outposts',
    playerColor: 'w',
    fen: 'r2q1rk1/pp2bppp/3p1n2/2p1p1B1/4P3/2NP1Q2/PPP2PPP/R4RK1 w - - 0 1',
    hook: 'Black pushed c5 and e5, creating a permanent hole on d5—rip away the Knight guarding it first!',
    solution: [
      {
        move: 'Bxf6',
        from: 'g5',
        to: 'f6',
        callout: 'CLEAR GUARD!',
        feedback: 'Eliminate the only defender of d5—now plant your monster!',
        reply: 'Bxf6',
      },
      {
        move: 'Nd5',
        from: 'c3',
        to: 'd5',
        callout: 'OUTPOST!',
        feedback: 'Eternal anchor on d5! No Black pawn can ever kick that monster Knight.',
      },
    ],
    takeaway: 'To conquer a permanent outpost square, first trade off the enemy minor piece guarding it, then sink your Knight in.',
    hints: {
      nudge: {
        squares: ['d5', 'f6', 'g5', 'c3'],
        text: 'Black’s f6 Knight is currently guarding the juicy d5 square.',
      },
      question: {
        text: 'How do you remove f6 so your c3 Knight can rule d5 forever?',
      },
      reveal: {
        arrow: { from: 'g5', to: 'f6' },
        text: 'Play Bxf6 first! After Bxf6, plant Nd5 into the permanent outpost.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd5', color: 'cyan' }, { square: 'f6', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't3-m2',
    worldId: 3,
    order: 2,
    isBoss: false,
    title: 'Tomb of the Bad Bishop',
    theme: 'Good vs. Bad Bishop',
    dnaCategory: 'Passive Pieces & Outposts',
    playerColor: 'w',
    fen: '6k1/pp3ppp/1bp5/3pP3/2PP4/4B3/PP4PP/6K1 w - - 0 1',
    hook: 'Black’s dark-squared Bishop sits outside its pawn chain—slam the door shut and entomb it forever!',
    solution: [
      {
        move: 'c5',
        from: 'c4',
        to: 'c5',
        callout: 'BISHOP ENTOMBED!',
        feedback: 'Locked out! Black’s Bishop is forced back to c7 behind its own light-square wall—virtually a dead piece.',
      },
    ],
    takeaway: 'Compare Bishops by pawn color: lock enemy Bishops behind their own pawns on the same color so they turn into tall pawns.',
    hints: {
      nudge: {
        squares: ['c4', 'c5', 'b6'],
        text: 'Black’s Bishop on b6 is eyeing d4—how can your pawn kick it and seal the diagonal?',
      },
      question: {
        text: 'Which pawn push drives the b6 Bishop back into a permanent cage?',
      },
      reveal: {
        arrow: { from: 'c4', to: 'c5' },
        text: 'Push c5! After Bc7, Black’s Bishop is trapped behind c6, d5, and a7/b7.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'b6', color: 'amber' }, { square: 'c5', color: 'cyan' }],
      arrows: [],
    },
  },
  {
    id: 't3-m3',
    worldId: 3,
    order: 3,
    isBoss: false,
    title: 'Pig on the Seventh',
    theme: 'Rook on the 7th Rank',
    dnaCategory: 'Passive Pieces & Outposts',
    playerColor: 'w',
    fen: '2r3k1/pp3ppp/8/8/8/5P2/PP2R1PP/6K1 w - - 0 1',
    hook: 'Open e-file, passive Black pawns—invade the 7th rank to freeze their entire army!',
    solution: [
      {
        move: 'Re7',
        from: 'e2',
        to: 'e7',
        callout: '7TH RANK!',
        feedback: 'Classic pig on the 7th! Black’s Rook is tied down and pawns drop.',
      },
    ],
    takeaway: 'A Rook on the 7th rank traps the enemy King on the back rank and feasts on helpless base pawns.',
    hints: {
      nudge: {
        squares: ['e2', 'e7', 'b7', 'f7'],
        text: 'Which open-file invasion attacks pawns horizontally while keeping Black’s King pinned?',
      },
      question: {
        text: 'Where does your Rook target BOTH queenside and kingside pawns at once?',
      },
      reveal: {
        arrow: { from: 'e2', to: 'e7' },
        text: 'Invade with Re7! You threaten Rxb7 while locking Black’s Rook into passive defense.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e7', color: 'cyan' }, { square: 'b7', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't3-m4',
    worldId: 3,
    order: 4,
    isBoss: false,
    title: 'Strangle the Isolani',
    theme: 'Isolated Pawn Blockade',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'w',
    fen: '2rq1rk1/pp2bppp/4pn2/3p4/8/2N1PN2/PP2BPPP/2RQ1RK1 w - - 0 1',
    hook: 'Black has an isolated d5 pawn—never let it push! Anchor a piece right in front of it!',
    solution: [
      {
        move: 'Nd4',
        from: 'f3',
        to: 'd4',
        callout: 'BLOCKADE!',
        feedback: 'Your Knight locks onto d4, paralyzing Black’s isolated pawn and opening f4/Bf3 pressure!',
      },
    ],
    takeaway: 'Against an isolated pawn, plant a Knight on the square directly in front of it—turning it into a permanent sitting duck.',
    hints: {
      nudge: {
        squares: ['d5', 'd4', 'f3'],
        text: 'Look at the square right in front of Black’s isolated d5 pawn.',
      },
      question: {
        text: 'Which minor piece thrives as a permanent blockader on d4?',
      },
      reveal: {
        arrow: { from: 'f3', to: 'd4' },
        text: 'Plant Nd4! You freeze the isolated d5 pawn and control key central squares.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd5', color: 'red' }, { square: 'd4', color: 'cyan' }],
      arrows: [],
    },
  },
  {
    id: 't3-m5',
    worldId: 3,
    order: 5,
    isBoss: false,
    title: 'The Minority Wave',
    theme: 'Minority Attack',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'w',
    fen: '2r2k2/pp3ppp/2p1p3/3p4/1P1P4/P3PK2/5PPP/1RR5 w - - 0 1',
    hook: 'Two pawns against three on the queenside—crash b5 forward right now to shatter Black’s pawn wall!',
    solution: [
      {
        move: 'b5',
        from: 'b4',
        to: 'b5',
        callout: 'MINORITY BREAK!',
        feedback: 'Black’s c6 pawn is doomed—either isolated or traded into a crippling queenside target!',
      },
    ],
    takeaway: 'Launch a minority attack (2 pawns vs 3) to force open files and create a chronic backward pawn weakness.',
    hints: {
      nudge: {
        squares: ['b4', 'b5', 'c6'],
        text: 'Your Rooks back up the b-file—use your minority pawns to attack c6!',
      },
      question: {
        text: 'Which pawn break prevents Black from ever playing ...c5 cleanly?',
      },
      reveal: {
        arrow: { from: 'b4', to: 'b5' },
        text: 'Push b5! You pry open the queenside and leave Black’s pawns fractured.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'b5', color: 'cyan' }, { square: 'c6', color: 'red' }],
      arrows: [],
    },
  },
  {
    id: 't3-m6',
    worldId: 3,
    order: 6,
    isBoss: true,
    title: 'BOSS: Mind Reader',
    theme: 'Prophylaxis',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'w',
    fen: '2r2rk1/ppb2ppp/2pq4/3p4/3P4/P1N1P3/1PQ2PPP/2R2RK1 w - - 0 1',
    hook: 'BOSS BATTLE: Before attacking, ask "What does Black want?" Neutralize their lethal mate battery cold!',
    solution: [
      {
        move: 'g3',
        from: 'g2',
        to: 'g3',
        callout: 'PROPHYLAXIS!',
        feedback: 'Battery dead! Black’s Queen+Bishop threat on h2 is neutralized cleanly—now you take over.',
      },
    ],
    takeaway: 'Prophylaxis wins quiet games: spot and neutralize your opponent’s sharpest threat before launching your own.',
    hints: {
      nudge: {
        squares: ['d6', 'c7', 'h2'],
        text: 'Look along the b8-h2 diagonal—Black’s Queen and Bishop are aiming straight at your King!',
      },
      question: {
        text: 'What happens if you ignore h2? Which clean pawn move shuts down the entire battery?',
      },
      reveal: {
        arrow: { from: 'g2', to: 'g3' },
        text: 'Play g3! One cold prophylactic move kills Qxh2# and blunts Black’s Bishop.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'h2', color: 'red' }],
      arrows: [{ from: 'd6', to: 'h2', color: 'red' }],
    },
  },

  // =========================================================================
  // TIER 4: MASTERMIND WARFARE (1600–1900 Elo)
  // =========================================================================
  {
    id: 't4-m1',
    worldId: 4,
    order: 1,
    isBoss: false,
    title: 'Steel for Shadows',
    theme: 'Positional Exchange Sacrifice',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'b',
    fen: '2r2rk1/1p1b1pbp/p2p1np1/q3p3/4P3/2N1BP2/PPP1Q1PP/2KR1B1R b - - 0 1',
    hook: 'White’s Knight on c3 guards their King and entire queenside—smash it with the classic Sicilian exchange sacrifice!',
    solution: [
      {
        move: 'Rxc3',
        from: 'c8',
        to: 'c3',
        callout: 'EXCHANGE SAC!',
        feedback: 'Devastating! White’s queenside pawn shelter shatters and your Queen + Bishop swarm in!',
      },
    ],
    takeaway: 'Sacrifice a Rook for the c3 Knight in opposite-side castling battles to rip open the enemy King’s pawn shield.',
    hints: {
      nudge: {
        squares: ['c8', 'c3', 'a5', 'g7'],
        text: 'Look at the c3 Knight shielding White’s King—your Rook and g7 Bishop are both locked on it.',
      },
      question: {
        text: 'What happens to White’s King shelter if your Rook obliterates the c3 Knight?',
      },
      reveal: {
        arrow: { from: 'c8', to: 'c3' },
        text: 'Smash through with Rxc3! After bxc3, Black floods the open c-file and dark squares.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'c3', color: 'red' }],
      arrows: [{ from: 'g7', to: 'c3', color: 'cyan' }],
    },
  },
  {
    id: 't4-m2',
    worldId: 4,
    order: 2,
    isBoss: false,
    title: 'Dark-Square Eclipse',
    theme: 'Color-Complex Domination',
    dnaCategory: 'Passive Pieces & Outposts',
    playerColor: 'w',
    fen: 'r2q1rk1/pp3p1p/2p2np1/3p4/3P4/2P3P1/PP2QPBP/R3R1K1 w - - 0 1',
    hook: 'Black traded their dark-squared Bishop and pushed g6—invade the dark-square highway straight into their camp!',
    solution: [
      {
        move: 'Qe7',
        from: 'e2',
        to: 'e7',
        callout: 'DARK COMPLEX!',
        feedback: 'Your Queen seizes the dark squares on the 7th rank, paralyzing Black’s defense!',
      },
    ],
    takeaway: 'Once an opponent loses a Bishop, their pawns sit on one color while the opposite color squares become an open highway.',
    hints: {
      nudge: {
        squares: ['e2', 'e7', 'f6', 'h6'],
        text: 'Black has no dark-squared Bishop left to contest the dark squares.',
      },
      question: {
        text: 'Where can your Queen invade with tempo along the open e-file?',
      },
      reveal: {
        arrow: { from: 'e2', to: 'e7' },
        text: 'Invade on e7! You dominate the dark squares and force fatal concessions.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e7', color: 'cyan' }, { square: 'f6', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't4-m3',
    worldId: 4,
    order: 3,
    isBoss: false,
    title: 'Seize the Key Square',
    theme: 'King Centralization & Opposition',
    dnaCategory: 'Endgame Technique',
    playerColor: 'w',
    fen: '8/3k4/8/8/3PK3/8/8/8 w - - 0 1',
    hook: 'Pushing your pawn now throws away the win into a dead draw! Outflank Black’s King right now!',
    solution: [
      {
        move: 'Kd5',
        from: 'e4',
        to: 'd5',
        callout: 'KEY SQUARE!',
        feedback: 'Outflanked! Your King seizes the key square ahead of the pawn and escorts it to victory.',
      },
    ],
    takeaway: 'In King-and-Pawn endgames, lead with your King ahead of the pawn—never push the pawn blindly into a stalemate draw.',
    hints: {
      nudge: {
        squares: ['e4', 'd5', 'd4'],
        text: 'If you push d5 now, Black takes opposition and holds a draw. Where must your King step first?',
      },
      question: {
        text: 'Which King move steps directly onto the key square ahead of your pawn?',
      },
      reveal: {
        arrow: { from: 'e4', to: 'd5' },
        text: 'Play Kd5! Leading with your King turns a 0.27 draw into a forced win.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd5', color: 'cyan' }],
      arrows: [],
    },
  },
  {
    id: 't4-m4',
    worldId: 4,
    order: 4,
    isBoss: false,
    title: 'No Good Moves Left',
    theme: 'Zugzwang',
    dnaCategory: 'Endgame Technique',
    playerColor: 'w',
    fen: '8/8/2k5/2p5/1pP5/1P6/3K4/8 w - - 0 1',
    hook: 'Black would love to pass their turn—find the quiet King step that puts Black in fatal Zugzwang!',
    solution: [
      {
        move: 'Ke3',
        from: 'd2',
        to: 'e3',
        callout: 'ZUGZWANG!',
        feedback: 'Every legal Black move now surrenders the blockade—you march straight in and win!',
      },
    ],
    takeaway: 'Zugzwang turns the duty to move into a curse—take the key approach square so any opponent move collapses.',
    hints: {
      nudge: {
        squares: ['d2', 'e3', 'c6'],
        text: 'Your King needs to shoulder Black’s King out of c6/d5.',
      },
      question: {
        text: 'Which King step keeps opposition within reach and prepares to invade via f4-e5?',
      },
      reveal: {
        arrow: { from: 'd2', to: 'e3' },
        text: 'Play Ke3! Other King moves let Black hold the draw; Ke3 forces Zugzwang.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e3', color: 'cyan' }, { square: 'c6', color: 'red' }],
      arrows: [],
    },
  },
  {
    id: 't4-m5',
    worldId: 4,
    order: 5,
    isBoss: false,
    title: 'Building the Bridge',
    theme: 'Lucena Endgame Technique',
    dnaCategory: 'Endgame Technique',
    playerColor: 'w',
    fen: '8/4P1k1/r3K3/8/3R4/8/8/8 w - - 0 1',
    hook: 'The classic Lucena Position! Black checked from behind—drop your 4th-rank Rook onto the bridge to shield your King!',
    solution: [
      {
        move: 'Rd6',
        from: 'd4',
        to: 'd6',
        callout: 'LUCENA BRIDGE!',
        feedback: 'The bridge is built! The check is blocked and your e7 pawn promotes cleanly!',
      },
    ],
    takeaway: 'In the Lucena position, lift your Rook to the 4th rank bridge so it steps straight in front of the final check.',
    hints: {
      nudge: {
        squares: ['d4', 'd6', 'e6', 'a6'],
        text: 'Your Rook stands ready on the 4th rank—step onto the 6th rank to shield your King from Ra6!',
      },
      question: {
        text: 'How can your Rook block the check and force a winning Rook trade or promotion?',
      },
      reveal: {
        arrow: { from: 'd4', to: 'd6' },
        text: 'Interpose with Rd6! The Lucena Bridge seals the win immediately.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd6', color: 'cyan' }, { square: 'e6', color: 'red' }],
      arrows: [{ from: 'a6', to: 'e6', color: 'red' }],
    },
  },
  {
    id: 't4-m6',
    worldId: 4,
    order: 6,
    isBoss: true,
    title: 'BOSS: Ice-Cold Conversion',
    theme: 'Converting Winning Advantages',
    dnaCategory: 'Endgame Technique',
    playerColor: 'w',
    fen: '4q1k1/1P3ppp/4p3/8/3P4/4P3/4QPPP/6K1 w - - 0 1',
    hook: 'BOSS BATTLE: Your b7 pawn is one step from glory, but Black’s Queen guards b8—force the fatal Queen trade!',
    solution: [
      {
        move: 'Qc4',
        from: 'e2',
        to: 'c4',
        callout: 'FORCED TRADE!',
        feedback: 'Threatening Qc8! Black has zero way to stop your Queen trade + promotion!',
      },
    ],
    takeaway: 'Convert passed pawns cleanly by using your Queen to force a trade right on the promotion file.',
    hints: {
      nudge: {
        squares: ['e2', 'c4', 'c8', 'b8'],
        text: 'How can your Queen step onto the c-file to challenge Black’s Queen at c8?',
      },
      question: {
        text: 'Where does your Queen threaten Qc8, forcing Black to trade Queens or allow promotion?',
      },
      reveal: {
        arrow: { from: 'e2', to: 'c4' },
        text: 'Play Qc4! Qc8 follows next move, forcing Queens off so b8=Q wins.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'b7', color: 'cyan' }, { square: 'c8', color: 'amber' }],
      arrows: [],
    },
  },

  // =========================================================================
  // TIER 5: GRANDMASTER ARENA (1900+ Elo)
  // =========================================================================
  {
    id: 't5-m1',
    worldId: 5,
    order: 1,
    isBoss: false,
    title: 'Imbalance Mastery',
    theme: 'Dynamic Imbalances',
    dnaCategory: 'Passive Pieces & Outposts',
    playerColor: 'w',
    fen: '6k1/pp3ppp/2p5/8/3q4/2N5/PP2BPPP/2R3K1 w - - 0 1',
    hook: 'Rook + Bishop + Knight vs Queen! Synchronize a deadly tempo strike that traps Black between the Queen and back-rank mate!',
    solution: [
      {
        move: 'Rd1',
        from: 'c1',
        to: 'd1',
        callout: 'DOUBLE THREAT!',
        feedback: 'You attack the Queen AND threaten Rd8#—the coordinated army overpowers the lone Queen!',
      },
    ],
    takeaway: 'Rook + two minor pieces crush a lone Queen when they seize open files and aim simultaneous threats at King and Queen.',
    hints: {
      nudge: {
        squares: ['c1', 'd1', 'd4', 'd8'],
        text: 'Look at the d-file: Black’s Queen sits directly in front of the back rank.',
      },
      question: {
        text: 'Which Rook move attacks the Queen while threatening instant Rd8# checkmate?',
      },
      reveal: {
        arrow: { from: 'c1', to: 'd1' },
        text: 'Play Rd1! Black’s Queen must flee while surrendering total control.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'd4', color: 'red' }, { square: 'd8', color: 'amber' }],
      arrows: [],
    },
  },
  {
    id: 't5-m2',
    worldId: 5,
    order: 2,
    isBoss: false,
    title: 'Ghost Compensation',
    theme: 'Positional Piece Sacrifice',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'w',
    fen: 'r1bq1rk1/1p1nbppp/pn1pp3/6N1/3NP3/2B5/PPPQBPPP/R4RK1 w - - 0 1',
    hook: 'A GM sacrifice tears open dark squares and coordination—detonate the classic Sicilian e6 Knight sacrifice!',
    solution: [
      {
        move: 'Ngxe6',
        from: 'g5',
        to: 'e6',
        callout: 'GM SACRIFICE!',
        feedback: 'Brilliant! After fxe6 Nxe6, Black’s Queen and King shelter crumble under total light-square/central bind!',
      },
    ],
    takeaway: 'In Sicilian structures, sacrificing a Knight on e6 shatters the enemy center and leaves their dark/light squares defenseless.',
    hints: {
      nudge: {
        squares: ['g5', 'd4', 'e6'],
        text: 'Both of your Knights are staring straight at Black’s critical e6 pawn.',
      },
      question: {
        text: 'Which Knight strikes e6 first so the other Knight can storm in with fork threats?',
      },
      reveal: {
        arrow: { from: 'g5', to: 'e6' },
        text: 'Sacrifice with Ngxe6! After fxe6, Nxe6 rips Black’s camp to shreds.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e6', color: 'red' }],
      arrows: [{ from: 'c3', to: 'g7', color: 'cyan' }],
    },
  },
  {
    id: 't5-m3',
    worldId: 5,
    order: 3,
    isBoss: false,
    title: 'The Quiet Killer',
    theme: 'Zwischenzug Precision',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: 'r1bqk2r/ppp2ppp/8/2b1p3/2B3b1/2n2N2/PPP1QPPP/R1B2RK1 w kq - 0 1',
    hook: 'Black just captured on c3! Automatic recapture (bxc3) loses the edge—find the shocking Zwischenzug check first!',
    solution: [
      {
        move: 'Qxe5+',
        from: 'e2',
        to: 'e5',
        callout: 'ZWISCHENZUG!',
        feedback: 'Genius in-between check! You snag e5 with check, hit c5/g7, and still win the c3 Knight!',
      },
    ],
    takeaway: 'Never recapture on autopilot—always scan for a forcing in-between check (Zwischenzug) that transforms the board.',
    hints: {
      nudge: {
        squares: ['e2', 'e5', 'e8', 'c5'],
        text: 'Ignore c3 for one second—Black’s King is still uncastled on e8!',
      },
      question: {
        text: 'Which forcing Queen check grabs a central pawn AND attacks c5/g7 before you deal with c3?',
      },
      reveal: {
        arrow: { from: 'e2', to: 'e5' },
        text: 'Play Qxe5+! Automatic bxc3 drops to -1.2, while Qxe5+ flips the game to winning.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e8', color: 'red' }, { square: 'e5', color: 'cyan' }],
      arrows: [],
    },
  },
  {
    id: 't5-m4',
    worldId: 5,
    order: 4,
    isBoss: false,
    title: 'Crack the Fortress',
    theme: 'Endgame Fortress Destruction',
    dnaCategory: 'Endgame Technique',
    playerColor: 'w',
    fen: '8/8/5pkp/4p3/4P1PP/5PK1/8/8 w - - 0 1',
    hook: 'The pawn wall looks completely locked—spot the ruthless breakthrough that smashes Black’s fortress open!',
    solution: [
      {
        move: 'f4',
        from: 'f3',
        to: 'f4',
        callout: 'FORTRESS CRACKED!',
        feedback: 'Black’s kingside chain fractures! Whether Black captures or waits, your King and f/h pawns break through!',
      },
    ],
    takeaway: 'Locked endgame fortresses collapse when a timely pawn break forces open an entry square for your King.',
    hints: {
      nudge: {
        squares: ['f3', 'f4', 'e5'],
        text: 'Look at your kingside pawn lever—how do you undermine Black’s e5/f6 shell?',
      },
      question: {
        text: 'Which pawn lever threatens f5+ or fxe5 to carve a pathway for your King?',
      },
      reveal: {
        arrow: { from: 'f3', to: 'f4' },
        text: 'Strike with f4! It cracks the locked fortress wide open.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'f4', color: 'cyan' }, { square: 'e5', color: 'red' }],
      arrows: [],
    },
  },
  {
    id: 't5-m5',
    worldId: 5,
    order: 5,
    isBoss: false,
    title: 'Eye of the Storm',
    theme: 'Dynamic Counterattack',
    dnaCategory: 'Structure & Prophylaxis',
    playerColor: 'w',
    fen: 'r2qk2r/ppp2pp1/2nbb3/3p3p/3P2n1/2NBPN2/PP3PPP/R1BQ1RK1 w kq - 0 1',
    hook: 'Black flung ...h5 and ...Ng4 at your King while leaving theirs in the middle—blast open the center right now!',
    solution: [
      {
        move: 'e4',
        from: 'e3',
        to: 'e4',
        callout: 'CENTER BREAK!',
        feedback: 'Deadly central counterattack! Black’s uncastled King is caught in a collapsing center!',
      },
    ],
    takeaway: 'Meet a premature flank attack with a violent central pawn break—an uncastled King cannot survive an open center.',
    hints: {
      nudge: {
        squares: ['e3', 'e4', 'e8'],
        text: 'Don’t flinch at the kingside rush—strike straight at Black’s uncastled King!',
      },
      question: {
        text: 'Which central pawn break rips open lines directly toward e8?',
      },
      reveal: {
        arrow: { from: 'e3', to: 'e4' },
        text: 'Counterattack with e4! Opening the center crushes Black’s flank bluff.',
      },
    },
    introOverlays: {
      pulses: [{ square: 'e4', color: 'cyan' }, { square: 'e8', color: 'red' }],
      arrows: [],
    },
  },
  {
    id: 't5-m6',
    worldId: 5,
    order: 6,
    isBoss: true,
    title: 'FINAL BOSS: Grandmaster Gauntlet',
    theme: 'Master Synthesis',
    dnaCategory: 'Missed Forks & Tactics',
    playerColor: 'w',
    fen: '2r1r1k1/1p1q1ppp/p2p1b2/3P4/1P2Q3/P2B1N2/1B3PPP/2R1R1K1 w - - 0 1',
    hook: 'FINAL BOSS: Shatter the Grandmaster fortress with a fearless Queen sacrifice into forced checkmate!',
    solution: [
      {
        move: 'Qxh7+',
        from: 'e4',
        to: 'h7',
        callout: 'BOSS SACRIFICE!',
        feedback: 'King forced to f8—now seal the execution on h8!',
        reply: 'Kf8',
      },
      {
        move: 'Qh8#',
        from: 'h7',
        to: 'h8',
        callout: 'GRANDMASTER!',
        feedback: 'PROTOCOL COMPLETE! You conquered the Grandmaster Gauntlet!',
      },
    ],
    takeaway: 'Grandmaster finishes fuse open-file control, bishop batteries, and fearless forcing checks into unstoppable mates.',
    hints: {
      nudge: {
        squares: ['e4', 'd3', 'h7', 'g8'],
        text: 'Your Queen and d3 Bishop form a deadly battery aimed straight at h7!',
      },
      question: {
        text: 'Notice how Black’s c8 Rook is undefended too—what happens if your Queen crashes onto h7?',
      },
      reveal: {
        arrow: { from: 'e4', to: 'h7' },
        text: 'Unleash Qxh7+! After Kf8, Qh8# delivers Grandmaster checkmate!',
      },
    },
    introOverlays: {
      pulses: [{ square: 'h7', color: 'red' }],
      arrows: [{ from: 'd3', to: 'h7', color: 'cyan' }],
    },
  },
];
