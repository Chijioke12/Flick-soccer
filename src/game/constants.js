export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;

export const PITCH = {
  x: 136,
  y: 44,
  width: 688,
  height: 452,
  cornerRadius: 24,
  goalDepth: 48,
  goalHeight: 162,
};

export const PITCH_BOUNDS = {
  left: PITCH.x,
  right: PITCH.x + PITCH.width,
  top: PITCH.y,
  bottom: PITCH.y + PITCH.height,
  centerX: PITCH.x + PITCH.width / 2,
  centerY: PITCH.y + PITCH.height / 2,
  goalTop: PITCH.y + (PITCH.height - PITCH.goalHeight) / 2,
  goalBottom: PITCH.y + (PITCH.height + PITCH.goalHeight) / 2,
};

export const PHYSICS = {
  puckRadius: 24,
  ballRadius: 12,
  puckMass: 2.2,
  ballMass: 0.75,
  puckDamping: 0.978,
  ballDamping: 0.985,
  restitutionPuckPuck: 0.9,
  restitutionPuckBall: 0.94,
  restitutionWall: 0.84,
  postRadius: 8,
  maxPullDist: 112,
  minPullDist: 16,
  maxShotSpeed: 980,
  stopSpeedSq: 36,
  substeps: 5,
  turnSeconds: 15,
};

export const ARENAS = {
  golden: { id: 'golden', label: 'Golden Turf' },
  emerald: { id: 'emerald', label: 'Emerald Park' },
  arcade: { id: 'arcade', label: 'Toy Rink' },
};

export const TEAM_KITS = {
  blue: { id: 'blue', name: 'Royal Star', glow: 0x38bdf8 },
  green: { id: 'green', name: 'Forest Star', glow: 0x4ade80 },
  orange: { id: 'orange', name: 'Sunset Star', glow: 0xfb923c },
  red: { id: 'red', name: 'Crimson Star', glow: 0xa7f3d0 },
};

export const FORMATIONS = {
  classic: {
    id: 'classic',
    name: 'Classic Balanced',
    code: '1-2-2',
    slots: [
      { x: 0.08, y: 0.0 },
      { x: 0.37, y: -0.62 },
      { x: 0.37, y: 0.62 },
      { x: 0.72, y: -0.25 },
      { x: 0.72, y: 0.25 },
    ],
  },
  diamond: {
    id: 'diamond',
    name: 'Diamond Press',
    code: '1-1-2-1',
    slots: [
      { x: 0.08, y: 0.0 },
      { x: 0.34, y: 0.0 },
      { x: 0.58, y: -0.56 },
      { x: 0.58, y: 0.56 },
      { x: 0.84, y: 0.0 },
    ],
  },
  fortress: {
    id: 'fortress',
    name: 'Goal Fortress',
    code: '1-3-1',
    slots: [
      { x: 0.07, y: 0.0 },
      { x: 0.26, y: -0.5 },
      { x: 0.26, y: 0.5 },
      { x: 0.52, y: 0.0 },
      { x: 0.78, y: 0.0 },
    ],
  },
  blitz: {
    id: 'blitz',
    name: 'Wing Blitz',
    code: '1-1-3',
    slots: [
      { x: 0.08, y: 0.0 },
      { x: 0.32, y: 0.0 },
      { x: 0.74, y: -0.64 },
      { x: 0.78, y: 0.0 },
      { x: 0.74, y: 0.64 },
    ],
  },
};

export const QUICK_CHATS = [
  'Nice shot!',
  'Close one!',
  'Oops!',
  'Great save!',
  'Good game!',
  'Unlucky!',
];

// Static PNG cartoon stickers (no Unicode emojis needed on KaiOS)
export const QUICK_STICKERS = [
  { id: 'happy', label: 'Happy', icon: './sprites/sticker_happy.png' },
  { id: 'fire', label: 'On Fire!', icon: './sprites/sticker_fire.png' },
  { id: 'clap', label: 'Bravo!', icon: './sprites/sticker_clap.png' },
  { id: 'wow', label: 'Whoa!', icon: './sprites/sticker_wow.png' },
  { id: 'goal', label: 'Goal!', icon: './sprites/sticker_goal.png' },
  { id: 'cup', label: 'Champ!', icon: './sprites/sticker_cup.png' },
];

export const BOT_OPPONENTS = {
  easy: { name: 'Leo', level: 1, flag: 'br', inaccuracy: 0.24, powerJitter: 0.22, thinkMs: 550 },
  normal: { name: 'Boris', level: 3, flag: 'fr', inaccuracy: 0.1, powerJitter: 0.1, thinkMs: 450 },
  pro: { name: 'Kofi', level: 7, flag: 'ng', inaccuracy: 0.03, powerJitter: 0.04, thinkMs: 360 },
};

export function isKaiOSOrLegacyGecko() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/KAIOS/i.test(ua)) return true;
  const ffMatch = ua.match(/Firefox\/(\d+)/i);
  return !!(ffMatch && Number(ffMatch[1]) < 60);
}

// Counter-clockwise 90-deg D-pad mapping for 240x320 portrait KaiOS held in landscape:
// Physical Up -> Left, Down -> Right, Right -> Up, Left -> Down
export function mapDpadDirection(key, useCCW) {
  let raw = null;
  if (key === 'ArrowUp' || key === '2') raw = 'Up';
  else if (key === 'ArrowDown' || key === '8') raw = 'Down';
  else if (key === 'ArrowLeft' || key === '4') raw = 'Left';
  else if (key === 'ArrowRight' || key === '6') raw = 'Right';

  if (!raw || !useCCW) return raw;

  if (raw === 'Up') return 'Left';
  if (raw === 'Down') return 'Right';
  if (raw === 'Right') return 'Up';
  return 'Down';
}

const STORAGE_KEY = 'toy_flick_soccer_profile_v1';

export function loadProfile() {
  const defaults = {
    name: 'Guest_2168',
    coins: 1200,
    xp: 320,
    wins: 0,
    goals: 0,
    arena: 'golden',
    kit: 'blue',
    formation: 'classic',
    muted: false,
    dpadMode: isKaiOSOrLegacyGecko() ? 'ccw' : 'standard',
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export function getLevelFromXp(xp) {
  return Math.max(1, Math.floor(xp / 100) + 1);
}
