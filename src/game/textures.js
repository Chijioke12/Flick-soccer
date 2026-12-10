// Static PNG sprite paths pre-rendered at build time (zero runtime canvas generation overhead on KaiOS)

export const SPRITE_PATHS = {
  arena_golden: './sprites/arena_golden.png',
  arena_emerald: './sprites/arena_emerald.png',
  arena_arcade: './sprites/arena_arcade.png',
  puck_blue: './sprites/puck_blue.png',
  puck_green: './sprites/puck_green.png',
  puck_orange: './sprites/puck_orange.png',
  puck_red: './sprites/puck_red.png',
  toy_ball: './sprites/toy_ball.png',
  turn_glow: './sprites/turn_glow.png',
};

export function renderFlagBadge(el, code = 'ng') {
  if (!el) return;
  if (code === 'fr') {
    el.style.background =
      'linear-gradient(90deg, #1d4ed8 33.3%, #ffffff 33.3%, #ffffff 66.6%, #dc2626 66.6%)';
  } else if (code === 'br') {
    el.style.background = 'radial-gradient(circle, #facc15 35%, #16a34a 38%)';
  } else {
    el.style.background =
      'linear-gradient(90deg, #16a34a 33.3%, #ffffff 33.3%, #ffffff 66.6%, #16a34a 66.6%)';
  }
}
