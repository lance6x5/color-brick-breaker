// Brickshift: rendering, sound/visual effects and wiring to the Family Arcade kit.
// Pure rules (levels, swept collision, physics, powers, scoring) live in ./logic.js.
import config from './arcade.config.js';
import { bootArcade } from './shared/arcade.js';
import {
  W, H, TOP, PADDLE_Y, PADDLE_H, SHIELD_Y, LEVELS, MODES,
  createGame, stepGame, nextLevel, levelNumber
} from './logic.js';

const kit = bootArcade(config);
const { audio, fx, ui, scores } = kit;
const C = config.theme;
const canvas = document.getElementById('game');
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const BRICK_COLORS = { y: '#ffd23f', o: '#ff8a1f', v: '#8d6bff', p: '#ff5fb5', S: '#c7d2e4', R: '#ff3b3b', B: '#2f8bff', G: '#2fd66b' };
const POWER = {
  fire: { color: '#ff3b3b', glow: 'rgba(255,59,59,', label: 'FIRE', ch: 'R' },
  multi: { color: '#2f8bff', glow: 'rgba(47,139,255,', label: 'MULTI', ch: 'B' },
  wide: { color: '#2fd66b', glow: 'rgba(47,214,107,', label: 'WIDE', ch: 'G' }
};

let state = 'ready'; // ready | playing | clearing | dying | over
let game = createGame(ui.mode, seed());
let best = scores.getBest(ui.mode);
let banner = { text: '', sub: '', t: 0 };
let stateT = 0;
let bgT = 0;
let paddleSquash = 0;
let pointerX = null; // logical x of the mouse/finger; null = keyboard control
let launchQueued = false;
const trails = new WeakMap();

function seed() {
  return (Math.random() * 2 ** 32) >>> 0;
}

const engine = kit.createEngine({ canvas, container: document.getElementById('stage'), height: H, minAspect: W / H, maxAspect: W / H, update, render });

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

function reset() {
  game = createGame(ui.mode, seed());
  state = 'ready';
  stateT = 0;
  banner.t = 0;
  launchQueued = false;
  best = scores.getBest(ui.mode);
  fx.clear();
  input.clear();
  if (engine.paused) engine.resume();
}

function start() {
  if (state !== 'ready') reset();
  state = 'playing';
  launchQueued = true;
  audio.sfx.start();
  showBanner(`Level 1`, LEVELS[0].name);
}

function showBanner(text, sub = '', t = 1.6) {
  banner = { text, sub, t };
}

function finish() {
  state = 'over';
  const result = scores.submit(game.score, ui.mode);
  best = result.best;
  if (result.isNew) {
    audio.sfx.highScore();
    fx.burst(W / 2, H / 2, { count: 60, colors: [C.accent, C.accent2, C.accent3, '#2fd66b', '#2f8bff'], speed: 420, life: 1.4, gravity: 200 });
  } else audio.sfx.gameOver();
  ui.showGameOver({
    score: game.score,
    best: result.best,
    isNew: result.isNew,
    details: [
      ['Level', levelNumber(game)],
      ['Bricks broken', game.bricksBroken]
    ],
    onPlayAgain: () => {
      reset();
      start();
    }
  });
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
  onModeChange: () => {
    ui.hideGameOver();
    reset();
  }
});

kit.expose({
  getState: () => ({
    state,
    score: game.score,
    mode: ui.mode,
    lives: game.lives,
    level: levelNumber(game),
    balls: game.balls.length,
    effects: { ...game.effects },
    best
  }),
  forceGameOver: () => {
    if (state === 'ready') start();
    if (state === 'over') return false;
    game.lives = 0;
    finish();
    return true;
  }
});

// ------------------------------------------------------------------ update

function onEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'launch':
        audio.tone({ freq: 440, to: 660, dur: 0.1, type: 'triangle', vol: 0.3 });
        break;
      case 'paddle':
        paddleSquash = 1;
        audio.tone({ freq: 300, dur: 0.07, type: 'square', vol: 0.25 });
        fx.burst(e.x, PADDLE_Y, { count: 6, color: C.accent, speed: 120, life: 0.3, gravity: 300, angle: -Math.PI / 2, spread: Math.PI * 0.8, size: 3 });
        break;
      case 'wall':
        audio.tone({ freq: 220, dur: 0.04, type: 'triangle', vol: 0.18 });
        break;
      case 'shield':
        audio.tone({ freq: 520, to: 780, dur: 0.12, type: 'sine', vol: 0.3 });
        fx.burst(e.x, SHIELD_Y, { count: 10, color: C.accent3, speed: 140, life: 0.4, gravity: 0, angle: -Math.PI / 2, spread: Math.PI, size: 3 });
        break;
      case 'brick': {
        const color = BRICK_COLORS[e.ch];
        if (e.destroyed) {
          audio.tone({ freq: e.fire ? 180 : 520 + Math.random() * 260, to: e.fire ? 90 : undefined, dur: 0.08, type: e.fire ? 'sawtooth' : 'square', vol: 0.22 });
          fx.burst(e.x, e.y, { count: e.fire ? 18 : 12, colors: e.fire ? ['#ff3b3b', '#ffb02e', '#fff1a8'] : [color, '#ffffff'], speed: 220, life: 0.55, gravity: 500, size: 4, shape: 'square' });
          if (!e.fire) fx.floatText(e.x, e.y, `+${e.points}`, { color, size: 15, life: 0.6 });
        } else {
          audio.tone({ freq: 1200, to: 900, dur: 0.06, type: 'triangle', vol: 0.25 });
          fx.burst(e.x, e.y, { count: 6, color: '#ffffff', speed: 120, life: 0.3, gravity: 0, size: 2 });
        }
        break;
      }
      case 'power': {
        const p = POWER[e.power];
        if (e.power === 'fire') {
          audio.sfx.zap();
          audio.noise({ dur: 0.3, vol: 0.25, filter: 1600 });
        } else if (e.power === 'multi') audio.sfx.match(1.2);
        else audio.tone({ freq: 260, to: 780, dur: 0.25, type: 'triangle', vol: 0.4 });
        fx.burst(e.x, e.y, { count: 30, colors: [p.color, '#ffffff'], speed: 320, life: 0.8, gravity: 0, size: 5 });
        fx.floatText(e.x, e.y - 20, e.power === 'multi' ? 'MULTI-BALL!' : `${p.label}!`, { color: p.color, size: 24, life: 1.1 });
        fx.shake(4, 0.2);
        break;
      }
      case 'effectEnd':
        audio.tone({ freq: 600, to: 300, dur: 0.18, type: 'triangle', vol: 0.25 });
        break;
      case 'multiEnd':
        fx.burst(e.x, e.y, { count: 14, colors: [POWER.multi.color, '#ffffff'], speed: 160, life: 0.5, gravity: 0, size: 3 });
        break;
      case 'lost':
        audio.sfx.hit();
        fx.shake(10, 0.35);
        fx.burst(W / 2, H - 4, { count: 30, colors: [C.danger, C.accent, '#ffffff'], speed: 300, life: 0.7, gravity: 300, angle: -Math.PI / 2, spread: Math.PI, size: 4, shape: 'square' });
        if (e.lives > 0) showBanner(e.lives === 1 ? 'Last ball!' : `${e.lives} balls left`, 'Tap or press Space');
        break;
      case 'dead':
        state = 'dying';
        stateT = 0.9;
        break;
      case 'clear':
        state = 'clearing';
        stateT = 1.8;
        audio.sfx.levelUp();
        showBanner(`Level ${levelNumber(game)} cleared!`, `Bonus +${e.bonus}`, 1.8);
        fx.burst(W / 2, H / 2, { count: 50, colors: Object.values(BRICK_COLORS), speed: 380, life: 1.2, gravity: 250, size: 5, shape: 'square' });
        break;
    }
  }
}

