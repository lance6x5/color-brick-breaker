<p align="center"><img src="icons/logo.svg" alt="Brickshift" width="420" /></p>

# Brickshift

**Break bricks. Shift colours. Change everything.** A colourful paddle-and-ball brick breaker for kids and grown-ups. Red, blue and green bricks shift your ball into a new element: **Fire** smashes straight through bricks, **Multi-ball** splits it into three, and **Wide** stretches your paddle.

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

![Visits](https://abacus.jasoncameron.dev/get/lance6x5.github.io/color-brick-breaker/shield)

_Repository: `color-brick-breaker`. Game 2 of the Family Arcade._

**Play it:** https://lance6x5.github.io/color-brick-breaker/

## How to play

Bounce the ball off your paddle to break every brick. Clear a level and the next one appears; after the 6th level the levels repeat, faster and worth more points.

| | Keyboard | Touch / mouse |
| --- | --- | --- |
| Move the paddle | ← → or A / D | The paddle follows your finger or the mouse, or slide your thumb along the strip under the screen (touch screens) |
| Serve the ball | Space, Enter or ↑ | Tap / click |
| Game select (choose a level) | L | Select switch, or the cartridge in the slot |
| Pause / resume | P or Esc | Pause switch |

### Colour-shift bricks

| Brick | Power | What it does |
| --- | --- | --- |
| Red (flame icon) | **Fire** | The ball turns red and smashes straight through bricks (even silver ones) without bouncing |
| Blue (three dots) | **Multi-ball** | The ball splits into 3 balls; when the timer runs out the extras pop and one ball stays |
| Green (arrows) | **Wide** | Your paddle grows about 50% wider |

Every active power shows as a chip at the top of the play field with its icon, a countdown in seconds and a shrinking timer bar (it blinks in the last 2 seconds). The ball glows in the colour of its element, Fire adds a flame trail and a warm glow at the edges of the screen, and Wide turns the paddle green. Hitting the same colour again refills its timer.

- **Score**: 10 per brick, 25 per power brick, 5 + 20 for silver bricks (2 hits), plus a level bonus of 50 × level. Repeat rounds multiply brick points (×2, ×3, ...).
- **Kid Mode**: slower ball, wider paddle, 5 balls, longer powers, and a glowing safety net along the bottom: the ball can't be lost for the first 10 seconds of each level.
- **Pro Mode**: faster ball that speeds up a little on every paddle hit, narrower paddle, shorter powers, 3 balls.
- If you wait, the ball launches by itself after a few seconds.
- Hit the ball with the edge of the paddle to send it off at a steep angle (up to 60 degrees).
- Kid and Pro best scores are saved separately on your device. Switching modes starts a new game.

### Game select

Every level you reach is unlocked in **Game select**, a shelf of cartridges with a little map of each level. Pick one to start your next game there (score starts at 0). Kid and Pro progress are saved separately on your device. Game select opens from the Select switch, the cartridge slot on wide screens, the pause menu, the game-over screen, or the L key.

### Switching Kid / Pro

Switching the Difficulty switch starts a new game. If you flip it by accident mid-game, an **Undo** label appears for a few seconds and brings your game back, paused.

How to Play opens automatically on your first visit and any time from the **?** button. The game pauses by itself when you switch tabs. Sound is synthesized in the browser; the mute button mutes every Family Arcade game on this site.

### Levels

1. Hello, Bricks · 2. Rainbow Arch · 3. Checkerboard · 4. Sunny Smile · 5. Fortress · 6. Diamond, then they repeat 15% faster each round.

## Features

- Zero dependencies, no build step: plain HTML, CSS and ES modules, Canvas 2D graphics and Web Audio sound.
- **Robust swept circle-vs-rectangle collision**: every step the ball is tested against the exact Minkowski sum of each brick, wall and the paddle (4 offset faces + 4 rounded corners), and contacts are resolved in time order. The ball never tunnels through a brick, even at thousands of pixels per second (unit-tested at 6,000 to 30,000 px/s).
- Fixed-timestep game loop, so the game runs at the same speed on 60 Hz and 120 Hz screens; crisp on high-DPI screens.
- Works offline after the first visit (great for car trips) and can be installed as an app: an **Install app** button appears in the header when your browser supports it (on iPhone/iPad it shows the Share > Add to Home Screen steps).
- A late-1970s console look: the screen sits in a woodgrain cabinet next to a ribbed black control deck with chrome switches. It follows your system theme: a daylight living room in light mode, lights off with a glowing screen in dark mode.
- Respects `prefers-reduced-motion`: no particles, shake, pulses, stripe wipes or screen glow.
- Screen-reader announcements for levels, powers, lost balls and game over.
- Colour is never the only cue: power bricks and timer chips also carry an icon and a label.
- Kid-safe: no ads, no accounts, no links out except the homepage, feedback and license links.

## Run locally

No install needed. Serve the **parent** folder so relative paths are tested from a subfolder, just like on GitHub Pages:

```bash
cd ..            # the folder that contains color-brick-breaker/
python -m http.server 8000
# open http://localhost:8000/color-brick-breaker/
```

Tests (Node 22+, no npm packages):

```bash
node --test                                                       # logic + kit unit tests
node tests/smoke.mjs http://localhost:8000/color-brick-breaker/   # headless Chrome/Edge smoke test
```

The smoke test checks for console errors, How to Play, keyboard/touch/mouse input, the Kid/Pro toggle, pause/resume, a forced game over with the high score saved, no page scroll at 375px and 1100px, an offline reload through the service worker, and installability.

## Deployment

GitHub Pages serves the `main` branch root as-is (`.nojekyll` is present). Every path is relative, so the game works at `https://lance6x5.github.io/color-brick-breaker/`. The service worker cache is named `familyArcade-color-brick-breaker-v<version>`; bump `CACHE_VERSION` in `sw.js` with `version.js` on each release so players get the update.

## Project layout

| Path | What it is |
| --- | --- |
| `index.html`, `style.css` | The game page (cabinet, control deck, thumb strip) and its light/dark console styles |
| `fonts/` | Audiowide and Rubik (woff2, Latin subset, SIL OFL 1.1; see `THIRD-PARTY-NOTICES.md`) |
| `art/woodgrain.svg` | The cabinet's woodgrain texture |
| `game.js` | Rendering, effects, input and wiring to the kit |
| `logic.js` | Pure game rules: levels, swept collision, ball/paddle physics, powers, scoring (unit-tested) |
| `arcade.config.js` | Per-game kit configuration (id, brand, version, repo, colours, How to Play text) |
| `version.js` | The version shown in the footer and pause menu |
| `shared/` | The **Family Arcade kit**: `arcade.js`, `install.js` + `install.css`, `audio.js`, `scores.js`, `input.js`, `ui.js`, `fx.js`, `engine.js`, `feedback.js`, `visits.js` |
| `style.base.css` | Kit base styles (header, dialogs, footer) |
| `sw.js`, `manifest.json`, `icons/` | PWA files |
| `tests/` | `logic.test.mjs` (game), `kit.test.mjs`, `helpers.mjs`, `smoke.mjs` (kit) |

### Adding a level

Levels are 10-character rows in `LEVELS` in `logic.js`: `.` empty, `y o v p` normal bricks, `S` silver (2 hits), `R` Fire, `B` Multi-ball, `G` Wide. The tests check that every level is valid and contains all three power colours.

## Privacy & analytics

Your scores and settings stay on your device (browser storage, keys starting with `familyArcade:`). There's no backend, no accounts and no ads.

The only outside request is an anonymous visit counter, shown in the footer:

- One anonymous page-load count per browser session, via the open-source [Abacus](https://github.com/JasonLovesDoggo/abacus) counter. Later loads in the same session only read the total.
- The request is always the same fixed URL (`/hit/lance6x5.github.io/color-brick-breaker`). It **never** includes scores, settings or anything about how you play. It is sent without cookies or credentials and with `referrerPolicy: no-referrer`. No cookies are set and no personal data is stored.
- [Do Not Track](https://developer.mozilla.org/docs/Web/HTTP/Headers/DNT) and [Global Privacy Control](https://globalprivacycontrol.org/) are respected (nothing is counted), and local development is never counted.
- Like any web request, the call reveals your IP address to the counter service.
- The count is approximate (it includes bots and is not unique visitors) and public (see the badge above).
- The page's Content Security Policy only allows connections to the site itself and the counter, and the service worker never caches or intercepts the counter request.

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the game footer or pause menu, or go to the [Issues page](https://github.com/lance6x5/color-brick-breaker/issues):

- [Report a bug](https://github.com/lance6x5/color-brick-breaker/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/color-brick-breaker/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form. They include only the game version and your browser, never your scores. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Brickshift follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking change to saved data (e.g. stored scores or settings need migration or are reset).
- **MINOR**: new features (new levels, powers, modes, options).
- **PATCH**: bug fixes.

The current version is shown in the footer and the pause menu ("Brickshift v1.1.0"). All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

Brickshift is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/color-brick-breaker/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

There are no third-party code dependencies; all code, art and sound are original. The two bundled typefaces (Audiowide and Rubik) are under the SIL Open Font License 1.1; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Trademarks

Brickshift and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
