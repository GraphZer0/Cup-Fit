# Cup-Fit 2.0

A cozy Russian-language 3D packing puzzle built with TypeScript, Three.js and Vite.

- Ten campaign levels, sequential unlocks, stars and a seeded free-play generator.
- Glossy connected characters, animated eyes and reactions, a wooden table and a rounded cup.
- Pointer/touch dragging, valid/invalid placement previews and keyboard placement.
- Gesture-controlled animated scissors, rotation, glue, painting, freeze/thaw and undo.
- Local campaign saves, coins, paid-in-coins solver hints and a demo cosmetic shop. No real money or real ads.
- An independent rules engine, bounded exact-cover solver and a platform adapter boundary for VK Mini Apps.

## Run

Node.js 24 is required for native TypeScript core tests.

```sh
npm ci
npm run dev
```

Open the URL Vite prints with the `/Cup-Fit/` path. For a production build:

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run preview
```

The first CI run creates the dependency lockfile after successful verification. Subsequent installs use `npm ci`.

## Play

Drag a figure into the cup; green indicates a legal position. Select a figure to use a tool. Scissors work on the table: swipe across the figure or choose an axis and line. Offcuts may remain on the table. Paint must match colored dots. Glue joins adjacent figures of one color. The snowflake toggles a movement lock. Every puzzle action is undoable.

For keyboard play select a numbered figure button, use arrows to choose its top-left cell (starting at 0,0), and press Enter. R rotates, Backspace returns a figure to the table, Ctrl/⌘ Z undoes. Escape cancels the selected tool.

## Publishing and quality

GitHub Actions verifies core rules and solvability, type-checks, builds and runs Chromium browser tests with desktop and mobile configurations before deploying Pages. Development is on `engine-v2`; `main` is updated only after verification.

Game: https://graphzer0.github.io/Cup-Fit/

See [architecture and integration boundaries](docs/ARCHITECTURE.md). All new game logic, procedural graphics and UI are implemented in this project; runtime dependencies retain their respective MIT/Apache licenses. No third-party game source or reference images are bundled.
