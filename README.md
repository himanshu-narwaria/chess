# CHECKMATE PROTOCOL

A cyber-tactical chess strategy mastery single-page web app taking players from **400 Elo** to **2000+ Elo** through play-first tactical crises, living sparring rivals, X-Ray threat overlays, and blunder DNA training.

## Features

- **5-Tier Campaign (30 Stockfish-Verified Missions + 5 Boss Battles):**
  1. *Street Tactics* (400–800 Elo)
  2. *The Trap Maker* (800–1200 Elo)
  3. *Silent Squeeze* (1200–1600 Elo)
  4. *Mastermind Warfare* (1600–1900 Elo)
  5. *Grandmaster Arena* (1900+ Elo)
- **PGN Autopsy ("Rewrite History"):** Paste any PGN or FEN to detect the top 3 biggest evaluation swings and turn each blunder into an interactive boss encounter.
- **Mind's Eye (Sniper Preview Mode):** Toggle Fog-of-War (`Mind's Eye`) to hide legal move dots and lock in your candidate threat arrow before executing moves.
- **Socratic Sparring & Living Rivals:** Play 5 adaptive personalities (*Blaze*, *Bastion*, *Mirage*, *Anvil*, *Echo*) powered by client-side **`stockfish-19-lite-single`** WASM Web Worker (with offline JS minimax + capture quiescence fallback), live plain-English coaching translations, 3-level Socratic hints, reactive event trash-talk, and a cracking/sparking Momentum Eval Bar.
- **X-Ray Threat Mode:** Animated pin/skewer lasers, pulsing red hanging-piece halos, outpost tiles, pawn tension indicators, and weak-square heatmaps.
- **Blunder Radar & DNA Lab:** Tracks mistake categories in `localStorage` and generates spaced-repetition Nemesis Drills.
- **Daily 3-Minute Blitz Gauntlet:** 5 rapid escalating missions against a shrinking clock with persistent high scores.

## Getting Started

```bash
npm install
npm run dev
```

## Build & Verify

```bash
npm run build
npm run verify
```
