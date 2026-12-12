# Changelog

All notable changes to Brickshift are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed

- **A new look: a late-1970s home console.** The game screen now sits in a woodgrain cabinet beside a ribbed black control deck with chrome switches (Difficulty, Select, Help, Sound, Pause) and a red, orange and yellow stripe band. Bricks are chunky and flat with a soft screen glow, the score reads like a segmented display, and titles use stacked stripe lettering. New typefaces: Audiowide for headings and the score, Rubik for everything else (bundled with the game, no downloads).
- **Light and dark themes** that follow your system setting: a daylight living room with warm wood and cream, or lights off with only the screen glowing.
- **Menus look like cartridge labels**: How to Play, Pause and Game over are printed labels on black cartridge shells.
- **How to Play is easier to scan**: shorter text and a picture of each colour-shift brick (Fire, Multi-ball, Wide). The start screen also shows the three powers before you serve.
- **Clearer big moments**: "Level clear" and "Game over" now get a full-screen title card with a stripe wipe and the bonus, and a lost ball flashes the bottom of the screen.
- **Phones**: the screen fills the width and all the controls sit together under it, within thumb reach, instead of two rows of big buttons above the game.
- Reduced motion now turns off particles, shake, pulsing bricks, stripe wipes and the screen glow entirely.
- Screen readers hear when a level starts or is cleared, when a power kicks in, when a ball is lost and when the game ends.

### Added

- **Game select**: every level you reach is unlocked on a shelf of cartridges (each with a mini map of the level). Start your next game on any unlocked level from the Select switch, the cartridge slot, the pause menu, the game-over screen or the L key. Kid and Pro progress are saved separately on your device.
- **Thumb strip** on touch screens: slide along the ribbed strip under the screen to steer, so your thumb never covers the ball; tap it to serve.
- **Undo for Kid/Pro switches**: flipping the Difficulty switch mid-game still starts a new game, but an Undo label now brings the old game back (paused) for a few seconds.

### Fixed

- The game-over screen no longer shows a stray word "null" when you didn't beat your best score.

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

[Unreleased]: https://github.com/lance6x5/color-brick-breaker/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/color-brick-breaker/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/lance6x5/color-brick-breaker/releases/tag/v1.0.0
