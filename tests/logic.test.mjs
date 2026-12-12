// Brickshift game-logic tests. Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  W, H, TOP, COLS, BALL_R, PADDLE_Y, SHIELD_Y, MODES, LEVELS, POWERS, LOOP_SPEEDUP, MIN_VY_RATIO,
  createRng, parseLevel, speedFor, levelNumber, circleRectOverlap, sweepCircleRect, reflect, paddleBounce,
  normalizeVelocity, brickPoints, createGame, stepGame, nextLevel, bricksLeft, currentSpeed, moveBall,
  clampLevel, recordReached
} from '../logic.js';

const DT = 1 / 60;
const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const brick = { x: 100, y: 100, w: 48, h: 22 };

test('rng is deterministic per seed', () => {
  const a = createRng(7);
  const b = createRng(7);
  const sa = [a(), a(), a()];
  assert.deepEqual(sa, [b(), b(), b()]);
  for (const v of sa) assert.ok(v >= 0 && v < 1);
});

test('at least 5 hand-designed levels, all valid, each with Fire, Multi and Wide bricks', () => {
  assert.ok(LEVELS.length >= 5);
  for (const lv of LEVELS) {
    assert.ok(lv.name);
    for (const row of lv.rows) {
      assert.equal(row.length, COLS, `${lv.name}: row "${row}"`);
      assert.match(row, /^[.yovpSRBG]+$/);
    }
    const all = lv.rows.join('');
    for (const ch of Object.keys(POWERS)) assert.ok(all.includes(ch), `${lv.name} has ${ch}`);
    const bricks = parseLevel(lv);
    for (const b of bricks) {
      assert.ok(b.x >= 0 && b.x + b.w <= W && b.y >= TOP + 20 && b.y + b.h < PADDLE_Y - 150, `${lv.name} brick in bounds`);
    }
  }
});

test('parseLevel: kinds, hit points and powers', () => {
  const bricks = parseLevel({ rows: ['ySRBG.....'] });
  assert.equal(bricks.length, 5);
  assert.deepEqual(bricks.map((b) => b.kind), ['normal', 'steel', 'power', 'power', 'power']);
  assert.deepEqual(bricks.map((b) => b.power), [null, null, 'fire', 'multi', 'wide']);
  assert.equal(bricks[1].hp, 2);
});

test('swept collision: head-on hits from every side give the right time and normal', () => {
  const r = 8;
  // from below, moving up
  let h = sweepCircleRect(124, 200, 0, -100, r, brick);
  assert.ok(h && close(h.t, (200 - (122 + r)) / 100) && h.nx === 0 && h.ny === 1);
  // from above
  h = sweepCircleRect(124, 50, 0, 100, r, brick);
  assert.ok(h && close(h.t, (100 - r - 50) / 100) && h.ny === -1);
  // from the left
  h = sweepCircleRect(50, 111, 100, 0, r, brick);
  assert.ok(h && close(h.t, (100 - r - 50) / 100) && h.nx === -1);
  // from the right
  h = sweepCircleRect(200, 111, -100, 0, r, brick);
  assert.ok(h && close(h.t, (200 - 148 - r) / 100) && h.nx === 1);
});

test('swept collision: rounded corners give a diagonal normal; near misses return null', () => {
  const r = 8;
  const h = sweepCircleRect(80, 80, 30, 30, r, brick);
  assert.ok(h, 'corner hit');
  assert.ok(close(h.nx, -Math.SQRT1_2, 1e-6) && close(h.ny, -Math.SQRT1_2, 1e-6), `normal ${h.nx},${h.ny}`);
  // passes diagonally just outside the rounded corner (would hit an un-rounded box)
  assert.equal(sweepCircleRect(100 - 8 - 2, 100 - 8 - 2 - 10, 20, -20, r, brick), null);
  assert.equal(sweepCircleRect(124, 200, 0, -60, r, brick), null, 'too short to reach');
  assert.equal(sweepCircleRect(30, 200, 0, -300, r, brick), null, 'beside the brick');
  assert.equal(sweepCircleRect(124, 200, 0, 100, r, brick), null, 'moving away');
});

