// Brickshift: pure game rules (no DOM). Levels, swept circle-vs-rectangle collision,
// ball/paddle physics, colour-shift power bricks and scoring. Unit-tested in tests/logic.test.mjs.

// ------------------------------------------------------------------ board geometry (logical px)
export const W = 520;
export const H = 640;
export const TOP = 56; // play field starts below the HUD strip
export const COLS = 10;
export const BRICK_W = 48;
export const BRICK_H = 22;
export const GRID_X = (W - COLS * BRICK_W) / 2;
export const GRID_Y = TOP + 44;
export const PADDLE_Y = H - 56; // top edge of the paddle
export const PADDLE_H = 14;
export const BALL_R = 8;
export const SHIELD_Y = H - 12; // Kid Mode safety line (first seconds of each level)
export const MAX_BALLS = 9;
export const MIN_VY_RATIO = 0.3; // never let the ball travel almost horizontally
export const MAX_BOUNCE = (60 * Math.PI) / 180; // paddle edge sends the ball 60 degrees off vertical

export const MODES = {
  kid: { speed: 290, paddleW: 112, paddleSpeed: 620, lives: 5, grace: 10, fire: 8, multi: 12, wide: 12, wideMul: 1.6, ramp: 0, rampMax: 1, autoLaunch: 4 },
  pro: { speed: 380, paddleW: 84, paddleSpeed: 760, lives: 3, grace: 0, fire: 5, multi: 9, wide: 8, wideMul: 1.5, ramp: 0.012, rampMax: 1.3, autoLaunch: 3 }
};
export const LOOP_SPEEDUP = 0.15; // each time the levels repeat, the ball is 15% faster
export const LOOP_SPEED_CAP = 2.2;

// Brick legend: . empty | y o v p normal colours | S steel (2 hits) | R Fire | B Multi-ball | G Wide
export const POWERS = { R: 'fire', B: 'multi', G: 'wide' };
export const BRICK_POINTS = { normal: 10, steelHit: 5, steel: 20, power: 25 };

export const LEVELS = [
  {
    name: 'Hello, Bricks',
    rows: ['pppppppppp', 'vvvvRvvvvv', 'oooooooBoo', 'yyGyyyyyyy', 'yyyyyyyyyy']
  },
  {
    name: 'Rainbow Arch',
    rows: ['....RR....', '...vvvv...', '..oooooo..', '.ppBppGpp.', 'yyyyyyyyyy', 'SS..SS..SS']
  },
  {
    name: 'Checkerboard',
    rows: ['yvyvyvyvyv', 'vRvyvyvBvy', 'yvyvyvyvyv', '..........', 'oGoSoSoSoG', 'popopopopo']
  },
  {
    name: 'Sunny Smile',
    rows: ['..yyyyyy..', '.yyyyyyyy.', 'yyByyyyRyy', 'yyyyyyyyyy', 'yGyyyyyyGy', 'yyppppppyy', '.yyyyyyyy.', '..yyyyyy..']
  },
  {
    name: 'Fortress',
    rows: ['SSSSSSSSSS', 'SppppppppS', 'SpRvvvvBpS', 'SpvvGGvvpS', 'SppppppppS', 'SSS....SSS']
  },
  {
    name: 'Diamond',
    rows: ['....GG....', '...oyyo...', '..oyRByo..', '.oyyyyyyo.', '..oySSyo..', '...oyyo...', '....pp....']
  }
];

// ------------------------------------------------------------------ helpers

export function createRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Turn a level's row strings into brick objects. */
export function parseLevel(level) {
  const bricks = [];
  level.rows.forEach((row, r) => {
    for (let c = 0; c < COLS; c++) {
      const ch = row[c] || '.';
      if (ch === '.') continue;
      const kind = POWERS[ch] ? 'power' : ch === 'S' ? 'steel' : 'normal';
      bricks.push({
        x: GRID_X + c * BRICK_W,
        y: GRID_Y + r * BRICK_H,
        w: BRICK_W,
        h: BRICK_H,
        ch,
        kind,
        power: POWERS[ch] || null,
        hp: kind === 'steel' ? 2 : 1,
        alive: true,
        flash: 0,
        row: r,
        col: c
      });
    }
  });
  return bricks;
}

