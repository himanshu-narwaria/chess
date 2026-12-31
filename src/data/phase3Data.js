// Phase 3 Data: Opening Survival Lab (4 Core Systems) + Guess the Master's Plan (3 Historic Turning Points)

export const OPENING_SYSTEMS = [
  {
    id: 'italian',
    name: 'Italian Game',
    sideLabel: 'You play White',
    playerColor: 'w',
    startFen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    targetSquare: 'f7',
    targetZone: ['f7', 'd4'],
    pawnBreak: { from: 'd2', to: 'd4', label: 'c3 → d4 Central Strike' },
    planSummary: 'Prepare c3 and d4 to seize the center, castle fast, and aim pressure straight at f7.',
    goodPlans: ['c3', 'd3', 'O-O', 'd4', 'Nc3', 'Re1', 'a4', 'h3', 'Bg5', 'cxd4', 'Nbd2', 'Bb3'],
    keyBreakSans: ['d4', 'c3', 'O-O'],
    breakMessages: {
      c3: 'Textbook Italian prep! Supporting d4 while opening a safe retreat for your Bishop.',
      d4: 'Central strike! You challenge Black’s e5 anchor before their King castles.',
      'O-O': 'King tucked safely away—now your Rook is ready for the e1-e4/d4 battle.',
    },
    amateurTraps: [
      {
        san: 'Ng5',
        reason: 'Premature attack! Jumping Ng5 before castling or striking d4 lets Black defend cleanly with ...Nh6 or ...O-O and kick you back.',
      },
      {
        san: 'Bxf7+',
        reason: 'Hope-chess sacrifice! Taking f7 without backup hands Black a whole Bishop for one pawn.',
      },
      {
        san: 'Nxe5',
        reason: 'Poisoned center trap! Black recaptures Nxe5 and hits your c4 Bishop with tempo.',
      },
    ],
  },
  {
    id: 'london',
    name: 'London System',
    sideLabel: 'You play White',
    playerColor: 'w',
    startFen: 'rnbqkb1r/pp2pppp/5n2/2pp4/3P1B2/5N2/PPP1PPPP/RN1QKB1R w KQkq - 0 4',
    targetSquare: 'e5',
    targetZone: ['e5', 'c3'],
    pawnBreak: { from: 'e2', to: 'e4', label: 'Pyramid c3-e3 → e4 / Ne5 Outpost' },
    planSummary: 'Reinforce d4 with c3 and e3, tuck Nbd2 behind the chain, and plant your Knight on the e5 outpost.',
    goodPlans: ['c3', 'e3', 'Nbd2', 'Bd3', 'Be2', 'h3', 'O-O', 'Ne5', 'Bg3', 'a4', 'c4', 'e4'],
    keyBreakSans: ['c3', 'e3', 'Ne5'],
    breakMessages: {
      c3: 'Ironclad London pyramid! Even if Black takes cxd4, your d4 center stays rock solid.',
      e3: 'Solid pyramid complete—now your f1 Bishop and Nbd2 enter seamlessly.',
      Ne5: 'Monster e5 outpost anchored! Your London setup is humming.',
    },
    amateurTraps: [
      {
        san: 'dxc5',
        reason: 'Never surrender your d4 anchor early! Taking c5 lets Black’s e6 and Nc6 take over the entire center.',
      },
      {
        san: 'Nc3',
        reason: 'Blocking your c-pawn with Nc3 cripples the London structure—use c3 and Nbd2 instead!',
      },
      {
        san: 'Bxb8',
        reason: 'Giving away your prized London dark-squared Bishop for an undeveloped Knight helps Black develop!',
      },
    ],
  },
  {
    id: 'sicilian',
    name: 'Sicilian Defense',
    sideLabel: 'You play Black',
    playerColor: 'b',
    startFen: 'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq - 2 5',
    targetSquare: 'c4',
    targetZone: ['c4', 'd5'],
    pawnBreak: { from: 'd6', to: 'd5', label: '...a6 / ...e5 / ...d5 Counter-Break' },
    planSummary: 'Claim c4 & e5 dark squares, stop Bb5/Ndb5 raids with ...a6 or ...Nc6, and counterstrike the center with ...e5 or ...d5.',
    goodPlans: ['a6', 'Nc6', 'e6', 'e5', 'Be7', 'g6', 'Bg7', 'Bd7', 'O-O', 'd5', 'Rc8', 'b5', 'Qc7'],
    keyBreakSans: ['e5', 'd5', 'a6'],
    breakMessages: {
      a6: 'Classic Najdorf shield! Taking b5 away from White’s pieces while preparing ...e5 or ...b5.',
      e5: 'Bold central claim! Kicking White’s Knight and opening your f8 Bishop’s scope.',
      d5: 'Sicilian central counter-break! If you play ...d5 cleanly, Black’s counterplay explodes.',
    },
    amateurTraps: [
      {
        san: 'Bg4',
        reason: 'Greedy early pin! White answers Be3 or f3 and gains huge central tempo kicking your Bishop back.',
      },
      {
        san: 'Qb6',
        reason: 'Early Queen raid backfires—White defends calmly with Nb3 or Be3 and hunts your Queen.',
      },
      {
        san: 'Nxe4',
        reason: 'Poisoned pawn trap! White wins material cleanly after Nxe4 or Qa4+.',
      },
    ],
  },
  {
    id: 'french',
    name: 'French Defense',
    sideLabel: 'You play Black',
    playerColor: 'b',
    startFen: 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3',
    targetSquare: 'd4',
    targetZone: ['d4', 'c5'],
    pawnBreak: { from: 'c7', to: 'c5', label: '...c5 & ...f6 Chain Demolition' },
    planSummary: 'Never accept a cramped cage—immediately attack White’s d4 chain base with ...c5, ...Nc6, and ...Qb6!',
    goodPlans: ['c5', 'Nc6', 'Qb6', 'Bd7', 'cxd4', 'Nge7', 'Nf5', 'f6', 'Be7', 'O-O', 'a6', 'Nh6', 'Be7'],
    keyBreakSans: ['c5', 'Qb6', 'f6'],
    breakMessages: {
      c5: 'Direct strike at the chain base! White’s d4 anchor is under immediate pressure.',
      Qb6: 'Classic French squeeze! Piling onto d4 while eyeing White’s undefended b2 pawn.',
      f6: 'Second wave! Undermining the tip of White’s e5 chain to open lines for your pieces.',
    },
    amateurTraps: [
      {
        san: 'f5',
        reason: 'Self-imprisonment! Pushing ...f5 tombs your own c8 Bishop forever—hit e5 with ...f6 or d4 with ...c5 instead!',
      },
      {
        san: 'b6',
        reason: 'Too passive! Playing ...b6 leaves c6 weak and ignores the urgent ...c5 strike at White’s center.',
      },
      {
        san: 'Qh4',
        reason: 'Premature Queen sortie—White develops Nf3 with tempo while kicking your Queen away.',
      },
    ],
  },
];

