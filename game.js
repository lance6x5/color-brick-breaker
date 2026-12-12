// Brickshift: rendering, sound/visual effects and wiring to the Family Arcade kit.
// Pure rules (levels, swept collision, physics, powers, scoring, Game select progress) live in ./logic.js.
// The look: a late-1970s home console. The canvas is the CRT screen (dark in both themes); the page
// around it (woodgrain cabinet, ribbed deck, chrome switches) is style.css.
import config from './arcade.config.js';
import { bootArcade } from './shared/arcade.js';
import {
  W, H, TOP, PADDLE_Y, PADDLE_H, SHIELD_Y, LEVELS, MODES,
  createGame, stepGame, nextLevel, levelNumber, recordReached, clampLevel
} from './logic.js';

const kit = bootArcade(config);
const { audio, fx, ui, scores, store } = kit;
const canvas = document.getElementById('game');
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ the screen palette
// The CRT stays dark in both themes; only its glass sheen follows the room light.
const DISPLAY = '"Audiowide", "Rubik", system-ui, sans-serif';
const UI_FONT = '"Rubik", system-ui, -apple-system, "Segoe UI", sans-serif';
const SCR = {
  bg: '#14100d',
  bgCenter: '#221b16',
  hud: '#1b1511',
  text: '#f3e7cf',
  muted: '#bfae93',
  ghost: '#2b231c',
  ink: '#1a120c',
  red: '#d8352a',
  orange: '#ee7d21',
  yellow: '#f5b82a',
  cream: '#fff6e0',
  danger: '#ff6a4d'
};
const STRIPES = [SCR.red, SCR.orange, SCR.yellow];
const BRICK_COLORS = { y: '#f5b82a', o: '#ee7d21', v: '#a77be0', p: '#f0708e', S: '#cfc6b8', R: '#e8352b', B: '#3b93ea', G: '#55bd4b' };
const BRICK_LIP = { y: '#b98318', o: '#b0561a', v: '#7651a8', p: '#b54a65', S: '#968c7d', R: '#a51f17', B: '#2366a8', G: '#33822e' };
const POWER = {
  fire: { color: BRICK_COLORS.R, label: 'FIRE', long: 'Fire', what: 'smashes straight through bricks', ch: 'R' },
  multi: { color: BRICK_COLORS.B, label: 'MULTI', long: 'Multi-ball', what: 'splits into three balls', ch: 'B' },
  wide: { color: BRICK_COLORS.G, label: 'WIDE', long: 'Wide', what: 'stretches your paddle', ch: 'G' }
};

// A flame with one lick, drawn on a 16-unit grid (shared by the canvas and the How to Play legend).
const FLAME_D = 'M8 0.8c0.6 2.6 4.6 4.4 4.6 8.8a4.6 4.6 0 0 1-9.2 0c0-2 1-3.5 2-4.3 0.1 1.5 0.8 2.6 1.8 2.9-0.6-2.7 0-5.3 0.8-7.4z';
const FLAME = new Path2D(FLAME_D);

// Reduced motion: no particles, shake, pulses or sweeps; the CRT glow is off too.
const rmQuery = matchMedia('(prefers-reduced-motion: reduce)');
let RM = rmQuery.matches;
rmQuery.addEventListener?.('change', (e) => (RM = e.matches));
let sheen = 0.06;
function readTheme() {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--screen-sheen'));
  sheen = Number.isFinite(v) ? v : 0.06;
}
readTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', readTheme);
document.fonts?.load?.(`400 20px ${DISPLAY}`).catch(() => {});
document.fonts?.load?.(`500 12px ${UI_FONT}`).catch(() => {});

const burst = (...a) => {
  if (!RM) fx.burst(...a);
};
const shake = (m, d) => {
  if (!RM) fx.shake(m, d);
};

// ------------------------------------------------------------------ state
let state = 'ready'; // ready | playing | clearing | dying | over
let startLevel = 0; // Game select: where the next run starts (0-based)
let game = createGame(ui.mode, seed(), startLevel);
let best = scores.getBest(ui.mode);
let banner = { text: '', sub: '', t: 0, max: 1 };
let stateT = 0;
let clock = 0;
let paddleSquash = 0;
let shownScore = 0;
let scoreFlash = 0;
let lostFlash = 0;
let pointerX = null; // logical x of the mouse/finger; null = keyboard control
let launchQueued = false;
const trails = new WeakMap();
const floats = []; // floating "+10" texts
const ghosts = []; // broken bricks popping out

function seed() {
  return (Math.random() * 2 ** 32) >>> 0;
}

const reachedKey = (mode) => `reached:${mode}`;
const getReached = (mode = ui.mode) => recordReached(store.get(reachedKey(mode)), 0);
function saveReached(level) {
  const next = recordReached(store.get(reachedKey(ui.mode)), level);
  store.set(reachedKey(ui.mode), String(next));
}