/** Ball speed for a mode and how many times the level set has been completed. */
export function speedFor(cfg, loop) {
  return cfg.speed * Math.min(LOOP_SPEED_CAP, 1 + LOOP_SPEEDUP * loop);
}

export function levelNumber(g) {
  return g.loop * LEVELS.length + g.level + 1;
}

export function circleRectOverlap(x, y, r, rect) {
  const cx = clamp(x, rect.x, rect.x + rect.w);
  const cy = clamp(y, rect.y, rect.y + rect.h);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy < r * r;
}

// ------------------------------------------------------------------ swept collision

function rayCircle(x, y, dx, dy, cx, cy, r) {
  const fx = x - cx;
  const fy = y - cy;
  const a = dx * dx + dy * dy;
  if (a === 0) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0 || t > 1) return null;
  return t;
}

/**
 * Swept circle vs axis-aligned rectangle. The circle (centre x,y, radius r) moves by (dx,dy) this step.
 * Exact test against the Minkowski sum of the rectangle and the circle (4 offset faces + 4 rounded
 * corners), so a fast ball can never skip over a thin brick between frames.
 * Returns the first contact { t in [0,1], nx, ny } (unit surface normal pointing at the ball) or null.
 * If the circle already overlaps the rectangle and is moving deeper, returns t = 0 with the push-out normal;
 * if it overlaps but is moving away, returns null (so it can escape instead of sticking).
 */
export function sweepCircleRect(x, y, dx, dy, r, rect) {
  const x0 = rect.x;
  const y0 = rect.y;
  const x1 = rect.x + rect.w;
  const y1 = rect.y + rect.h;

  // Already overlapping?
  const qx = clamp(x, x0, x1);
  const qy = clamp(y, y0, y1);
  const ox = x - qx;
  const oy = y - qy;
  const d2 = ox * ox + oy * oy;
  if (d2 < r * r) {
    let nx;
    let ny;
    if (d2 > 1e-12) {
      const d = Math.sqrt(d2);
      nx = ox / d;
      ny = oy / d;
    } else {
      // centre inside the rectangle: push out through the nearest face
      const dl = x - x0;
      const dr = x1 - x;
      const dt = y - y0;
      const db = y1 - y;
      const m = Math.min(dl, dr, dt, db);
      [nx, ny] = m === dt ? [0, -1] : m === db ? [0, 1] : m === dl ? [-1, 0] : [1, 0];
    }
    return dx * nx + dy * ny < 0 ? { t: 0, nx, ny } : null;
  }

  let best = null;
  const consider = (t, nx, ny) => {
    if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, nx, ny };
  };
  // Faces (offset by r), only when moving towards them.
  if (dx > 0) {
    const t = (x0 - r - x) / dx;
    const hy = y + dy * t;
    if (hy >= y0 && hy <= y1) consider(t, -1, 0);
  } else if (dx < 0) {
    const t = (x1 + r - x) / dx;
    const hy = y + dy * t;
    if (hy >= y0 && hy <= y1) consider(t, 1, 0);
  }
  if (dy > 0) {
    const t = (y0 - r - y) / dy;
    const hx = x + dx * t;
    if (hx >= x0 && hx <= x1) consider(t, 0, -1);
  } else if (dy < 0) {
    const t = (y1 + r - y) / dy;
    const hx = x + dx * t;
    if (hx >= x0 && hx <= x1) consider(t, 0, 1);
  }
  // Rounded corners.
  for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const t = rayCircle(x, y, dx, dy, cx, cy, r);
    if (t === null) continue;
    const nx = (x + dx * t - cx) / r;
    const ny = (y + dy * t - cy) / r;
    if (dx * nx + dy * ny < 0) consider(t, nx, ny);
  }
  return best;
}

/** Reflect a velocity off a surface with unit normal n. */
export function reflect(vx, vy, nx, ny) {
  const d = vx * nx + vy * ny;
  return { vx: vx - 2 * d * nx, vy: vy - 2 * d * ny };
}

/** Velocity after bouncing off the paddle top: the further from the centre, the steeper the angle. */
export function paddleBounce(ballX, paddleX, paddleW, speed) {
  const off = clamp((ballX - paddleX) / (paddleW / 2), -1, 1);
  const a = off * MAX_BOUNCE;
  return { vx: Math.sin(a) * speed, vy: -Math.cos(a) * speed };
}