test('swept collision: overlapping balls are pushed out only when moving deeper', () => {
  const r = 8;
  const h = sweepCircleRect(124, 126, 0, -5, r, brick);
  assert.deepEqual(h, { t: 0, nx: 0, ny: 1 });
  assert.equal(sweepCircleRect(124, 126, 0, 5, r, brick), null, 'can escape');
  const inside = sweepCircleRect(124, 103, 0, 5, r, brick);
  assert.ok(inside && inside.t === 0 && inside.ny === -1, 'centre inside: nearest face');
});

test('no tunnelling: a very fast ball still hits a thin brick and a brick far along its path', () => {
  const r = BALL_R;
  // 6000 px in one step straight through a 22 px brick
  const h = sweepCircleRect(124, 600, 0, -6000, r, brick);
  assert.ok(h && h.ny === 1 && close(h.t, (600 - 130) / 6000));
  // diagonal at extreme speed
  const d = sweepCircleRect(0, 600, 5000, -5000, r, { x: 300, y: 280, w: 48, h: 22 });
  assert.ok(d, 'diagonal fast hit');
  assert.ok(d.t > 0 && d.t < 1);
});

test('reflect, paddle bounce and minimum vertical speed', () => {
  assert.deepEqual(reflect(3, 4, 0, -1), { vx: 3, vy: -4 });
  assert.deepEqual(reflect(3, 4, -1, 0), { vx: -3, vy: 4 });
  const mid = paddleBounce(200, 200, 100, 300);
  assert.ok(close(mid.vx, 0) && close(mid.vy, -300));
  const right = paddleBounce(250, 200, 100, 300);
  assert.ok(right.vx > 0 && right.vy < 0 && close(Math.hypot(right.vx, right.vy), 300));
  const left = paddleBounce(140, 200, 100, 300);
  assert.ok(left.vx < 0 && left.vy < 0);
  const flat = normalizeVelocity(100, 1, 400);
  assert.ok(close(Math.hypot(flat.vx, flat.vy), 400));
  assert.ok(Math.abs(flat.vy) >= 400 * MIN_VY_RATIO - 1e-6);
});

test('scoring and speeds', () => {
  const [n, s, p] = parseLevel({ rows: ['ySR.......'] });
  assert.equal(brickPoints(n, true, 0), 10);
  assert.equal(brickPoints(s, false, 0), 5);
  assert.equal(brickPoints(s, true, 0), 20);
  assert.equal(brickPoints(p, true, 0), 25);
  assert.equal(brickPoints(n, true, 2), 30, 'repeat rounds are worth more');
  assert.ok(MODES.kid.speed < MODES.pro.speed);
  assert.ok(MODES.kid.paddleW > MODES.pro.paddleW);
  assert.ok(close(speedFor(MODES.kid, 1), MODES.kid.speed * (1 + LOOP_SPEEDUP)));
});

test('levels repeat faster after the last one', () => {
  const g = createGame('pro', 1);
  const s0 = currentSpeed(g);
  for (let i = 0; i < LEVELS.length; i++) nextLevel(g);
  assert.equal(g.level, 0);
  assert.equal(g.loop, 1);
  assert.equal(levelNumber(g), LEVELS.length + 1);
  assert.ok(currentSpeed(g) > s0);
  assert.equal(bricksLeft(g), parseLevel(LEVELS[0]).length);
});

// ---------------------------------------------------------------- simulation

function freeBall(g, x, y, vx, vy) {
  g.balls = [{ x, y, vx, vy, r: BALL_R, held: false }];
  g.levelLaunched = true;
}

test('ball starts held on the paddle and launches on request (or by itself)', () => {
  const g = createGame('kid', 3);
  assert.ok(g.balls[0].held);
  stepGame(g, DT, { targetX: 100 });
  assert.ok(close(g.balls[0].x, 100) && g.balls[0].held);
  const ev = stepGame(g, DT, { launch: true });
  assert.ok(ev.some((e) => e.type === 'launch'));
  assert.ok(!g.balls[0].held && g.balls[0].vy < 0);
  assert.equal(g.grace > 9.9, true, 'kid shield starts at launch');
  const g2 = createGame('pro', 3);
  for (let i = 0; i < Math.ceil(MODES.pro.autoLaunch / DT) + 1; i++) stepGame(g2, DT, {});
  assert.ok(!g2.balls[0].held, 'auto-launch');
});