// ------------------------------------------------------------------ touch thumb strip
// On touch screens a ribbed strip under the screen steers the paddle, so your thumb never hides the ball.
const pad = document.getElementById('paddle-pad');
const rail = pad.querySelector('.pad-rail');
const knob = document.getElementById('pad-knob');
let padBox = null;
function measurePad() {
  if (!pad || getComputedStyle(pad).display === 'none') {
    padBox = null;
    return;
  }
  const r = rail.getBoundingClientRect();
  padBox = { left: r.left, width: r.width, knob: knob.offsetWidth };
}
function padToX(clientX) {
  measurePad();
  if (!padBox) return null;
  const f = Math.max(0, Math.min(1, (clientX - padBox.left) / padBox.width));
  return f * W;
}
pad.addEventListener('pointerdown', (e) => {
  if (blocked()) return;
  e.preventDefault();
  try {
    pad.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  pad.classList.add('is-active');
  const x = padToX(e.clientX);
  if (x !== null) pointerX = x;
  press();
});
pad.addEventListener('pointermove', (e) => {
  if (blocked() || !pad.classList.contains('is-active')) return;
  const x = padToX(e.clientX);
  if (x !== null) pointerX = x;
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, () => pad.classList.remove('is-active'));
window.addEventListener('resize', measurePad);
matchMedia('(pointer: coarse)').addEventListener?.('change', measurePad);
let knobX = -1;
function updateKnob() {
  if (!padBox) return;
  const x = Math.round(Math.max(0, Math.min(padBox.width - padBox.knob, (game.paddle.x / W) * padBox.width - padBox.knob / 2)));
  if (x !== knobX) {
    knobX = x;
    knob.style.setProperty('--knob-x', `${x}px`);
  }
}

const engine = kit.createEngine({ canvas, container: document.getElementById('screen-fit'), height: H, minAspect: W / H, maxAspect: W / H, update, render, onResize: measurePad });

const input = kit.createInput({
  element: canvas,
  keys: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], launch: ['Space', 'Enter', 'ArrowUp', 'KeyW'] },
  toLogical: engine.toLogical,
  isBlocked: () => ui.isBlocking() || ui.paused
});

const blocked = () => ui.isBlocking() || ui.paused;

function press() {
  if (state === 'ready') start();
  else if (state === 'playing') launchQueued = true;
}
input.on('launch', press);
input.on('left', () => (pointerX = null));
input.on('right', () => (pointerX = null));
input.on('pointerdown', ({ x }) => {
  pointerX = x;
  press();
});
input.on('drag', ({ x }) => (pointerX = x));
// The paddle follows the mouse directly, even without a button pressed.
canvas.addEventListener('pointermove', (e) => {
  if (blocked() || (e.pointerType !== 'mouse' && e.buttons === 0)) return;
  pointerX = engine.toLogical(e.clientX, e.clientY).x;
});

// ------------------------------------------------------------------ status for screen readers
const statusEl = document.getElementById('game-status');
let statusTimer = 0;
function say(text) {
  if (!statusEl) return;
  clearTimeout(statusTimer);
  statusEl.textContent = '';
  statusTimer = setTimeout(() => (statusEl.textContent = text), 60);
}

// ------------------------------------------------------------------ run lifecycle

function reset(level = startLevel) {
  startLevel = clampLevel(level);
  game = createGame(ui.mode, seed(), startLevel);
  state = 'ready';
  stateT = 0;
  banner.t = 0;
  launchQueued = false;
  shownScore = 0;
  floats.length = 0;
  ghosts.length = 0;
  best = scores.getBest(ui.mode);
  fx.clear();
  input.clear();
  if (engine.paused) engine.resume();
  updateSlot();
}

// The cartridge in the deck's slot names the level the next game starts on.
function updateSlot() {
  const lv = LEVELS[startLevel];
  const modeName = ui.mode === 'pro' ? 'Pro' : 'Kid';
  const set = (id, t) => {
    const n = document.getElementById(id);
    if (n) n.textContent = t;
  };
  set('slot-num', `Level ${startLevel + 1}`);
  set('slot-name', lv.name);
  set('slot-best', `${modeName} best: ${best === null || best === undefined ? 'none yet' : best}`);
  document.getElementById('cart-slot')?.setAttribute('aria-label', `Game select: level ${startLevel + 1}, ${lv.name}, is inserted. Choose a level.`);
}

function start() {
  if (state !== 'ready') reset();
  state = 'playing';
  launchQueued = true;
  audio.sfx.start();
  const lv = LEVELS[game.level];
  showBanner(`LEVEL ${levelNumber(game)}`, lv.name);
  say(`Level ${levelNumber(game)}: ${lv.name}. ${game.lives} balls.`);
}

function showBanner(text, sub = '', t = 1.6) {
  banner = { text, sub, t, max: t };
}

function finish() {
  state = 'over';
  const result = scores.submit(game.score, ui.mode);
  best = result.best;
  if (result.isNew) {
    audio.sfx.highScore();
    burst(W / 2, H / 2, { count: 60, colors: [...STRIPES, SCR.cream], speed: 420, life: 1.4, gravity: 200, shape: 'square', size: 5 });
  } else audio.sfx.gameOver();
  updateSlot();
  say(result.isNew ? `Game over. New high score: ${game.score}.` : `Game over. Score ${game.score}. Best ${result.best}.`);
  ui.showGameOver({
    score: game.score,
    best: result.best,
    isNew: result.isNew,
    details: [
      ['Level reached', levelNumber(game)],
      ['Bricks broken', game.bricksBroken]
    ],
    onPlayAgain: () => {
      reset();
      start();
    }
  });
  // Second action on the game-over label: pick a different cartridge.
  const actions = $('#gameover-dialog .dialog-actions');
  if (actions && !actions.querySelector('.btn-levels')) {
    actions.append(actionButton('Choose level', () => {
      ui.hideGameOver();
      reset();
      openLevels();
    }));
  }
}

function actionButton(text, onclick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-levels';
  b.textContent = text;
  b.addEventListener('click', onclick);
  return b;
}

// ------------------------------------------------------------------ mode switch with undo
// The kit starts a new game when Kid/Pro is switched. Mid-run that used to wipe the game silently;
// now a label offers Undo for a few seconds, which brings the old game back, paused.
const toast = document.getElementById('toast');
let toastTimer = 0;
let undoStash = null;
let restoring = false;
function showToast(text, actionText, onAction, ms = 7000) {
  clearTimeout(toastTimer);
  const span = document.createElement('span');
  span.textContent = text;
  const parts = [span];
  if (actionText) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = actionText;
    b.addEventListener('click', onAction);
    parts.push(b);
  }
  toast.replaceChildren(...parts);
  toast.classList.add('is-shown');
  toastTimer = setTimeout(hideToast, ms);
}
function hideToast() {
  clearTimeout(toastTimer);
  toast.classList.remove('is-shown');
  undoStash = null;
}
function undoModeSwitch() {
  if (!undoStash) return;
  restoring = true;
  document.getElementById(undoStash.mode === 'pro' ? 'mode-pro' : 'mode-kid')?.click();
  restoring = false;
}