/** Keep the ball at exactly `speed`, with a minimum vertical component so it never skims sideways forever. */
export function normalizeVelocity(vx, vy, speed) {
  let len = Math.hypot(vx, vy) || 1;
  let nx = vx / len;
  let ny = vy / len;
  if (Math.abs(ny) < MIN_VY_RATIO) {
    ny = (ny < 0 ? -1 : 1) * MIN_VY_RATIO;
    nx = (nx < 0 ? -1 : 1) * Math.sqrt(1 - ny * ny);
  }
  len = Math.hypot(nx, ny);
  return { vx: (nx / len) * speed, vy: (ny / len) * speed };
}

export function brickPoints(brick, destroyed, loop) {
  const mult = 1 + loop;
  if (brick.kind === 'steel') return (destroyed ? BRICK_POINTS.steel : BRICK_POINTS.steelHit) * mult;
  if (brick.kind === 'power') return BRICK_POINTS.power * mult;
  return BRICK_POINTS.normal * mult;
}

export function levelBonus(levelNo) {
  return 50 * levelNo;
}

// ------------------------------------------------------------------ game state

/** Clamp a requested starting level (0-based) to the levels that exist. */
export function clampLevel(level) {
  const n = Math.floor(Number(level));
  return Number.isFinite(n) ? clamp(n, 0, LEVELS.length - 1) : 0;
}

/**
 * Game select progress: the highest level (0-based) a player may start from.
 * `saved` is the stored value (string, number or null); `reachedLevel` the level just reached.
 */
export function recordReached(saved, reachedLevel = 0) {
  const prev = saved === null || saved === undefined || saved === '' ? 0 : clampLevel(saved);
  return Math.max(prev, clampLevel(reachedLevel));
}

/** startLevel (0-based) lets Game select start a run at any level the player has reached. */
export function createGame(mode = 'kid', seed = 1, startLevel = 0) {
  const cfg = MODES[mode] || MODES.kid;
  const g = {
    mode,
    cfg,
    rng: createRng(seed),
    level: clampLevel(startLevel),
    loop: 0,
    score: 0,
    lives: cfg.lives,
    bricksBroken: 0,
    paddle: { x: W / 2, w: cfg.paddleW, baseW: cfg.paddleW, vx: 0 },
    balls: [],
    bricks: [],
    effects: { fire: 0, multi: 0, wide: 0 },
    element: null, // colour of the ball: latest active power
    grace: 0,
    levelLaunched: false,
    holdT: 0,
    rampMul: 1,
    t: 0
  };
  loadLevel(g);
  return g;
}

export function currentSpeed(g) {
  return speedFor(g.cfg, g.loop) * g.rampMul;
}

function holdBall(g) {
  g.balls = [{ x: g.paddle.x, y: PADDLE_Y - BALL_R - 0.5, vx: 0, vy: 0, r: BALL_R, held: true, offset: 0 }];
  g.holdT = g.cfg.autoLaunch;
}

function clearEffects(g) {
  g.effects.fire = 0;
  g.effects.multi = 0;
  g.effects.wide = 0;
  g.element = null;
}

export function loadLevel(g) {
  g.bricks = parseLevel(LEVELS[g.level]);
  g.levelLaunched = false;
  g.grace = 0;
  g.rampMul = 1;
  clearEffects(g);
  holdBall(g);
}

export function nextLevel(g) {
  g.level++;
  if (g.level >= LEVELS.length) {
    g.level = 0;
    g.loop++;
  }
  loadLevel(g);
}

export function bricksLeft(g) {
  let n = 0;
  for (const b of g.bricks) if (b.alive) n++;
  return n;
}

function launch(g, ball, events) {
  const speed = currentSpeed(g);
  // Mostly upward, nudged by the paddle's motion plus a little randomness so serves vary.
  const a = clamp((g.paddle.vx / 900) * 0.5 + (g.rng() - 0.5) * 0.5, -0.6, 0.6);
  ball.vx = Math.sin(a) * speed;
  ball.vy = -Math.cos(a) * speed;
  ball.held = false;
  if (!g.levelLaunched) {
    g.levelLaunched = true;
    g.grace = g.cfg.grace;
  }
  events.push({ type: 'launch' });
}

