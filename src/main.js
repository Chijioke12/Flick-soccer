import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from './game/constants.js';
import { MatchScene } from './game/MatchScene.js';
import { createHudController } from './ui/hud.js';

const matchScene = new MatchScene();

// Mount HUD immediately so menus & softkeys never wait on Phaser/WebGL initialization
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => createHudController(matchScene));
} else {
  createHudController(matchScene);
}

// Use Canvas2D on KaiOS / older Gecko (Firefox 48) for reliable, fast hardware-independent rendering
const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
const isKaiOrLegacyGecko =
  /KAIOS/i.test(ua) || (/Firefox\/(\d+)/i.test(ua) && Number(ua.match(/Firefox\/(\d+)/i)[1]) < 60);

const config = {
  type: isKaiOrLegacyGecko ? Phaser.CANVAS : Phaser.AUTO,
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