ui.bind({
  canPause: () => state === 'playing' || state === 'clearing',
  onPause: () => {
    engine.pause();
    input.clear();
    launchQueued = false;
  },
  onResume: () => engine.resume(),
  onRestart: () => reset(),
  onModeChange: (m) => {
    ui.hideGameOver();
    if (levelsDlg.open) levelsDlg.close();
    if (restoring && undoStash) {
      const s = undoStash;
      undoStash = null;
      hideToast();
      fx.clear();
      game = s.game;
      state = s.state;
      stateT = s.stateT;
      startLevel = s.startLevel;
      best = scores.getBest(ui.mode);
      shownScore = game.score;
      if (engine.paused) engine.resume();
      ui.pause();
      return;
    }
    const inRun = (state === 'playing' || state === 'clearing') && (game.levelLaunched || game.score > 0);
    const stash = inRun ? { game, state, stateT, startLevel, mode: m === 'pro' ? 'kid' : 'pro' } : null;
    reset(Math.min(startLevel, getReached(m)));
    if (stash) {
      showToast(`${m === 'pro' ? 'Pro' : 'Kid'} Mode: new game started.`, 'Undo', undoModeSwitch);
      undoStash = stash;
    } else hideToast();
  }
});

kit.expose({
  getState: () => ({
    state,
    score: game.score,
    mode: ui.mode,
    lives: game.lives,
    level: levelNumber(game),
    startLevel: startLevel + 1,
    reached: getReached() + 1,
    balls: game.balls.length,
    effects: { ...game.effects },
    best
  }),
  // Test hook: break every brick so the next step clears the level.
  forceLevelClear: () => {
    if (state !== 'playing') return false;
    for (const b of game.bricks) b.alive = false;
    return true;
  },
  forceGameOver: () => {
    if (state === 'ready') start();
    if (state === 'over') return false;
    game.lives = 0;
    finish();
    return true;
  }
});

// ------------------------------------------------------------------ Game select (cartridges)

const LOCK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7.5" rx="1.5" fill="currentColor"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';

function miniMap(level) {
  const rows = level.rows;
  const cw = 10;
  const ch = 5;
  const h = 8 * ch + 6;
  let rects = '';
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const k = row[c];
      if (k === '.') continue;
      rects += `<rect x="${2 + c * cw + 0.6}" y="${3 + r * ch + 0.6}" width="${cw - 1.2}" height="${ch - 1.2}" fill="${BRICK_COLORS[k]}"/>`;
    }
  });
  return `<svg class="cart-map" viewBox="0 0 ${COLS_W} ${h}" aria-hidden="true" focusable="false">${rects}<rect x="${COLS_W / 2 - 10}" y="${h - 3}" width="20" height="2" fill="${SCR.text}"/></svg>`;
}
const COLS_W = 104;

const levelsDlg = document.createElement('dialog');
levelsDlg.id = 'levels-dialog';
levelsDlg.className = 'arcade-dialog levels';
levelsDlg.setAttribute('aria-labelledby', 'levels-dialog-title');
levelsDlg.innerHTML = '<h2 id="levels-dialog-title">Game select</h2><div class="dialog-body"></div>';
document.body.append(levelsDlg);
const levelsBody = levelsDlg.querySelector('.dialog-body');

function buildLevels() {
  const reached = getReached();
  const modeName = ui.mode === 'pro' ? 'Pro Mode' : 'Kid Mode';
  const intro = document.createElement('p');
  intro.className = 'muted levels-note';
  intro.textContent = `Pick a cartridge to start there. Clear a level to unlock the next one. Progress is saved for ${modeName} on this device.`;
  const parts = [intro];
  if (state === 'playing' || state === 'clearing') {
    const warn = document.createElement('p');
    warn.className = 'levels-note';
    warn.textContent = 'Starting a level ends the game you are playing now.';
    parts.push(warn);
  }
  const list = document.createElement('ul');
  list.className = 'carts';
  LEVELS.forEach((lv, i) => {
    const locked = i > reached;
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cart';
    b.disabled = locked;
    if (i === startLevel) b.setAttribute('aria-current', 'true');
    b.setAttribute('aria-label', locked ? `Level ${i + 1}, ${lv.name}. Locked: clear level ${i} to unlock it.` : `Level ${i + 1}, ${lv.name}${i === startLevel ? ' (selected)' : ''}`);
    b.innerHTML = `<span class="cart-label">${miniMap(lv)}<span class="cart-num">Level ${i + 1}</span><span class="cart-name"></span>${locked ? `<span class="cart-lock">${LOCK_SVG}Clear level ${i} first</span>` : ''}</span>`;
    b.querySelector('.cart-name').textContent = lv.name;
    b.addEventListener('click', () => chooseLevel(i));
    li.append(b);
    list.append(li);
  });
  parts.push(list);
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  actions.append(actionButton('Close', () => closeLevels()));
  parts.push(actions);
  levelsBody.replaceChildren(...parts);
}

function openLevels() {
  if (state === 'dying' || (ui.isBlocking() && !$('#pause-dialog')?.open)) return;
  if ((state === 'playing' || state === 'clearing') && !ui.paused) ui.pause();
  buildLevels();
  try {
    levelsDlg.showModal();
  } catch {
    levelsDlg.setAttribute('open', '');
  }
  levelsDlg.scrollTop = 0;
  (levelsDlg.querySelector('.cart[aria-current="true"]:not(:disabled)') || levelsDlg.querySelector('.cart:not(:disabled)'))?.focus({ preventScroll: true });
}