function update(dt) {
  bgT += dt;
  fx.update(dt);
  if (banner.t > 0) banner.t -= dt;
  paddleSquash = Math.max(0, paddleSquash - dt * 6);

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
    recordTrails(dt);
    if (game.effects.fire > 0) {
      for (const b of game.balls) {
        if (!b.held && Math.random() < 0.7) fx.burst(b.x, b.y, { count: 1, colors: ['#ff3b3b', '#ffb02e', '#fff1a8'], speed: 50, life: 0.35, gravity: -120, size: 4 });
      }
    }
  } else if (state === 'clearing') {
    stateT -= dt;
    if (stateT <= 0) {
      const oldLoop = game.loop;
      nextLevel(game);
      state = 'playing';
      const lv = LEVELS[game.level];
      if (game.loop > oldLoop) showBanner(`Level ${levelNumber(game)}: faster!`, `Round ${game.loop + 1} · ${lv.name}`, 2.2);
      else showBanner(`Level ${levelNumber(game)}`, lv.name, 1.8);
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
    if (t.length > 10) t.shift();
  }
}

// ------------------------------------------------------------------ render

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.bg2);
  g.addColorStop(1, C.bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // soft diagonal grid
  ctx.strokeStyle = 'rgba(184,200,234,0.06)';
  ctx.lineWidth = 1;
  const off = (bgT * 8) % 40;
  ctx.beginPath();
  for (let x = -H; x < W + H; x += 40) {
    ctx.moveTo(x + off, TOP);
    ctx.lineTo(x + off + (H - TOP), H);
  }
  ctx.stroke();
  // HUD strip and top wall
  ctx.fillStyle = 'rgba(5,10,28,0.55)';
  ctx.fillRect(0, 0, W, TOP);
  const wall = ctx.createLinearGradient(0, 0, W, 0);
  wall.addColorStop(0, '#2fd66b');
  wall.addColorStop(0.5, '#2f8bff');
  wall.addColorStop(1, '#ff3b3b');
  ctx.fillStyle = wall;
  ctx.fillRect(0, TOP - 3, W, 3);
}

function drawFireVignette(ctx) {
  const left = game.effects.fire;
  if (left <= 0) return;
  const a = Math.min(1, left) * (0.28 + (fx.reducedMotion ? 0 : 0.06 * Math.sin(bgT * 6)));
  const edge = 70;
  const grads = [
    [0, TOP, edge, 0, 0, TOP, edge, H - TOP],
    [W, TOP, W - edge, 0, W - edge, TOP, edge, H - TOP]
  ];
  for (const [x0, , x1, , rx, ry, rw, rh] of grads) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, `rgba(255,70,40,${a})`);
    g.addColorStop(1, 'rgba(255,70,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
}

function drawPowerIcon(ctx, power, cx, cy, s, color = '#ffffff') {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (power === 'fire') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.quadraticCurveTo(cx + s * 0.9, cy - s * 0.1, cx + s * 0.55, cy + s * 0.6);
    ctx.quadraticCurveTo(cx, cy + s * 1.05, cx - s * 0.55, cy + s * 0.6);
    ctx.quadraticCurveTo(cx - s * 0.9, cy - s * 0.1, cx, cy - s);
    ctx.fill();
  } else if (power === 'multi') {
    for (const [dx, dy] of [[-0.55, 0.35], [0.55, 0.35], [0, -0.45]]) {
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy + dy * s, s * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.lineWidth = Math.max(2, s * 0.32);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - s, cy);
    ctx.lineTo(cx + s, cy);
    ctx.moveTo(cx - s * 0.5, cy - s * 0.5);
    ctx.lineTo(cx - s, cy);
    ctx.lineTo(cx - s * 0.5, cy + s * 0.5);
    ctx.moveTo(cx + s * 0.5, cy - s * 0.5);
    ctx.lineTo(cx + s, cy);
    ctx.lineTo(cx + s * 0.5, cy + s * 0.5);
    ctx.stroke();
  }
}