function refreshElement(g) {
  if (g.element && g.effects[g.element] > 0) return;
  g.element = ['fire', 'multi', 'wide'].find((k) => g.effects[k] > 0) || null;
}

function activatePower(g, power, ball, events) {
  g.effects[power] = g.cfg[power];
  g.element = power;
  if (power === 'multi') {
    const speed = currentSpeed(g);
    const base = Math.atan2(ball.vx, -ball.vy);
    for (const da of [-0.45, 0.45]) {
      if (g.balls.length >= MAX_BALLS) break;
      const a = base + da;
      const v = normalizeVelocity(Math.sin(a) * speed, -Math.cos(a) * speed, speed);
      g.balls.push({ x: ball.x, y: ball.y, vx: v.vx, vy: v.vy, r: BALL_R, held: false });
    }
  }
  events.push({ type: 'power', power, x: ball.x, y: ball.y });
}

function hitBrick(g, brick, ball, events) {
  const fire = g.effects.fire > 0;
  brick.hp -= fire ? brick.hp : 1;
  brick.flash = 1;
  const destroyed = brick.hp <= 0;
  if (destroyed) {
    brick.alive = false;
    g.bricksBroken++;
  }
  const points = brickPoints(brick, destroyed, g.loop);
  g.score += points;
  events.push({ type: 'brick', x: brick.x + brick.w / 2, y: brick.y + brick.h / 2, ch: brick.ch, kind: brick.kind, destroyed, points, fire });
  if (destroyed && brick.power) activatePower(g, brick.power, ball, events);
}

function paddleRect(g) {
  return { x: g.paddle.x - g.paddle.w / 2, y: PADDLE_Y, w: g.paddle.w, h: PADDLE_H };
}

/** Move one ball through its whole step, resolving every contact in time order (swept, no tunnelling). */
export function moveBall(g, ball, dt, events) {
  const r = ball.r;
  const fire = g.effects.fire > 0;
  const pierced = new Set();
  let remaining = 1;
  for (let iter = 0; iter < 16 && remaining > 1e-9; iter++) {
    const dx = ball.vx * dt * remaining;
    const dy = ball.vy * dt * remaining;
    let best = null;
    const consider = (t, nx, ny, kind, brick) => {
      if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, nx, ny, kind, brick };
    };
    // Walls (left, right, top) and the Kid Mode shield line.
    if (dx < 0) consider(Math.max(0, (r - ball.x) / dx), 1, 0, 'wall');
    if (dx > 0) consider(Math.max(0, (W - r - ball.x) / dx), -1, 0, 'wall');
    if (dy < 0) consider(Math.max(0, (TOP + r - ball.y) / dy), 0, 1, 'wall');
    if (dy > 0 && g.grace > 0) consider(Math.max(0, (SHIELD_Y - r - ball.y) / dy), 0, -1, 'shield');
    // Paddle (only from above or the sides).
    const ph = sweepCircleRect(ball.x, ball.y, dx, dy, r, paddleRect(g));
    if (ph && ph.ny <= 0.01) consider(ph.t, ph.nx, ph.ny, 'paddle');
    // Bricks.
    for (const b of g.bricks) {
      if (!b.alive || pierced.has(b)) continue;
      const h = sweepCircleRect(ball.x, ball.y, dx, dy, r, b);
      if (h) consider(h.t, h.nx, h.ny, 'brick', b);
    }
    if (!best) {
      ball.x += dx;
      ball.y += dy;
      break;
    }
    if (best.kind === 'brick' && fire) {
      // Fire: smash straight through, no bounce. Keep travelling along the same segment.
      pierced.add(best.brick);
      hitBrick(g, best.brick, ball, events);
      continue;
    }
    ball.x += dx * best.t + best.nx * 0.01;
    ball.y += dy * best.t + best.ny * 0.01;
    remaining *= 1 - best.t;
    const speed = currentSpeed(g);
    if (best.kind === 'paddle' && best.ny < -0.5) {
      if (g.cfg.ramp) g.rampMul = Math.min(g.cfg.rampMax, g.rampMul + g.cfg.ramp);
      const v = paddleBounce(ball.x, g.paddle.x, g.paddle.w, currentSpeed(g));
      ball.vx = v.vx;
      ball.vy = v.vy;
      events.push({ type: 'paddle', x: ball.x, y: ball.y });
    } else {
      const v = reflect(ball.vx, ball.vy, best.nx, best.ny);
      const n = normalizeVelocity(v.vx, v.vy, speed);
      ball.vx = n.vx;
      ball.vy = n.vy;
      if (best.kind === 'brick') hitBrick(g, best.brick, ball, events);
      else if (best.kind === 'paddle') events.push({ type: 'paddle', x: ball.x, y: ball.y });
      else events.push({ type: best.kind, x: ball.x, y: ball.y });
    }
  }
  // Safety net: never leave the ball outside the side/top walls.
  ball.x = clamp(ball.x, r, W - r);
  if (ball.y < TOP + r) {
    ball.y = TOP + r;
    ball.vy = Math.abs(ball.vy);
  }
}