function closeLevels() {
  if (levelsDlg.open) levelsDlg.close();
  const pz = $('#pause-dialog');
  if (pz?.open) pz.querySelector('.btn-primary')?.focus({ preventScroll: true });
  else setTimeout(() => ui.focusGame(), 0);
}

function chooseLevel(i) {
  audio.sfx.click();
  if (levelsDlg.open) levelsDlg.close();
  if (ui.paused) ui.resume(true);
  reset(i);
  say(`Level ${i + 1}: ${LEVELS[i].name} selected. Press Space or tap to serve.`);
  setTimeout(() => ui.focusGame(), 0);
}

levelsDlg.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeLevels();
});
// P would resume the paused game underneath this dialog; keep it here.
levelsDlg.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP') e.stopPropagation();
});
document.getElementById('btn-levels')?.addEventListener('click', openLevels);
document.getElementById('cart-slot')?.addEventListener('click', openLevels);
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyL' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (ui.isBlocking() && !$('#pause-dialog')?.open) return;
  e.preventDefault();
  openLevels();
});
// "Choose level" in the pause menu too.
(() => {
  const actions = $('#pause-dialog .dialog-actions');
  if (!actions) return;
  const b = actionButton('Choose level', openLevels);
  actions.insertBefore(b, actions.children[2] || null);
})();

// ------------------------------------------------------------------ How to Play: power legend

