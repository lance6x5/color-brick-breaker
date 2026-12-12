// Per-game configuration for the Family Arcade kit (shared/*.js reads only this object).
import { VERSION } from './version.js';

export default {
  id: 'color-brick-breaker', // repo/folder name; storage prefix becomes familyArcade:color-brick-breaker:
  brand: 'Brickshift',
  tagline: 'Break bricks. Shift colours. Change everything.',
  version: VERSION,
  repo: 'lance6x5/color-brick-breaker', // feedback links + license link
  counter: { owner: 'lance6x5' }, // visit counter key: lance6x5.github.io/color-brick-breaker (false to disable)
  smoke: { keys: ['Space', 'ArrowLeft', 'ArrowRight'] },
  // No kit theme: the console's light and dark palettes live in style.css (prefers-color-scheme),
  // and the CRT screen colours in game.js.
  howToPlay: {
    goal: 'Bounce the ball off your paddle and break every brick to reach the next level. Coloured bricks shift your ball into a new power for a few seconds; its timer shows at the top of the screen.',
    keyboard: [
      ['← → or A / D', 'Move the paddle'],
      ['Space, Enter or ↑', 'Serve the ball'],
      ['L', 'Game select: choose a level'],
      ['P or Esc', 'Pause']
    ],
    touch: [
      ['Mouse or finger on the screen', 'The paddle follows it'],
      ['Click or tap', 'Serve the ball'],
      ['Thumb strip (touch screens)', 'Slide below the screen so your thumb never hides the ball']
    ],
    kid: 'Slower ball, wider paddle, 5 balls, longer powers, and a safety net: the ball can’t be lost for the first 10 seconds of each level.',
    pro: 'Faster ball that speeds up on every paddle hit, narrower paddle, shorter powers and 3 balls.',
    tips: [
      'Hit the ball with the edge of the paddle to send it off at a steep angle.',
      'Silver bricks need two hits, or one Fire hit.',
      'Every level you reach is unlocked in Game select (the Select switch, or L).'
    ]
  }
};
