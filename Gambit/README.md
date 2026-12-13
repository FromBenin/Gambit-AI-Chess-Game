# Gambit — AI Chess

Open **dist/index.html** in a modern browser. Everything needed to play is in that one file. No server, API key, or package installation is needed.

You start as White against Nova on Medium. Click a piece and its destination, drag it, or use the arrow keys and Enter or Space. Escape cancels selection. Use **New game** for Black, a random side, two local players, or computer vs. computer. The clocks track elapsed thinking time starting with the first move. There is no time limit.

- **Easy** evaluates one move ahead with some variation.
- **Medium** searches up to three half-moves with extra analysis of captures, promotions, and checks.
- **Hard** searches up to six half-moves with a larger time budget. The depth reached varies with position and device speed.
- Medium and Hard can start with a short opening line. After that, the engine uses iterative deepening, alpha-beta pruning, and move ordering. It scores material, activity, pawn structure, development, and king safety. It runs locally in a worker with a shorter synchronous fallback.
- **Hint** highlights a suggested move. **Undo** returns to your previous turn against Nova or takes back one half-move in the other modes.
- Select a move or use the history arrows to review a position. Use the last arrow to return to live play. The copy button exports the moves in algebraic notation.
- Castling, en passant, and all four promotion choices are supported. The game automatically draws on threefold repetition or after 100 half-moves without a capture or pawn move. It also detects stalemate and common insufficient-material positions.
- Board theme, coordinates, move markers, and sound preferences are stored locally where supported. Reloading starts a fresh game.

## Development

The source uses plain JavaScript and SVG. Run these commands from the project root with Node.js 20 or newer. There are no dependencies to install.

```sh
node build.mjs
node tests/engine.cjs
node tests/game.cjs
```

Edit src/index.pen.html, src/style.css, src/pieces.svg, src/landscape.svg, src/engine.js, and src/app.js. The build script embeds these files into dist/index.html. The engine tests check legal move counts and tactical positions. The game tests exercise the bundled scripts with a simulated DOM. They do not check browser rendering.

Based on [Nosa’s original CodePen](https://codepen.io/editor/smartkid/pen/0183fc3b-e8e1-7103-aa26-2745ca6e668b). See LICENSE.txt.
