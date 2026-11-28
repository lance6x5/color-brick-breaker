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
  theme: {
    bg: '#0a1330',
    bg2: '#12224d',
    surface: '#1b3270',
    text: '#f4f8ff',
    muted: '#b8c8ea',
    accent: '#ff8a1f', // brand orange
    accent2: '#8d6bff', // violet
    accent3: '#ffd23f', // gold
    danger: '#ff4d5e'
  },
  howToPlay: {
    goal: 'Bounce the ball with your paddle to break all the bricks. Coloured bricks change your ball: red = Fire (smashes straight through bricks), blue = Multi-ball (3 balls!), green = Wide (a bigger paddle). Each power lasts a few seconds; watch its timer at the top.',
    keyboard: [
      ['← → or A / D', 'Move the paddle'],
      ['Space / Enter / ↑', 'Launch the ball'],
      ['Mouse', 'Paddle follows the mouse; click to launch'],
      ['P / Esc', 'Pause']
    ],
    touch: [
      ['Drag or touch the game', 'Paddle follows your finger'],
      ['Tap', 'Launch the ball'],
      ['Pause button', 'Pause']
    ],
    kid: 'Slower ball, wider paddle, 5 lives, longer powers, and a glowing safety net: the ball can\'t be lost for the first 10 seconds of each level.',
    pro: 'Faster ball that speeds up every time it hits your paddle, narrower paddle, shorter powers and 3 lives.',
    tips: [
      'Hit the ball with the edge of the paddle to send it off at a steep angle.',
      'Silver bricks need two hits (or one Fire hit).',
      'After the last level the levels repeat, faster and worth more points.'
    ]
  }
};