function brickSvg(ch, power) {
  const c = BRICK_COLORS[ch];
  const lip = BRICK_LIP[ch];
  const icon = {
    fire: `<path d="${FLAME_D}" transform="translate(19.6 2.4) scale(1.05)" fill="${SCR.ink}"/>`,
    multi: `<circle cx="23" cy="17" r="3" fill="${SCR.ink}"/><circle cx="33" cy="17" r="3" fill="${SCR.ink}"/><circle cx="28" cy="10" r="3" fill="${SCR.ink}"/>`,
    wide: `<path d="M18 14h20M22 10l-4 4 4 4M34 10l4 4-4 4" fill="none" stroke="${SCR.ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
  }[power];
  return `<svg viewBox="0 0 56 28" aria-hidden="true" focusable="false"><rect x="1" y="1" width="54" height="26" rx="3" fill="${lip}"/><rect x="1" y="1" width="54" height="22" rx="3" fill="${c}"/>${icon}</svg>`;
}
(() => {
  const goal = $('#help-dialog .help-goal');
  if (!goal) return;
  const list = document.createElement('ul');
  list.className = 'help-powers';
  list.setAttribute('aria-label', 'Colour-shift bricks');
  for (const [key, p] of Object.entries(POWER)) {
    const li = document.createElement('li');
    li.innerHTML = `${brickSvg(p.ch, key)}<div><b></b><span></span></div>`;
    li.querySelector('b').textContent = `${p.long} (${key === 'fire' ? 'red' : key === 'multi' ? 'blue' : 'green'})`;
    li.querySelector('span').textContent = `The ball ${p.what}.`;
    list.append(li);
  }
  goal.after(list);
})();

// ------------------------------------------------------------------ update

function addFloat(x, y, text, color, size = 16, life = 0.7) {
  if (RM) return;
  floats.push({ x, y, text, color, size, life, max: life });
}

function onEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'launch':
        audio.tone({ freq: 440, to: 660, dur: 0.1, type: 'triangle', vol: 0.3 });
        break;
      case 'paddle':
        paddleSquash = 1;
        audio.tone({ freq: 300, dur: 0.07, type: 'square', vol: 0.25 });
        burst(e.x, PADDLE_Y, { count: 6, color: SCR.yellow, speed: 120, life: 0.3, gravity: 300, angle: -Math.PI / 2, spread: Math.PI * 0.8, size: 3, shape: 'square' });
        break;
      case 'wall':
        audio.tone({ freq: 220, dur: 0.04, type: 'triangle', vol: 0.18 });
        break;
      case 'shield':
        audio.tone({ freq: 520, to: 780, dur: 0.12, type: 'sine', vol: 0.3 });
        burst(e.x, SHIELD_Y, { count: 10, color: SCR.yellow, speed: 140, life: 0.4, gravity: 0, angle: -Math.PI / 2, spread: Math.PI, size: 3, shape: 'square' });
        break;
      case 'brick': {
        const color = BRICK_COLORS[e.ch];
        if (e.destroyed) {
          audio.tone({ freq: e.fire ? 180 : 520 + Math.random() * 260, to: e.fire ? 90 : undefined, dur: 0.08, type: e.fire ? 'sawtooth' : 'square', vol: 0.22 });
          burst(e.x, e.y, { count: e.fire ? 18 : 12, colors: e.fire ? [SCR.red, SCR.orange, SCR.yellow] : [color, SCR.cream], speed: 220, life: 0.55, gravity: 500, size: 5, shape: 'square' });
          if (!RM) ghosts.push({ x: e.x, y: e.y, color, t: 0.16 });
          addFloat(e.x, e.y, `+${e.points}`, color, 15, 0.6);
        } else {
          audio.tone({ freq: 1200, to: 900, dur: 0.06, type: 'triangle', vol: 0.25 });
          burst(e.x, e.y, { count: 6, color: SCR.cream, speed: 120, life: 0.3, gravity: 0, size: 2, shape: 'square' });
        }
        scoreFlash = 1;
        break;
      }
      case 'power': {
        const p = POWER[e.power];
        if (e.power === 'fire') {
          audio.sfx.zap();
          audio.noise({ dur: 0.3, vol: 0.25, filter: 1600 });
        } else if (e.power === 'multi') audio.sfx.match(1.2);
        else audio.tone({ freq: 260, to: 780, dur: 0.25, type: 'triangle', vol: 0.4 });
        burst(e.x, e.y, { count: 30, colors: [p.color, SCR.cream], speed: 320, life: 0.8, gravity: 0, size: 5, shape: 'square' });
        addFloat(e.x, e.y - 22, e.power === 'multi' ? 'MULTI-BALL!' : `${p.label}!`, p.color, 22, 1.1);
        shake(4, 0.2);
        say(`${p.long}! The ball ${p.what}.`);
        break;
      }
      case 'effectEnd':
        audio.tone({ freq: 600, to: 300, dur: 0.18, type: 'triangle', vol: 0.25 });
        break;
      case 'multiEnd':
        burst(e.x, e.y, { count: 14, colors: [POWER.multi.color, SCR.cream], speed: 160, life: 0.5, gravity: 0, size: 3, shape: 'square' });
        break;
      case 'lost':
        audio.sfx.hit();
        shake(10, 0.35);
        lostFlash = 1;
        burst(W / 2, H - 4, { count: 30, colors: [SCR.danger, SCR.orange, SCR.cream], speed: 300, life: 0.7, gravity: 300, angle: -Math.PI / 2, spread: Math.PI, size: 4, shape: 'square' });
        if (e.lives > 0) {
          showBanner(e.lives === 1 ? 'LAST BALL!' : `${e.lives} BALLS LEFT`, 'Tap or press Space to serve');
          say(e.lives === 1 ? 'Ball lost. Last ball!' : `Ball lost. ${e.lives} balls left.`);
        }
        break;
      case 'dead':
        state = 'dying';
        stateT = 1.1;
        break;
      case 'clear':
        state = 'clearing';
        stateT = 1.9;
        audio.sfx.levelUp();
        showBanner(`LEVEL ${levelNumber(game)} CLEAR!`, `Bonus +${e.bonus}`, 1.9);
        say(`Level ${levelNumber(game)} cleared! Bonus ${e.bonus}.`);
        burst(W / 2, H / 2, { count: 50, colors: Object.values(BRICK_COLORS), speed: 380, life: 1.2, gravity: 250, size: 6, shape: 'square' });
        break;
    }
  }
}

function update(dt) {
  clock += dt;
  fx.update(dt);
  if (banner.t > 0) banner.t -= dt;
  paddleSquash = Math.max(0, paddleSquash - dt * 6);
  scoreFlash = Math.max(0, scoreFlash - dt * 4);
  lostFlash = Math.max(0, lostFlash - dt * 2.5);
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.life -= dt;
    f.y -= 55 * dt;
    if (f.life <= 0) floats.splice(i, 1);
  }
  for (let i = ghosts.length - 1; i >= 0; i--) {
    ghosts[i].t -= dt;
    if (ghosts[i].t <= 0) ghosts.splice(i, 1);
  }
  // The score readout counts up quickly (jumps straight there with reduced motion).
  if (shownScore !== game.score) {
    if (RM || shownScore > game.score) shownScore = game.score;
    else shownScore = Math.min(game.score, shownScore + Math.max(1, Math.ceil((game.score - shownScore) * dt * 12)));
  }

  if (state === 'ready') {
    stateT += dt;
    // Let the player line the paddle up before starting.
    stepPaddleOnly(dt);
    return;
  }
  if (state === 'playing') {
    const move = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    if (move) pointerX = null;
    const events = stepGame(game, dt, { targetX: pointerX, move, launch: launchQueued });
    launchQueued = false;
    onEvents(events);
    recordTrails();
    if (game.effects.fire > 0 && !RM) {
      for (const b of game.balls) {
        if (!b.held && Math.random() < 0.7) fx.burst(b.x, b.y, { count: 1, colors: [SCR.red, SCR.orange, SCR.yellow], speed: 50, life: 0.35, gravity: -120, size: 4, shape: 'square' });
      }
    }
  } else if (state === 'clearing') {
    stateT -= dt;
    if (stateT <= 0) {
      const oldLoop = game.loop;
      nextLevel(game);
      saveReached(game.level);
      state = 'playing';
      const lv = LEVELS[game.level];
      if (game.loop > oldLoop) showBanner(`LEVEL ${levelNumber(game)}: FASTER!`, `Round ${game.loop + 1} · ${lv.name}`, 2.2);
      else showBanner(`LEVEL ${levelNumber(game)}`, lv.name, 1.8);
      say(`Level ${levelNumber(game)}: ${lv.name}.`);
      audio.sfx.start();
    }
  } else if (state === 'dying') {
    stateT -= dt;
    if (stateT <= 0) finish();
  }
}

function stepPaddleOnly(dt) {
  const p = game.paddle;
  const move = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
  if (move) pointerX = null;
  if (pointerX !== null && !move) p.x = pointerX;
  else p.x += move * MODES[game.mode].paddleSpeed * dt;
  p.x = Math.max(p.w / 2, Math.min(W - p.w / 2, p.x));
  for (const b of game.balls) if (b.held) b.x = p.x;
}

function recordTrails() {
  for (const b of game.balls) {
    let t = trails.get(b);
    if (!t) trails.set(b, (t = []));
    if (b.held) {
      t.length = 0;
      continue;
    }
    t.push({ x: b.x, y: b.y });
    if (t.length > 9) t.shift();
  }
}

// ------------------------------------------------------------------ render

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

function drawScreen(ctx) {
  ctx.fillStyle = SCR.bg;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.48, H * 0.7);
  g.addColorStop(0, SCR.bgCenter);
  g.addColorStop(1, 'rgba(20,16,13,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, TOP, W, H - TOP);
}

function drawGlass(ctx) {
  // Tube vignette, plus a daylight reflection on the glass in the light theme.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, H * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  if (sheen > 0) {
    const s = ctx.createLinearGradient(0, 0, W * 0.7, H * 0.55);
    s.addColorStop(0, `rgba(255,248,230,${sheen * 1.6})`);
    s.addColorStop(0.45, `rgba(255,248,230,${sheen * 0.5})`);
    s.addColorStop(0.46, 'rgba(255,248,230,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawFireVignette(ctx) {
  const left = game.effects.fire;
  if (left <= 0) return;
  const a = Math.min(1, left) * (0.26 + (RM ? 0 : 0.06 * Math.sin(clock * 6)));
  for (const [x0, x1] of [[0, 70], [W, W - 70]]) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, `rgba(232,53,43,${a})`);
    g.addColorStop(1, 'rgba(232,53,43,0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), TOP, 70, H - TOP);
  }
}

function drawPowerIcon(ctx, power, cx, cy, s, color = SCR.ink) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (power === 'fire') {
    const k = (s * 2.2) / 16;
    ctx.save();
    ctx.translate(cx - 8 * k, cy - 8.6 * k);
    ctx.scale(k, k);
    ctx.fill(FLAME);
    ctx.restore();
  } else if (power === 'multi') {
    for (const [dx, dy] of [[-0.6, 0.38], [0.6, 0.38], [0, -0.5]]) {
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy + dy * s, s * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.lineWidth = Math.max(2, s * 0.36);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - s * 1.1, cy);
    ctx.lineTo(cx + s * 1.1, cy);
    ctx.moveTo(cx - s * 0.55, cy - s * 0.55);
    ctx.lineTo(cx - s * 1.1, cy);
    ctx.lineTo(cx - s * 0.55, cy + s * 0.55);
    ctx.moveTo(cx + s * 0.55, cy - s * 0.55);
    ctx.lineTo(cx + s * 1.1, cy);
    ctx.lineTo(cx + s * 0.55, cy + s * 0.55);
    ctx.stroke();
  }
}

function drawBricks(ctx) {
  // CRT glow first, so it sits under every brick (off with reduced motion).
  if (!RM) {
    for (const b of game.bricks) {
      if (!b.alive) continue;
      const pulse = b.power ? 0.24 + 0.12 * Math.sin(clock * 4 + b.col) : 0.07;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = BRICK_COLORS[b.ch];
      rrect(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 6);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  for (const b of game.bricks) {
    if (!b.alive) continue;
    const x = b.x + 2;
    const y = b.y + 2;
    const w = b.w - 4;
    const h = b.h - 4;
    ctx.fillStyle = BRICK_LIP[b.ch];
    rrect(ctx, x, y, w, h, 3);
    ctx.fill();
    ctx.fillStyle = BRICK_COLORS[b.ch];
    rrect(ctx, x, y, w, h - 4, 3);
    ctx.fill();
    if (b.power) drawPowerIcon(ctx, b.power, x + w / 2, y + (h - 4) / 2 + 0.5, 5.2);
    if (b.kind === 'steel') {
      ctx.fillStyle = BRICK_LIP.S;
      for (const rx of [x + 6, x + w - 6]) {
        ctx.beginPath();
        ctx.arc(rx, y + (h - 4) / 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (b.hp === 1) {
        ctx.strokeStyle = SCR.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.35, y);
        ctx.lineTo(x + w * 0.45, y + h * 0.42);
        ctx.lineTo(x + w * 0.38, y + h * 0.68);
        ctx.lineTo(x + w * 0.5, y + h - 4);
        ctx.moveTo(x + w * 0.45, y + h * 0.42);
        ctx.lineTo(x + w * 0.64, y + h * 0.34);
        ctx.stroke();
      }
    }
    if (b.flash > 0) {
      ctx.fillStyle = `rgba(255,246,224,${b.flash * 0.75})`;
      rrect(ctx, x, y, w, h, 3);
      ctx.fill();
    }
  }
  // Broken bricks pop outward for a split second.
  for (const g of ghosts) {
    const k = 1 - g.t / 0.16;
    const s = 1 + k * 0.35;
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.fillStyle = SCR.cream;
    const w = 44 * s;
    const h = 18 * s;
    rrect(ctx, g.x - w / 2, g.y - h / 2, w, h, 3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPaddle(ctx) {
  const p = game.paddle;
  const sq = paddleSquash * 3;
  const w = p.w + sq * 2;
  const h = PADDLE_H - sq;
  const x = p.x - w / 2;
  const y = PADDLE_Y + sq;
  const wide = game.effects.wide > 0;
  const body = wide ? BRICK_COLORS.G : '#f3e7cf';
  const lip = wide ? BRICK_LIP.G : '#b9a684';
  ctx.fillStyle = lip;
  rrect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = body;
  rrect(ctx, x, y, w, h - 4, 4);
  ctx.fill();
  // Brand stripes on both ends of the paddle.
  ctx.save();
  rrect(ctx, x, y, w, h - 4, 4);
  ctx.clip();
  STRIPES.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + 6 + i * 5, y, 3.5, h);
    ctx.fillRect(x + w - 9.5 - i * 5, y, 3.5, h);
  });
  ctx.restore();
  if (wide) {
    drawPowerIcon(ctx, 'wide', p.x - w / 4, y + (h - 4) / 2, 4.2);
    drawPowerIcon(ctx, 'wide', p.x + w / 4, y + (h - 4) / 2, 4.2);
  }
}

function ballColors() {
  const el = game.element;
  if (el === 'fire') return { fill: '#fff1c4', ring: POWER.fire.color, trail: 'rgba(238,125,33,' };
  if (el === 'multi') return { fill: '#e6f1ff', ring: POWER.multi.color, trail: 'rgba(59,147,234,' };
  if (el === 'wide') return { fill: '#ebffe6', ring: POWER.wide.color, trail: 'rgba(85,189,75,' };
  return { fill: SCR.cream, ring: SCR.yellow, trail: 'rgba(245,184,42,' };
}

function drawBalls(ctx) {
  const col = ballColors();
  for (const b of game.balls) {
    const t = trails.get(b);
    if (t && t.length > 1) {
      for (let i = 0; i < t.length; i++) {
        const k = (i + 1) / t.length;
        ctx.fillStyle = `${col.trail}${0.32 * k})`;
        ctx.beginPath();
        ctx.arc(t[i].x, t[i].y, b.r * (0.35 + 0.6 * k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (!RM) {
      const gl = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.8);
      gl.addColorStop(0, `${col.trail}0.5)`);
      gl.addColorStop(1, `${col.trail}0)`);
      ctx.fillStyle = gl;
      ctx.fillRect(b.x - b.r * 2.8, b.y - b.r * 2.8, b.r * 5.6, b.r * 5.6);
    }
    ctx.fillStyle = col.fill;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col.ring;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

function drawShield(ctx) {
  if (game.grace <= 0 || state !== 'playing') return;
  const a = game.grace < 2 && !RM ? 0.45 + 0.4 * Math.abs(Math.sin(clock * 5)) : 0.9;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = SCR.yellow;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.lineDashOffset = RM ? 0 : -clock * 30;
  ctx.beginPath();
  ctx.moveTo(4, SHIELD_Y);
  ctx.lineTo(W - 4, SHIELD_Y);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = SCR.yellow;
  ctx.font = `500 11px ${UI_FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`SAFETY NET ${Math.ceil(game.grace)}`, W - 8, SHIELD_Y - 5);
}

