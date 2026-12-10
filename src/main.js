import { MatchScene } from './game/MatchScene.js';
import { createHudController } from './ui/hud.js';

function boot() {
  const stageEl = document.getElementById('game-stage');
  const matchScene = new MatchScene(stageEl);

  createHudController(matchScene);

  if (stageEl && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      matchScene.resize();
    });
    ro.observe(stageEl);
  } else {
    window.addEventListener('resize', () => {
      matchScene.resize();
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