function drawBricks(ctx) {
  for (const b of game.bricks) {
    if (!b.alive) continue;
    const x = b.x + 2;
    const y = b.y + 2;
    const w = b.w - 4;
    const h = b.h - 4;
    const color = BRICK_COLORS[b.ch];
    if (b.power) {
      const pulse = 0.35 + 0.15 * Math.sin(bgT * 4 + b.col);
      ctx.fillStyle = `${POWER[b.power].glow}${pulse})`;
      roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 7);
      ctx.fill();
    }
    ctx.fillStyle = color;
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    roundRect(ctx, x + 4, y + 2.5, w - 8, 4, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + 2, y + h - 4, w - 4, 3);
    if (b.power) drawPowerIcon(ctx, b.power, x + w / 2, y + h / 2 + 1, 5.5);
    if (b.kind === 'steel') {
      ctx.strokeStyle = 'rgba(40,52,80,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + h / 2 + 1);
      ctx.lineTo(x + w - 6, y + h / 2 + 1);
      ctx.stroke();
      if (b.hp === 1) {
        ctx.strokeStyle = 'rgba(20,28,50,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.35, y);
        ctx.lineTo(x + w * 0.45, y + h * 0.45);
        ctx.lineTo(x + w * 0.38, y + h * 0.7);
        ctx.lineTo(x + w * 0.5, y + h);
        ctx.moveTo(x + w * 0.45, y + h * 0.45);
        ctx.lineTo(x + w * 0.62, y + h * 0.38);
        ctx.stroke();
      }
    }
    if (b.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.7})`;
      roundRect(ctx, x, y, w, h, 5);
      ctx.fill();
    }
  }
}

function drawPaddle(ctx) {
  const p = game.paddle;
  const sq = paddleSquash * 3;
  const w = p.w + sq * 2;
  const h = PADDLE_H - sq;
  const x = p.x - w / 2;
  const y = PADDLE_Y + sq;
  const wide = game.effects.wide > 0;
  if (wide) {
    ctx.fillStyle = 'rgba(47,214,107,0.28)';
    roundRect(ctx, x - 6, y - 6, w + 12, h + 12, (h + 12) / 2);
    ctx.fill();
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, wide ? '#7dffb0' : '#ffb15c');
  g.addColorStop(1, wide ? '#1fa653' : '#e2700a');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  roundRect(ctx, x + 8, y + 2, w - 16, 3, 1.5);
  ctx.fill();
  if (wide) {
    drawPowerIcon(ctx, 'wide', x + 16, y + h / 2, 5, '#0a1330');
    drawPowerIcon(ctx, 'wide', x + w - 16, y + h / 2, 5, '#0a1330');
  }
}

function ballColors() {
  const el = game.element;
  if (el === 'fire') return { fill: '#fff1a8', ring: '#ff3b3b', trail: 'rgba(255,90,40,' };
  if (el === 'multi') return { fill: '#dcecff', ring: '#2f8bff', trail: 'rgba(47,139,255,' };
  if (el === 'wide') return { fill: '#e2ffec', ring: '#2fd66b', trail: 'rgba(47,214,107,' };
  return { fill: '#ffffff', ring: C.accent3, trail: 'rgba(255,210,63,' };
}

function drawBalls(ctx) {
  const col = ballColors();
  for (const b of game.balls) {
    const t = trails.get(b);
    if (t && t.length > 1) {
      for (let i = 0; i < t.length; i++) {
        const k = (i + 1) / t.length;
        ctx.fillStyle = `${col.trail}${0.35 * k})`;
        ctx.beginPath();
        ctx.arc(t[i].x, t[i].y, b.r * (0.4 + 0.6 * k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (game.element) {
      const gl = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.6);
      gl.addColorStop(0, `${col.trail}0.55)`);
      gl.addColorStop(1, `${col.trail}0)`);
      ctx.fillStyle = gl;
      ctx.fillRect(b.x - b.r * 2.6, b.y - b.r * 2.6, b.r * 5.2, b.r * 5.2);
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
  const a = game.grace < 2 ? 0.4 + 0.4 * Math.abs(Math.sin(bgT * 5)) : 0.85;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = C.accent3;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -bgT * 30;
  ctx.beginPath();
  ctx.moveTo(4, SHIELD_Y);
  ctx.lineTo(W - 4, SHIELD_Y);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = C.accent3;
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`Safety net ${Math.ceil(game.grace)}s`, W - 8, SHIELD_Y - 4);
}

function drawHud(ctx) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = C.text;
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText(String(game.score), 14, 21);
  ctx.font = `700 12px ${FONT}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(`${ui.mode === 'pro' ? 'PRO' : 'KID'} · BEST ${best ?? 0}`, 14, 42);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.text;
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText(`LEVEL ${levelNumber(game)}`, W / 2, 20);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(LEVELS[game.level].name + (game.loop ? ` · round ${game.loop + 1}` : ''), W / 2, 40);
  // lives as little balls
  const n = game.cfg.lives;
  for (let i = 0; i < n; i++) {
    const x = W - 16 - i * 18;
    ctx.beginPath();
    ctx.arc(x, 21, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < game.lives ? '#ffffff' : 'rgba(255,255,255,0.15)';
    ctx.fill();
    if (i < game.lives) {
      ctx.strokeStyle = C.accent3;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = C.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('BALLS', W - 12, 42);
}

function drawEffects(ctx) {
  const active = ['fire', 'multi', 'wide'].filter((k) => game.effects[k] > 0);
  if (!active.length) return;
  const cw = 150;
  const ch = 30;
  const gap = 10;
  const total = active.length * cw + (active.length - 1) * gap;
  let x = (W - total) / 2;
  const y = TOP + 7;
  for (const k of active) {
    const p = POWER[k];
    const left = game.effects[k];
    const frac = Math.max(0, Math.min(1, left / game.cfg[k]));
    const warn = left < 2 && !fx.reducedMotion && Math.sin(bgT * 12) > 0;
    ctx.fillStyle = 'rgba(5,10,28,0.82)';
    roundRect(ctx, x, y, cw, ch, ch / 2);
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x + ch / 2, y + ch / 2, ch / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    drawPowerIcon(ctx, k, x + ch / 2, y + ch / 2, 6);
    ctx.fillStyle = C.text;
    ctx.font = `800 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x + ch + 2, y + 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = warn ? C.accent3 : C.text;
    ctx.fillText(`${left.toFixed(1)}s`, x + cw - 12, y + 11);
    // timer bar
    const bx = x + ch + 2;
    const bw = cw - ch - 14;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, bx, y + 19, bw, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = p.color;
    roundRect(ctx, bx, y + 19, Math.max(5, bw * frac), 5, 2.5);
    ctx.fill();
    x += cw + gap;
  }
}

function centerText(ctx, text, y, size, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(10,19,48,0.9)';
  ctx.strokeText(text, W / 2, y);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, y);
  ctx.globalAlpha = 1;
}

function render(ctx) {
  const o = fx.shakeOffset();
  ctx.save();
  ctx.translate(o.x, o.y);
  drawBackground(ctx);
  drawFireVignette(ctx);
  drawBricks(ctx);
  drawShield(ctx);
  drawPaddle(ctx);
  drawBalls(ctx);
  fx.draw(ctx);
  ctx.restore();
  drawHud(ctx);
  drawEffects(ctx);

  const midY = PADDLE_Y - 140;
  if (state === 'ready') {
    centerText(ctx, config.brand, midY - 40, 54, C.accent);
    centerText(ctx, 'Tap, click or press Space', midY + 14, 24, C.text, 0.75 + 0.25 * Math.sin(stateT * 4));
    centerText(ctx, ui.mode === 'pro' ? 'Pro Mode · 3 balls' : 'Kid Mode · 5 balls + safety net', midY + 50, 17, C.muted);
  } else if (banner.t > 0) {
    const a = Math.min(1, banner.t * 2);
    centerText(ctx, banner.text, midY, 34, C.accent3, a);
    if (banner.sub) centerText(ctx, banner.sub, midY + 36, 18, C.text, a);
  } else if (state === 'playing' && game.balls.length === 1 && game.balls[0].held) {
    centerText(ctx, 'Tap or press Space to launch', midY + 30, 18, C.text, 0.6 + 0.3 * Math.sin(bgT * 4));
  }
}

engine.start();