/** Score in a segmented-display style: unlit "8" ghosts behind lit digits, one fixed cell per digit. */
function drawSegments(ctx, value, x, y, size, digits, color) {
  ctx.font = `400 ${size}px ${DISPLAY}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  const adv = ctx.measureText('8').width + size * 0.14;
  const raw = String(Math.max(0, Math.floor(value)));
  const s = raw.padStart(digits, '0');
  const firstLit = s.length - raw.length;
  for (let i = 0; i < s.length; i++) {
    const cx = x + i * adv + adv / 2;
    ctx.fillStyle = SCR.ghost;
    ctx.fillText('8', cx, y);
    if (i >= firstLit) {
      ctx.fillStyle = color;
      ctx.fillText(s[i], cx, y);
    }
  }
  return adv * s.length;
}

function drawHud(ctx) {
  ctx.fillStyle = SCR.hud;
  ctx.fillRect(0, 0, W, TOP - 8);
  STRIPES.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, TOP - 8 + i * 3, W, 2);
  });
  // score
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = SCR.muted;
  ctx.font = `500 10px ${UI_FONT}`;
  ctx.fillText(`SCORE · ${ui.mode === 'pro' ? 'PRO' : 'KID'}`, 14, 15);
  const lit = scoreFlash > 0 && !RM ? SCR.cream : SCR.yellow;
  drawSegments(ctx, shownScore, 14, 40, 22, 6, lit);
  // level
  ctx.textAlign = 'center';
  ctx.fillStyle = SCR.text;
  ctx.font = `400 15px ${DISPLAY}`;
  ctx.fillText(`LEVEL ${levelNumber(game)}`, W / 2, 22);
  ctx.font = `500 11px ${UI_FONT}`;
  ctx.fillStyle = SCR.muted;
  ctx.fillText(LEVELS[game.level].name.toUpperCase() + (game.loop ? ` · ROUND ${game.loop + 1}` : ''), W / 2, 39);
  // balls left
  const n = game.cfg.lives;
  for (let i = 0; i < n; i++) {
    const x = W - 18 - i * 17;
    ctx.beginPath();
    ctx.arc(x, 16, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = i < game.lives ? SCR.cream : SCR.ghost;
    ctx.fill();
    if (i < game.lives) {
      ctx.strokeStyle = SCR.yellow;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = SCR.muted;
  ctx.font = `500 11px ${UI_FONT}`;
  ctx.fillText(`BEST ${best ?? 0}`, W - 12, 40);
}

function drawEffects(ctx) {
  const active = ['fire', 'multi', 'wide'].filter((k) => game.effects[k] > 0);
  if (!active.length) return;
  const cw = 148;
  const ch = 30;
  const gap = 10;
  const total = active.length * cw + (active.length - 1) * gap;
  let x = (W - total) / 2;
  const y = TOP + 6;
  for (const k of active) {
    const p = POWER[k];
    const left = game.effects[k];
    const frac = Math.max(0, Math.min(1, left / game.cfg[k]));
    const warn = left < 2 && !RM && Math.sin(clock * 12) > 0;
    ctx.fillStyle = SCR.hud;
    rrect(ctx, x, y, cw, ch, 4);
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = p.color;
    rrect(ctx, x + 3, y + 3, ch - 6, ch - 6, 3);
    ctx.fill();
    drawPowerIcon(ctx, k, x + ch / 2, y + ch / 2, 6);
    ctx.fillStyle = SCR.text;
    ctx.font = `400 11px ${DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x + ch + 4, y + 11);
    ctx.textAlign = 'right';
    ctx.font = `700 11px ${UI_FONT}`;
    ctx.fillStyle = warn ? SCR.yellow : SCR.text;
    ctx.fillText(`${left.toFixed(1)}s`, x + cw - 10, y + 11);
    const bx = x + ch + 4;
    const bw = cw - ch - 14;
    ctx.fillStyle = SCR.ghost;
    ctx.fillRect(bx, y + 19, bw, 5);
    ctx.fillStyle = p.color;
    ctx.fillRect(bx, y + 19, Math.max(3, bw * frac), 5);
    x += cw + gap;
  }
}

