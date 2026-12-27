import { useState } from 'react';

/** Relative to the page, so the site works from any folder, such as username.github.io/nightreign-hub/. */
export const gamePicture = (path) => `${import.meta.env.BASE_URL}game/${path}.webp`;

/**
 * A picture taken from the game by `npm run extract-assets`. It always sits next
 * to the name it stands for, so it is decorative, and it simply goes away when
 * the pictures have not been extracted.
 */
export default function GameIcon({ path, size = 32, className = '' }) {
  const [missing, setMissing] = useState(false);
  if (!path || missing) return null;
  return (
    <img
      className={`game-icon ${className}`}
      src={gamePicture(path)}
      width={size}
      height={size}
      alt=""
      loading="lazy"
      onError={() => setMissing(true)}
    />
  );
}

export const NightlordIcon = ({ id, everdark = false, size = 40 }) => (
  <GameIcon key={`${id}-${everdark}`} path={`nightlords/${id}${everdark ? '-everdark' : ''}`} size={size} />
);

export const HeroIcon = ({ id, size = 28 }) => <GameIcon key={id} path={`nightfarers/${id}-crest`} size={size} />;

export const HeroPortrait = ({ id, size = 96 }) => <GameIcon key={id} path={`nightfarers/${id}`} size={size} />;

/** The tile behind a weapon has the colour of its rarity, as in the game. Any but a common baseline is written beside it too. */
export const WeaponIcon = ({ icon, rarity, size = 36 }) => (
  <GameIcon key={icon} path={icon && `weapons/${icon}`} size={size} className={`slot ${rarity ? `rarity-${rarity}` : ''}`} />
);

export const RelicIcon = ({ icon, size = 40 }) => (
  <GameIcon key={icon} path={icon && `relics/${icon}`} size={size} className="slot" />
);

export const TalismanIcon = ({ icon, size = 36 }) => (
  <GameIcon key={icon} path={icon && `talismans/${icon}`} size={size} className="slot" />
);