test('a ball at extreme speed never ends up inside a brick or outside the walls', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = createGame('pro', seed);
    g.lives = 999;
    g.loop = 40; // huge speed
    const rng = createRng(seed);
    const a = (rng() - 0.5) * 1.2;
    const sp = 6000;
    freeBall(g, W / 2, PADDLE_Y - 40, Math.sin(a) * sp, -Math.cos(a) * sp);
    g.cfg = { ...g.cfg, speed: sp, ramp: 0 };
    g.loop = 0;
    const start = bricksLeft(g);
    for (let i = 0; i < 600; i++) {
      const ball = g.balls[0];
      if (!ball) break;
      const ev = stepGame(g, DT, { targetX: ball.x });
      if (ev.some((e) => e.type === 'clear')) break;
      for (const b of g.balls) {
        assert.ok(b.x >= b.r - 1e-6 && b.x <= W - b.r + 1e-6, 'inside side walls');
        assert.ok(b.y >= TOP + b.r - 1e-6, 'below the top wall');
        for (const br of g.bricks) {
          if (!br.alive) continue;
          const shrunk = { x: br.x + 0.5, y: br.y + 0.5, w: br.w - 1, h: br.h - 1 };
          assert.ok(!circleRectOverlap(b.x, b.y, b.r - 0.5, shrunk), `seed ${seed} step ${i}: ball inside brick`);
        }
      }
    }
    assert.ok(bricksLeft(g) < start, 'bricks were broken');
  }
});

test('fast ball hits the first brick in its path, not one behind it', () => {
  const g = createGame('pro', 1);
  g.bricks = parseLevel({ rows: ['....y.....', '....y.....', '....y.....'] });
  const x = g.bricks[0].x + 24;
  g.cfg = { ...g.cfg, speed: 30000 };
  freeBall(g, x, PADDLE_Y - 20, 0, -30000);
  const ev = stepGame(g, DT, { targetX: 60 });
  const hits = ev.filter((e) => e.type === 'brick');
  assert.equal(hits.length, 1);
  assert.equal(g.bricks[2].alive, false, 'lowest brick (first in path) broke');
  assert.equal(g.bricks[0].alive && g.bricks[1].alive, true);
  assert.ok(g.balls[0].vy > 0, 'bounced back down');
});

test('Fire: the ball pierces a whole column without bouncing and breaks steel in one hit', () => {
  const g = createGame('pro', 1);
  g.bricks = parseLevel({ rows: ['....S.....', '....y.....', '....y.....', 'y.........'] });
  g.effects.fire = 5;
  const x = g.bricks[0].x + 24;
  freeBall(g, x, 400, 0, -currentSpeed(g));
  const events = [];
  for (let i = 0; i < 60; i++) events.push(...stepGame(g, DT, { targetX: 60 }));
  assert.equal(g.bricks.slice(0, 3).filter((b) => b.alive).length, 0);
  assert.ok(events.filter((e) => e.type === 'brick' && e.fire).length === 3);
});

test('Multi-ball splits into 3 balls and extra balls pop when the timer ends', () => {
  const g = createGame('kid', 1);
  g.bricks = parseLevel({ rows: ['....B.....', 'y.........'] });
  freeBall(g, g.bricks[0].x + 24, 300, 0, -currentSpeed(g));
  let ev = [];
  for (let i = 0; i < 60 && g.balls.length < 3; i++) ev.push(...stepGame(g, DT, { targetX: W / 2 }));
  assert.equal(g.balls.length, 3);
  assert.ok(ev.some((e) => e.type === 'power' && e.power === 'multi'));
  assert.equal(g.element, 'multi');
  g.effects.multi = DT / 2;
  ev = stepGame(g, DT, { targetX: W / 2 });
  assert.equal(g.balls.length, 1);
  assert.ok(ev.some((e) => e.type === 'effectEnd' && e.power === 'multi'));
});

test('Wide: the paddle grows while the timer runs, then shrinks back', () => {
  const g = createGame('pro', 1);
  g.bricks = parseLevel({ rows: ['....G.....', 'y.........'] });
  freeBall(g, g.bricks[0].x + 24, 300, 0, -currentSpeed(g));
  for (let i = 0; i < 40; i++) stepGame(g, DT, { targetX: W / 2 });
  assert.ok(g.effects.wide > 0);
  for (let i = 0; i < 30; i++) stepGame(g, DT, { targetX: W / 2 });
  assert.ok(g.paddle.w > MODES.pro.paddleW * 1.3);
  g.effects.wide = 0;
  for (let i = 0; i < 60; i++) stepGame(g, DT, { targetX: W / 2 });
  assert.ok(close(g.paddle.w, MODES.pro.paddleW, 0.5));
});