function drawFloats(ctx) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of floats) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / f.max));
    ctx.font = `400 ${f.size}px ${DISPLAY}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = SCR.bg;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

/** 1970s stacked-stripe type: red, orange and yellow copies stepped behind cream lettering. */
function stripeText(ctx, text, y, size, alpha = 1, maxW = W - 40) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${size}px ${DISPLAY}`;
  const w = ctx.measureText(text).width;
  const k = w > maxW ? maxW / w : 1;
  ctx.translate(W / 2, y);
  ctx.scale(k, k);
  const step = Math.max(1.5, size * 0.055);
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = SCR.bg;
  ctx.strokeText(text, step * 3, step * 3);
  for (let i = 3; i >= 1; i--) {
    ctx.fillStyle = STRIPES[3 - i];
    ctx.fillText(text, step * i, step * i);
  }
  ctx.lineWidth = size * 0.1;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = SCR.text;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function plainText(ctx, text, y, font, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = SCR.bg;
  ctx.strokeText(text, W / 2, y);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, y);
  ctx.globalAlpha = 1;
}

/** Three brand stripes wiping across the screen; static with reduced motion. */
function stripeBand(ctx, y, progress = 1, h = 4) {
  const p = RM ? 1 : Math.max(0, Math.min(1, progress));
  STRIPES.forEach((c, i) => {
    const lag = RM ? 0 : i * 0.12;
    const q = Math.max(0, Math.min(1, (p - lag) / (1 - lag * 0.5)));
    ctx.fillStyle = c;
    ctx.fillRect(0, y + i * (h + 2), W * q, h);
  });
}

