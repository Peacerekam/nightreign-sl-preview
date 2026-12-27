/** `unique` is the game's own word for the red armaments of Deep of Night. */
const RARITIES = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  legendary: 'Legendary',
  unique: 'Unique (red)',
};

const BASELINES = {
  uncommon: 'At least uncommon',
  rare: 'At least rare',
  legendary: 'Always legendary',
};

export const Rarity = ({ rarity }) => (rarity in RARITIES ? <small>{RARITIES[rarity]}</small> : null);

/** The rarity a weapon has before any upgrade. Common ones can turn into anything, so there is nothing to say. */
export const Baseline = ({ baseline }) => (baseline in BASELINES ? <small>{BASELINES[baseline]}</small> : null);
