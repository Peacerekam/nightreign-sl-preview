import { enemyName, eventLine, weapon } from './gameData.js';

/*
 * Turns the raw event log into lines to show. The wording is the game's own;
 * the kinds group events that mean the same to a reader.
 */

/**
 * Armament events come in one type per rarity. That is more reliable than the
 * weapon ID, which does not tell a red find from a rare one.
 */
const RARITIES = ['common', 'uncommon', 'rare', 'legendary', 'unique'];
/** First type of each kind: found, replicated, strengthened, skill changed, skill changed back. */
const ARMAMENT_EVENTS = [1200, 1300, 1400, 101000, 101100];
const RARITY_OF = new Map(
  ARMAMENT_EVENTS.flatMap((first) => RARITIES.map((rarity, i) => [first + i * 10, rarity])),
);

const KINDS = {
  phase: [9100, 9101, 9102, 9103, 9104],
  felled: [10111, 11200, 11241, 11290, 11300, 11310, 11320, 110221, 110320],
  rescuedBy: [5001],
  rescued: [5005],
  died: [5011, 5012, 5013],
  defeated: [9500, 9501],
  item: [...RARITY_OF.keys()],
  upgrade: [1500, 11250, 11251, 11260, 11270],
};
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([kind, types]) => types.map((type) => [type, kind])));

/** Deep of Night can hide things until late in the run, for a higher reward. */
export const CONCEALED_NIGHTLORD = 11350;
export const CONCEALED_MAP = 11360;
/** Where the game's wording says too little: "Unable to identify target", "Map information missing". */
const CLEARER_LINES = {
  [CONCEALED_NIGHTLORD]: 'The Nightlord is concealed',
  [CONCEALED_MAP]: 'The map is concealed',
};

/** Deaths the game logs without naming an enemy. */
const UNNAMED_CAUSES = {
  5012: 'A foe the game did not name',
  5013: 'The environment',
  9501: 'The prelude',
};

/** The bosses that end day 1 and day 2, and the Nightlord. */
const FELLED_NIGHT_BOSS = 10111;
const PHASES = ['day1', 'night1', 'day2', 'night2', 'final'];

export function describeTimeline(events, players) {
  let phase = null;
  return events.flatMap((event) => {
    const line = CLEARER_LINES[event.type] ?? eventLine(event.type);
    if (!line) return []; // Bookkeeping the game does not show either.
    const kind = KIND_OF.get(event.type) ?? 'world';
    if (kind === 'phase') phase = PHASES[event.type - KINDS.phase[0]];
    const { name, ...subject } = describeSubject(event, players);
    return {
      at: event.at,
      kind,
      phase,
      text: line.replace('<?text1?>', name ?? 'an unknown foe'),
      x: event.x,
      y: event.y,
      ...subject,
      ...(subject.weaponIcon && { rarity: RARITY_OF.get(event.type) ?? null }),
      ...(event.type in UNNAMED_CAUSES && { cause: UNNAMED_CAUSES[event.type] }),
      ...(event.type === FELLED_NIGHT_BOSS && { nightBoss: true }),
    };
  });
}

function describeSubject({ subject, subjectId }, players) {
  if (subject === 'enemy') return { name: enemyName(subjectId), enemy: enemyName(subjectId) };
  if (subject === 'weapon') {
    const { name, icon } = weapon(subjectId);
    return { name, weaponIcon: icon };
  }
  if (subject === 'player') {
    const player = players.findIndex(({ seat }) => seat === subjectId);
    return player === -1 ? { name: 'an ally' } : { name: players[player].name, player };
  }
  return {};
}