function drawTitle(ctx) {
  const y0 = 316;
  ctx.fillStyle = 'rgba(20,16,13,0.72)';
  ctx.fillRect(0, y0 - 40, W, 262);
  stripeBand(ctx, y0 - 40, 1, 3);
  stripeBand(ctx, y0 + 211, 1, 3);
  stripeText(ctx, config.brand.toUpperCase(), y0, 46);
  const lv = LEVELS[game.level];
  plainText(ctx, `LEVEL ${levelNumber(game)} · ${lv.name.toUpperCase()}`, y0 + 42, `500 13px ${UI_FONT}`, SCR.muted);
  // power legend: teach the three colours where the game is
  const keys = ['fire', 'multi', 'wide'];
  const colW = 150;
  keys.forEach((k, i) => {
    const p = POWER[k];
    const cx = W / 2 + (i - 1) * colW;
    const bx = cx - 22;
    const by = y0 + 66;
    ctx.fillStyle = BRICK_LIP[p.ch];
    rrect(ctx, bx, by, 44, 18, 3);
    ctx.fill();
    ctx.fillStyle = p.color;
    rrect(ctx, bx, by, 44, 14, 3);
    ctx.fill();
    drawPowerIcon(ctx, k, cx, by + 7.5, 4.6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 12px ${DISPLAY}`;
    ctx.fillStyle = SCR.text;
    ctx.fillText(p.label, cx, by + 34);
    ctx.font = `400 11px ${UI_FONT}`;
    ctx.fillStyle = SCR.muted;
    ctx.fillText(k === 'fire' ? 'smash through' : k === 'multi' ? 'three balls' : 'wide paddle', cx, by + 50);
  });
  const blink = RM ? 1 : 0.82 + 0.18 * Math.sin(stateT * 4);
  const touch = matchMedia('(pointer: coarse)').matches;
  plainText(ctx, touch ? 'TAP TO SERVE' : 'PRESS SPACE OR CLICK TO SERVE', y0 + 150, `400 16px ${DISPLAY}`, SCR.yellow, blink);
  plainText(ctx, ui.mode === 'pro' ? 'Pro Mode · 3 balls · faster every hit' : 'Kid Mode · 5 balls · safety net', y0 + 180, `400 12px ${UI_FONT}`, SCR.muted);
}

function render(ctx) {
  const o = fx.shakeOffset();
  ctx.save();
  ctx.translate(o.x, o.y);
  drawScreen(ctx);
  drawFireVignette(ctx);
  drawBricks(ctx);
  drawShield(ctx);
  drawPaddle(ctx);
  drawBalls(ctx);
  fx.draw(ctx);
  drawFloats(ctx);
  ctx.restore();
  drawHud(ctx);
  drawEffects(ctx);

  if (lostFlash > 0) {
    const g = ctx.createLinearGradient(0, H, 0, H - 120);
    g.addColorStop(0, `rgba(255,106,77,${0.45 * lostFlash})`);
    g.addColorStop(1, 'rgba(255,106,77,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - 120, W, 120);
  }

  const midY = PADDLE_Y - 150;
  if (state === 'ready') {
    drawTitle(ctx);
  } else if (state === 'dying' || state === 'over') {
    const k = state === 'over' ? 1 : 1 - stateT / 1.1;
    ctx.fillStyle = `rgba(20,16,13,${0.65 * Math.min(1, k * 1.5)})`;
    ctx.fillRect(0, TOP, W, H - TOP);
    stripeBand(ctx, 230, k * 1.4, 4);
    stripeText(ctx, 'GAME OVER', 290, 46, Math.min(1, k * 2));
    stripeBand(ctx, 330, k * 1.4 - 0.15, 4);
  } else if (banner.t > 0) {
    const a = Math.min(1, banner.t * 2.5);
    const intro = 1 - (banner.t - (banner.max - 0.6)) / 0.6; // 0 -> 1 over the first 0.6 s
    if (state === 'clearing') {
      ctx.fillStyle = `rgba(20,16,13,${0.5 * a})`;
      ctx.fillRect(0, midY - 64, W, 128);
      stripeBand(ctx, midY - 64, intro, 4);
      stripeBand(ctx, midY + 46, intro - 0.1, 4);
    }
    stripeText(ctx, banner.text, midY - 6, 34, a);
    if (banner.sub) plainText(ctx, banner.sub, midY + 30, `500 16px ${UI_FONT}`, SCR.text, a);
  } else if (state === 'playing' && game.balls.length === 1 && game.balls[0].held) {
    plainText(ctx, 'Tap or press Space to serve', midY + 30, `500 16px ${UI_FONT}`, SCR.text, RM ? 1 : 0.8 + 0.2 * Math.sin(clock * 4));
  }
  drawGlass(ctx);
  updateKnob();
}

measurePad();
updateSlot();
engine.start();
