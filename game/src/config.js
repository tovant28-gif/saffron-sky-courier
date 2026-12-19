// Saffron Sky Courier — routes, palette and tuning.
// An original island-courier flight game: thread the glowing mail rings over
// a recognisable archipelago, then put the little saffron plane down gently
// on the harbour runway before the fuel gauge runs dry.

export const ROUTES = [
  {
    id: 'dawn',
    name: 'Dawn Post Run',
    short: 'Dawn Post',
    place: 'Coral Bay → Lantern Harbour',
    blurb: 'Gentle crosswind, wide rings, first light on the water.',
    rings: 10,
    wind: 0.35,
    ringRadius: 46,
    fuel: 100,
    sky: ['#2b5ea7', '#7fb6e8', '#ffd9a0'],
    sea: ['#14608c', '#0a3d63'],
    land: '#3f9e57',
    landDark: '#2b7a43',
    sand: '#f2d492',
    sun: '#fff3c4',
    sunX: 0.78,
    sunY: 0.20,
    cloud: 'rgba(255,250,240,0.92)',
    accent: '#ffb703',
  },
  {
    id: 'volcano',
    name: 'Volcano Mail Hop',
    short: 'Volcano Hop',
    place: 'Ashfall Isle → Ember Strip',
    blurb: 'Tighter rings and thermal bumps around the smoking cone.',
    rings: 12,
    wind: 0.65,
    ringRadius: 40,
    fuel: 92,
    sky: ['#3a7bd5', '#9fd0f2', '#e8f6ff'],
    sea: ['#0f6f9f', '#083f63'],
    land: '#4aa653',
    landDark: '#2f7d3c',
    sand: '#eed9a4',
    sun: '#ffffff',
    sunX: 0.22,
    sunY: 0.14,
    cloud: 'rgba(255,255,255,0.95)',
    accent: '#ff7b54',
  },
  {
    id: 'dusk',
    name: 'Dusk Lantern Delivery',
    short: 'Dusk Lantern',
    place: 'Twilight Reef → Saffron Field',
    blurb: 'Low sun, lit runway, gusty harbour approach. For steady hands.',
    rings: 12,
    wind: 0.9,
    ringRadius: 38,
    fuel: 88,
    sky: ['#2d2a6e', '#8e5aa8', '#ff9e64'],
    sea: ['#274b7a', '#142c4d'],
    land: '#2e7d5b',
    landDark: '#1f5c40',
    sand: '#e8c48a',
    sun: '#ffd166',
    sunX: 0.5,
    sunY: 0.34,
    cloud: 'rgba(255,214,196,0.9)',
    accent: '#ffd166',
  },
];

export const TUNING = {
  startAltitude: 320,      // metres
  startSpeed: 62,          // knots-ish, shown on the HUD
  minSpeed: 34,
  maxSpeed: 128,
  stallSpeed: 40,
  ringSpacing: 620,        // metres of course between rings
  firstRingZ: 900,
  runwayLength: 900,
  ceiling: 780,
  courseHalfWidth: 520,
};

export const CONTROLS = [
  ['Mouse / ← →', 'Bank left and right'],
  ['Mouse / ↑ ↓', 'Climb and descend'],
  ['W / S or Shift / Ctrl', 'Throttle up / down'],
  ['Space', 'Saffron boost (burns fuel)'],
  ['G', 'Landing gear up / down'],
  ['C', 'Chase view ⇄ cockpit view'],
  ['P', 'Pause'],
  ['M', 'Mute'],
  ['R', 'Restart route'],
  ['1 · 2 · 3', 'Pick a route on the title screen'],
];
