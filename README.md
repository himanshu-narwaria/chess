# CHECKMATE PROTOCOL

A quiet place to get better at chess. Pick how you want to play, then it's just you, the board and at most two buttons. Everything runs on your device, works offline and needs no account.

## Ways to play

- **Play a rival:** Five computer opponents from about 750 to 1950: *Blaze*, *Bastion*, *Mirage*, *Anvil* and *Echo*. Your game is saved after every move, so you can leave and carry on later.
- **Campaign:** 30 tactics missions in five levels, each solution checked with Stockfish.
- **Blitz:** Five puzzles in three minutes. A wrong move costs five seconds.
- **Openings:** Play the Italian, London, Sicilian or French to move 10. Common traps are caught and explained.
- **Master games:** Find the move a grandmaster played, then the reason for it.
- **Review a game:** Finish a game or paste a PGN or FEN. See where it turned, then replay your own mistakes until you find the better move.
- **Progress:** Your skills, weakest themes, daily goals and a rank card to share.

## While you play

- **Take back** and **Hint** sit under the board. The first hint asks a question; the second shows the move.
- The **menu** holds everything else: blunder alerts, evaluation bar, threats, sound, flip board, resign.
- **Keyboard:** arrows and Enter move pieces, `H` hint, `X` threats, `Ctrl+Z` take back.

The engine is Stockfish 19 lite in a Web Worker, with a small JavaScript engine as a fallback. Progress is kept in the browser's local storage; back it up or restore it from Settings.

## Getting Started

```bash
npm install
npm run dev
```

## Build and test

```bash
npm run build
npm run verify       # checks every campaign solution with Stockfish
npm run test:smoke   # browser tests; run the build first
```

## How the code is laid out

- `src/components/PlayShell.jsx` is the one play screen every mode shares. It takes a board, a message and up to two actions; anything else belongs in `menu`.
- `src/hooks/useRoute.js` gives each screen its own address, so the browser's back button works.
- `src/engine/game.js` stores a game as its list of moves. `src/engine/gameReview.js` grades those moves.
