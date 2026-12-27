import names from './gameNames.json' with { type: 'json' };

/** Nightfarers by the ID stored in the save. */
export const HEROES = {
  1: 'Wylder',
  2: 'Guardian',
  3: 'Ironeye',
  4: 'Duchess',
  5: 'Raider',
  6: 'Revenant',
  7: 'Recluse',
  8: 'Executor',
  9: 'Scholar',
  10: 'Undertaker',
};

/** Nightlords by the ID stored in the save. */
export const NIGHTLORDS = {
  0: { expedition: 'Tricephalos', name: 'Gladius, Beast of Night' },
  1: { expedition: 'Gaping Jaw', name: 'Adel, Baron of Night' },
  2: { expedition: 'Sentient Pest', name: 'Gnoster, Wisdom of Night' },
  3: { expedition: 'Augur', name: 'Maris, Fathom of Night' },
  4: { expedition: 'Equilibrious Beast', name: 'Libra, Creature of Night' },
  5: { expedition: 'Darkdrift Knight', name: 'Fulghor, Champion of Nightglow' },
  6: { expedition: 'Fissure in the Fog', name: 'Caligo, Miasma of Night' },
  7: { expedition: 'Night Aspect', name: 'Heolstor the Nightlord' },
  8: { expedition: 'Balancers', name: 'Weapon-Bequeathed Harmonia', dlc: true },
  9: { expedition: 'Dreglord', name: 'Traitorous Straghess', dlc: true },
};

/** Weapon IDs are grouped by class: ID / 1 000 000. Same numbering as Elden Ring. */
const WEAPON_CLASSES = {
  1: 'Dagger',
  2: 'Straight sword',
  3: 'Greatsword',
  4: 'Colossal sword',
  5: 'Thrusting sword',
  6: 'Heavy thrusting sword',
  7: 'Curved sword',
  8: 'Curved greatsword',
  9: 'Katana',
  10: 'Twinblade',
  11: 'Hammer',
  12: 'Great hammer',
  13: 'Flail',
  14: 'Axe',
  15: 'Greataxe',
  16: 'Spear',
  17: 'Great spear',
  18: 'Halberd',
  19: 'Reaper',
  20: 'Whip',
  21: 'Fist',
  22: 'Claw',
  23: 'Colossal weapon',
  24: 'Torch',
  30: 'Small shield',
  31: 'Medium shield',
  32: 'Greatshield',
  33: 'Staff',
  34: 'Sacred seal',
  40: 'Light bow',
  41: 'Bow',
  42: 'Greatbow',
  43: 'Crossbow',
  44: 'Ballista',
};

/** Deep of Night: the lowest rating that belongs to each Depth. */
export const DEPTH_FLOORS = [
  { depth: 1, floor: 0 },
  { depth: 2, floor: 1000 },
  { depth: 3, floor: 2000 },
  { depth: 4, floor: 4000 },
  { depth: 5, floor: 6000 },
];

export const heroName = (id) => HEROES[id] ?? `Nightfarer #${id}`;

export const nightlord = (id) =>
  NIGHTLORDS[id] ?? { expedition: `Expedition #${id}`, name: 'Unknown Nightlord' };

/** The map's variants. Everything but Limveld itself is a Shifting Earth event. */
export const MAP_NAMES = ['Limveld', 'Mountaintop', 'The Crater', 'Rotted Woods', 'The Great Hollow', 'Noklateo, the Shrouded City'];

/** A relic as somebody wore it. Most have effects of their own, so the name alone does not say which one it is. */
export function relic({ id, effectIds, curseIds }) {
  const [name, icon] = names.relics[id] ?? [`Relic #${id}`, null];
  const describe = (effect) => names.effects[effect] ?? `Effect #${effect}`;
  return { key: [id, ...effectIds, ...curseIds].join('-'), name, icon, effects: effectIds.map(describe), curses: curseIds.map(describe) };
}

export const mapName = (id) => MAP_NAMES[id] ?? `Map #${id}`;

/** Nightlords that have no Everdark version. */
export const WITHOUT_EVERDARK = new Set([7, 9]);

/** Every upgrade raises a weapon by one step. Red ones, which the game calls unique, stand outside the scale. */
const RARITIES = ['common', 'uncommon', 'rare', 'legendary'];
const RED = 'unique';

/**
 * Weapon IDs end in the number of upgrades, which has no name of its own:
 * 41750002 is Ironeye's Bow upgraded twice, so a common weapon made rare.
 * `baseline` is the rarity the weapon has before any upgrade.
 */
export function weapon(id, red = false) {
  const upgrades = id % 100;
  const [name, icon, step] = names.weapons[id - upgrades] ?? [`Weapon #${id}`, null, NaN];
  return {
    name,
    icon,
    type: weaponClass(id),
    baseline: RARITIES[step] ?? null,
    rarity: red ? RED : (RARITIES[step + upgrades] ?? null),
  };
}

export function talisman(id) {
  const [name, icon] = names.talismans[id] ?? [`Talisman #${id}`, null];
  return { name, icon };
}

export const enemyName = (id) => names.enemies[id] ?? null;

/** One night 1 fight that the game logs under another name when it is lost. */
const SAME_FIGHT = { 'Demon in Pain': 'Demon from Below' };

export const fightName = (enemy) => SAME_FIGHT[enemy] ?? enemy;

/** The line the game's own result timeline shows for an event, or null if it shows none. */
export const eventLine = (type) => names.events[type] ?? null;

/** Null for unarmed and anything we cannot name. */
const weaponClass = (weaponId) => WEAPON_CLASSES[Math.floor(weaponId / 1_000_000)] ?? null;

export const depthForRating = (rating) => DEPTH_FLOORS.findLast(({ floor }) => rating >= floor).depth;
