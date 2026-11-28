# Changelog

All notable changes to Brickshift are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-11-27

### Added

- Brickshift, a colour-shift brick breaker: the paddle follows the mouse or your finger directly, or move it with ←/→ (A/D); launch with Space, Enter, ↑ or a tap.
- Colour-shift power bricks that change the ball's element: red **Fire** (pierces bricks, breaks silver bricks in one hit), blue **Multi-ball** (splits into 3 balls) and green **Wide** (a wider paddle). Each active power shows a chip with icon, label, seconds left and a timer bar; the ball glows in its element's colour, Fire adds a flame trail and warm screen-edge glow, Wide turns the paddle green.
- 6 hand-designed levels (Hello, Bricks; Rainbow Arch; Checkerboard; Sunny Smile; Fortress; Diamond) that then repeat 15% faster per round with higher brick points. Silver bricks need two hits.
- Robust swept circle-vs-rectangle collision against the exact Minkowski sum (offset faces + rounded corners), resolved in time order, so the ball never tunnels through bricks at any speed; unit-tested with `node:test`.
- Kid Mode (slower ball, wider paddle, 5 balls, longer powers and a safety net so the ball can't be lost in the first 10 seconds of each level) and Pro Mode (faster ball that speeds up on paddle hits, narrower paddle, shorter powers, 3 balls). Kid and Pro best scores are saved separately.
- How to Play dialog (first visit and "?"), pause/resume with P, Esc or the pause button, auto-pause when the tab is hidden, game-over screen with score, best, level reached, bricks broken and a "New high score!" celebration.
- Synthesized sound effects (Web Audio) with the global Family Arcade mute; particles, floating points and screen shake that respect `prefers-reduced-motion`.
- "Install app" button in the header when the browser can install the game.
- Installable, offline-capable PWA with a service worker (`familyArcade-color-brick-breaker-v1.0.0`) that only deletes its own old caches and never touches the visit counter request.
- Branding: Brickshift logo and mark (a ball with a red-blue-green trail breaking coloured bricks), favicon, SVG + PNG PWA icons, navy/orange/violet palette.
- In-app Feedback menu (footer and pause menu) opening pre-filled GitHub issue forms, issue templates and CONTRIBUTING.md with the triage flow.
- Anonymous visit counter in the footer via [Abacus](https://github.com/JasonLovesDoggo/abacus): one hit per browser session, no game data, skipped on localhost and with Do Not Track / Global Privacy Control.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link and "More apps" link), a "More games" link in the header, `LICENSE.md` (PolyForm Noncommercial 1.0.0), README License and Trademarks sections.
- Built on the Family Arcade kit (`shared/`, unchanged), with plain-Node unit tests and a dependency-free headless-browser smoke test.

[Unreleased]: https://github.com/lance6x5/color-brick-breaker/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/lance6x5/color-brick-breaker/releases/tag/v1.0.0