/**
 * Advance the game by dt seconds.
 * ctrl: { targetX: number|null (pointer), move: -1|0|1 (keys), launch: boolean }
 * Returns events for sound/particles: launch, paddle, wall, shield, brick, power, effectEnd, multiEnd, lost, dead, clear.
 */
export function stepGame(g, dt, ctrl = {}) {
  const events = [];
  g.t += dt;
  for (const b of g.bricks) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 4);

  // Effects tick down.
  for (const k of ['fire', 'multi', 'wide']) {
    if (g.effects[k] > 0) {
      g.effects[k] = Math.max(0, g.effects[k] - dt);
      if (g.effects[k] === 0) {
        events.push({ type: 'effectEnd', power: k });
        if (k === 'multi' && g.balls.length > 1) {
          // Extra balls pop; keep the one furthest from danger (highest on screen).
          const keep = g.balls.reduce((a, b) => (b.y < a.y ? b : a));
          for (const b of g.balls) if (b !== keep) events.push({ type: 'multiEnd', x: b.x, y: b.y });
          g.balls = [keep];
        }
      }
    }
  }
  refreshElement(g);

  // Paddle.
  const p = g.paddle;
  const targetW = p.baseW * (g.effects.wide > 0 ? g.cfg.wideMul : 1);
  p.w += (targetW - p.w) * Math.min(1, dt * 10);
  const oldX = p.x;
  if (typeof ctrl.targetX === 'number') p.x = ctrl.targetX;
  else if (ctrl.move) p.x += ctrl.move * g.cfg.paddleSpeed * dt;
  p.x = clamp(p.x, p.w / 2, W - p.w / 2);
  p.vx = dt > 0 ? (p.x - oldX) / dt : 0;

  // Paddle pushed into a ball from the side or below: scoop it back up.
  const pr = paddleRect(g);
  for (const ball of g.balls) {
    if (ball.held || !circleRectOverlap(ball.x, ball.y, ball.r, pr)) continue;
    if (ball.y < PADDLE_Y + PADDLE_H) {
      ball.y = PADDLE_Y - ball.r - 0.01;
      const v = paddleBounce(ball.x, p.x, p.w, currentSpeed(g));
      ball.vx = v.vx;
      ball.vy = v.vy;
      events.push({ type: 'paddle', x: ball.x, y: ball.y });
    }
  }

  // Balls.
  if (g.grace > 0 && g.levelLaunched) g.grace = Math.max(0, g.grace - dt);
  for (const ball of g.balls) {
    if (ball.held) {
      ball.x = clamp(p.x + ball.offset, ball.r, W - ball.r);
      ball.y = PADDLE_Y - ball.r - 0.5;
      g.holdT -= dt;
      if (ctrl.launch || g.holdT <= 0) launch(g, ball, events);
      continue;
    }
    moveBall(g, ball, dt, events);
  }

  // Lost balls.
  const before = g.balls.length;
  g.balls = g.balls.filter((b) => b.y - b.r <= H);
  if (before && !g.balls.length) {
    g.lives--;
    clearEffects(g);
    g.rampMul = 1;
    events.push({ type: 'lost', lives: g.lives });
    if (g.lives <= 0) events.push({ type: 'dead' });
    else holdBall(g);
  }

  if (g.lives > 0 && bricksLeft(g) === 0) {
    const bonus = levelBonus(levelNumber(g));
    g.score += bonus;
    events.push({ type: 'clear', bonus });
  }
  return events;
}
