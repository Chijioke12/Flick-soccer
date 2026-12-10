export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;

// Pitch geometry inside the 960x540 virtual stage
export const PITCH = {
  x: 136,
  y: 44,
  width: 688,
  height: 452,
  cornerRadius: 24,
  goalDepth: 48,
  goalHeight: 162, // y from 189 to 351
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
  puckDamping: 0.978, // per 60Hz frame
  ballDamping: 0.985,
  restitutionPuckPuck: 0.9,
  restitutionPuckBall: 0.94,
  restitutionWall: 0.84,
  postRadius: 8,
  maxPullDist: 112,
  minPullDist: 16,
  maxShotSpeed: 980,
  stopSpeedSq: 36, // velocity^2 below which bodies snap to rest
  substeps: 8,
  turnSeconds: 15,
};

export const ARENAS = {
  golden: {
    id: 'golden',
    label: 'Golden Turf',
    apronBg: '#7a5a12',
    turfA: '#c6931b',
    turfB: '#b58415',
    turfHighlight: '#dfb034',
    lineColor: '#fff8dc',
    railLight: '#f1f5f9',
    railMid: '#94a3b8',
    railDark: '#475569',
    bannerTop: ['#c83232', '#17854b', '#c83232'],
    bannerBottom: ['#eab308', '#1e293b', '#eab308'],
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Park',
    apronBg: '#1b4d24',
    turfA: '#2ea043',
    turfB: '#268a38',
    turfHighlight: '#40b856',
    lineColor: '#ffffff',
    railLight: '#f8fafc',
    railMid: '#94a3b8',
    railDark: '#334155',
    bannerTop: ['#2563eb', '#facc15', '#2563eb'],
    bannerBottom: ['#ef4444', '#ffffff', '#ef4444'],
  },
  arcade: {
    id: 'arcade',
    label: 'Toy Rink',
    apronBg: '#1e3a5f',
    turfA: '#3b82f6',
    turfB: '#2563eb',
    turfHighlight: '#60a5fa',
    lineColor: '#eff6ff',
    railLight: '#fef3c7',
    railMid: '#f59e0b',
    railDark: '#92400e',
    bannerTop: ['#f97316', '#fde047', '#f97316'],
    bannerBottom: ['#10b981', '#0f172a', '#10b981'],
  },
};

export const TEAM_KITS = {
  blue: {
    id: 'blue',
    name: 'Royal Star',
    primary: '#2563eb',
    dark: '#1d4ed8',
    light: '#60a5fa',
    rim: '#e2e8f0',
    emblem: '#ffffff',
    glow: 0x38bdf8,
  },
  green: {
    id: 'green',
    name: 'Forest Star',
    primary: '#16a34a',
    dark: '#15803d',
    light: '#4ade80',
    rim: '#fef3c7',
    emblem: '#ffffff',
    glow: 0x4ade80,
  },
  orange: {
    id: 'orange',
    name: 'Sunset Star',
    primary: '#ea580c',
    dark: '#c2410c',
    light: '#fb923c',
    rim: '#fffbeb',
    emblem: '#ffffff',
    glow: 0xfb923c,
  },
  red: {
    id: 'red',
    name: 'Crimson Star',
    primary: '#e11d48',
    dark: '#9f1239',
    light: '#fb7185',
    rim: '#e2e8f0',
    emblem: '#ffffff',
    glow: 0xa7f3d0,
  },
};

// Normalized positions on left half of pitch: x in [0..1] (0 = own goal line, 1 = halfway line), y in [-1..1] (0 = center)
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

export const QUICK_EMOJIS = ['😄', '🔥', '👏', '😲', '⚽', '🏆'];

export const BOT_OPPONENTS = {
  easy: { name: 'Leo', level: 1, flag: 'br', inaccuracy: 0.24, powerJitter: 0.22, thinkMs: 750 },
  normal: { name: 'Boris', level: 3, flag: 'fr', inaccuracy: 0.1, powerJitter: 0.1, thinkMs: 650 },
  pro: { name: 'Kofi', level: 7, flag: 'ng', inaccuracy: 0.03, powerJitter: 0.04, thinkMs: 550 },
};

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
    kaiosMode: 'auto', // 'auto' | 'on' | 'off'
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
    // Ignore storage quota errors on restricted devices
  }
}

export function getLevelFromXp(xp) {
  return Math.max(1, Math.floor(xp / 100) + 1);
}
