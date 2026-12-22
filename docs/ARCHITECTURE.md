# Cup-Fit 2.0

## Boundaries

- `core/GameEngine.ts`: deterministic board rules, collision/color checks, reversible commands, connected-component cuts, glue and ice. No DOM, renderer, platform API or external code.
- `core/Levels.ts`: ten authored scenarios and a seeded generator. The generator grows five connected regions over the board, then rotates their shapes. It does not store a solution.
- `core/Solver.ts`: bounded exact-cover search with the minimum-remaining-values heuristic and legal cut enumeration. It respects occupied cells, color targets, cut budgets and tutorial goals. It returns replayable actions or an explicit impossible/budget result.
- `core/Progress.ts`: versioned storage boundary, validation, sequential unlocks, stars, non-farmable completion rewards, hint spending, demo reward cooldown and cosmetic ownership. It tolerates blocked storage.
- `rendering/`: orthographic Three.js scene, procedural wood, physically based glossy extrusions, eyes and emotional reactions, ice, placement previews and animated scissors. No remote images or copied game assets.
- `platform/Platform.ts`: asynchronous platform boundary for initialization, feedback and demo rewards. A future VK Bridge adapter can implement this interface without modifying the puzzle engine.
- `main.ts`: browser controller, Pointer Events with capture/cancellation, keyboard controls, menus, tools, rendering lifecycle and victory handling.

## Rules

The 4×4 cup must be completely covered without overlap. Loose offcuts may remain on the table. Color dots constrain the covering piece's color. Additional tutorial goals are shown in the level instructions and must be satisfied before victory. Cutting consumes a level-specific budget; paint, glue and freeze are free and undoable. Frozen pieces cannot move, rotate, be painted, cut or glued until thawed. Pieces in the cup must be returned to the table before rotating or cutting. Glue joins adjacent pieces of the same color. On the table the second shape is attached to the right of the first if their cells touch.

## Persistence and economy

Storage key: `cup-fit-progress-v2`. Saves current campaign level, unlocked levels, best stars, coins, owned theme, chosen theme, sound setting and demo reward timestamp. A browser refresh restarts the current puzzle; it preserves campaign progress. Completion grants 40 coins once plus 10 per newly earned star. A hint costs 15 coins only when the solver finds a valid next action. Demo rewards add 25 coins at most once per minute. Generated levels do not grant campaign coins. No payment SDK, advertising SDK, telemetry, backend or personal data transmission is present.

## Delivery

Work is developed on `engine-v2`. GitHub Actions runs core tests, type checking, production bundling, Chromium tests on desktop and a mobile viewport, and uploads reports. Pages deployment depends on all verification steps. The branch candidate can be browser-verified at the Pages URL before merging to `main`. A main push repeats all checks and publishes the final artifact.

## VK integration follow-up

Implement `PlatformAdapter` with VK Bridge, add explicit cloud-save synchronization/conflict handling, and replace the demo economy with a server-authoritative ledger before adding real purchases. Client localStorage and cooldowns are intentionally unsuitable for valuable currency. VK catalog approval, production advertising, real payments, analytics consent and native application packaging are outside this release.
