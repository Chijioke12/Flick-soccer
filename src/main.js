import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from './game/constants.js';
import { MatchScene } from './game/MatchScene.js';
import { createHudController } from './ui/hud.js';

const matchScene = new MatchScene();

const config = {
  type: Phaser.AUTO,
  parent: 'game-stage',
  width: WORLD_WIDTH,
  height: WORLD_HEIGHT,
  backgroundColor: '#232018',
  antialias: true,
  roundPixels: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
  },
  input: {
    keyboard: true,
    mouse: true,
    touch: true,
  },
  scene: [matchScene],
};

const game = new Phaser.Game(config);

game.events.once('ready', () => {
  createHudController(matchScene);

  const stageEl = document.getElementById('game-stage');
  if (stageEl && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      game.scale.refresh();
    });
    ro.observe(stageEl);
  } else {
    window.addEventListener('resize', () => {
      game.scale.refresh();
    });
  }
});