export const MASTER_PLANS = [
  {
    id: 'morphy-1858',
    title: 'The Opera House Sacrifice',
    players: 'Paul Morphy vs. Duke Karl & Count Isouard · Paris, 1858',
    playerColor: 'w',
    fen: 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10',
    situation: 'Black just played 9...b5 to chase your c4 Bishop. Most players safely retreat—what is Morphy’s plan?',
    gmMove: {
      san: 'Nxb5',
      from: 'c3',
      to: 'b5',
      headline: 'Morphy sacrificed a full Knight on b5 to drag open lines and castle queenside with crushing tempo!',
    },
    amateurMove: {
      san: 'Be2',
      from: 'c4',
      to: 'e2',
      headline: 'Tempting amateur retreat: saves the Bishop calmly, letting Black catch up with ...Nbd7 and survive.',
    },
    reasoningQuestion: 'Why did Morphy sacrifice a whole Knight instead of retreating Be2?',
    reasoningOptions: [
      {
        id: 'a',
        text: 'Rip open the b/d-files and attack Black’s uncastled King with Bxb5+ and O-O-O before Black develops',
        correct: true,
      },
      {
        id: 'b',
        text: 'Trade down into a simplified Bishop endgame up a pawn',
        correct: false,
      },
      {
        id: 'c',
        text: 'Because c4 was trapped and had no safe retreat squares',
        correct: false,
      },
    ],
  },
  {
    id: 'fischer-1956',
    title: 'Game of the Century',
    players: 'Donald Byrne vs. Bobby Fischer (Age 13) · New York, 1956',
    playerColor: 'b',
    fen: 'r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 3 17',
    situation: 'White’s c5 Bishop just attacked your Queen on b6 while your Knight sits on c3. Find 13-year-old Fischer’s immortal stroke!',
    gmMove: {
      san: 'Be6',
      from: 'g4',
      to: 'e6',
      headline: 'Fischer ignored the Queen attack completely! Taking on b6 walks straight into ...Bxc4+ and a lethal windmill mate net.',
    },
    amateurMove: {
      san: 'Qc7',
      from: 'b6',
      to: 'c7',
      headline: 'Tempting amateur move: instinctively saves the Queen, allowing White to play Qxc3 and consolidate.',
    },
    reasoningQuestion: 'Why did Fischer leave his Queen hanging on b6 and play 17...Be6!!?',
    reasoningOptions: [
      {
        id: 'a',
        text: 'Sacrificing the Queen unleashes ...Bxc4+ and a devastating discovered-check windmill against White’s trapped King',
        correct: true,
      },
      {
        id: 'b',
        text: 'To trade light-squared Bishops and play for a quiet draw',
        correct: false,
      },
      {
        id: 'c',
        text: 'Because Qc7 was an illegal move in this position',
        correct: false,
      },
    ],
  },
  {
    id: 'kasparov-1999',
    title: 'Kasparov’s Immortal',
    players: 'Garry Kasparov vs. Veselin Topalov · Wijk aan Zee, 1999',
    playerColor: 'w',
    fen: 'b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 1 24',
    situation: 'Black’s Queen challenges yours on d6. Automatic Queen trades throw away the attack—unleash Kasparov’s master plan!',
    gmMove: {
      san: 'Rxd4',
      from: 'd1',
      to: 'd4',
      headline: 'Kasparov sacrificed his Rook to clear d4 for Qxd4+, hunting Black’s King across the open board!',
    },
    amateurMove: {
      san: 'Qxd6',
      from: 'f4',
      to: 'd6',
      headline: 'Tempting amateur trade: simplifies into a quiet Rook endgame where Black’s extra passed d4 pawn actually fights back!',
    },
    reasoningQuestion: 'Why did Kasparov sacrifice his Rook on d4 instead of trading Queens with Qxd6?',
    reasoningOptions: [
      {
        id: 'a',
        text: 'After 24...cxd4, 25. Qxd4+ pulls Black’s King out into a devastating crossfire of Queen, Rook, Knight, and Bishop',
        correct: true,
      },
      {
        id: 'b',
        text: 'To trap Black’s dark-squared Bishop on a8',
        correct: false,
      },
      {
        id: 'c',
        text: 'Because Qxd6 loses a Knight to ...Nxd5',
        correct: false,
      },
    ],
  },
];