test('Kid Mode: the ball cannot be lost during the first 10 seconds of a level', () => {
  const g = createGame('kid', 1);
  g.bricks = parseLevel({ rows: ['y.........'] });
  stepGame(g, DT, { launch: true });
  const lives = g.lives;
  let bounced = false;
  for (let i = 0; i < 9.5 / DT; i++) {
    const ev = stepGame(g, DT, { targetX: g.balls[0].x < W / 2 ? W - 40 : 40 }); // keep the paddle away
    if (ev.some((e) => e.type === 'shield')) bounced = true;
    assert.ok(g.balls[0].y <= SHIELD_Y);
  }
  assert.equal(g.lives, lives);
  assert.ok(bounced, 'the shield bounced the ball');
  // after the shield expires, missing loses a life
  for (let i = 0; i < 10 / DT && g.lives === lives; i++) stepGame(g, DT, { targetX: g.balls[0].x < W / 2 ? W - 40 : 40 });
  assert.equal(g.lives, lives - 1);
});

test('Pro Mode: missing the ball loses a life; last life ends the game', () => {
  const g = createGame('pro', 1);
  assert.equal(g.lives, 3);
  g.lives = 1;
  freeBall(g, 30, H - 30, 0, 400);
  const ev = stepGame(g, DT, { targetX: W - 50 });
  const ev2 = ev.length ? ev : [];
  const all = [...ev2];
  for (let i = 0; i < 10 && !all.some((e) => e.type === 'dead'); i++) all.push(...stepGame(g, DT, { targetX: W - 50 }));
  assert.ok(all.some((e) => e.type === 'lost'));
  assert.ok(all.some((e) => e.type === 'dead'));
});

test('clearing the last brick reports a level clear with a bonus', () => {
  const g = createGame('kid', 1);
  g.bricks = parseLevel({ rows: ['....y.....'] });
  freeBall(g, g.bricks[0].x + 24, 300, 0, -currentSpeed(g));
  let ev = [];
  for (let i = 0; i < 120 && !ev.some((e) => e.type === 'clear'); i++) ev = stepGame(g, DT, { targetX: W / 2 });
  const clear = ev.find((e) => e.type === 'clear');
  assert.ok(clear && clear.bonus === 50);
  assert.equal(g.score, 10 + 50);
});

test('paddle moving into a ball scoops it upward instead of swallowing it', () => {
  const g = createGame('pro', 1);
  g.bricks = parseLevel({ rows: ['y.........'] });
  freeBall(g, 300, PADDLE_Y + 4, 0, 10);
  stepGame(g, DT, { targetX: 300 });
  assert.ok(g.balls[0].vy < 0 && g.balls[0].y < PADDLE_Y);
  const ev = [];
  moveBall(g, g.balls[0], DT, ev);
  assert.ok(g.balls[0].y < PADDLE_Y);
});

test('Game select: a run can start at any level and keeps the normal rules', () => {
  const g = createGame('kid', 3, 3);
  assert.equal(g.level, 3);
  assert.equal(levelNumber(g), 4);
  assert.equal(g.score, 0);
  assert.equal(g.lives, MODES.kid.lives);
  assert.equal(bricksLeft(g), parseLevel(LEVELS[3]).length);
  assert.ok(g.balls[0].held, 'the ball waits on the paddle');
  nextLevel(g);
  assert.equal(g.level, 4);
  assert.equal(createGame('pro', 1, 99).level, LEVELS.length - 1, 'clamped to the last level');
  assert.equal(createGame('pro', 1, -2).level, 0);
  assert.equal(createGame('pro', 1, 'junk').level, 0);
  assert.equal(clampLevel(2.7), 2);
});

test('Game select: progress only ever grows and survives bad stored values', () => {
  assert.equal(recordReached(null, 0), 0);
  assert.equal(recordReached('2', 1), 2, 'replaying an earlier level keeps progress');
  assert.equal(recordReached('2', 4), 4);
  assert.equal(recordReached('nonsense', 1), 1);
  assert.equal(recordReached(undefined), 0);
  assert.equal(recordReached('40', 0), LEVELS.length - 1);
});
