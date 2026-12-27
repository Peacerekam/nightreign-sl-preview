# Nightreign save format (what this project reads)

PC saves live at `%APPDATA%\Nightreign\<SteamID64>\NR0000.sl2`.

Container layout and AES key are common knowledge among save tools (for example
[Elden-Ring-Nightreign-Save-Editor](https://github.com/alfizari/Elden-Ring-Nightreign-Save-Editor)).
The statistics and expedition log below were worked out for this project by comparing nine
snapshots of one player's save (207 to 316 expeditions). All numbers are little-endian.

## Container

`BND4` archive with 14 entries. Entry headers start at `0x40`, `0x20` bytes each: size at `+0x08`
(u64), offset at `+0x10` (u32). Each entry is `[16-byte IV][AES-128-CBC data]`. The plaintext ends
with an MD5 of bytes `4 .. length-28`, then 12 bytes of padding.

| Entry | Contents |
|---|---|
| 0 | The character: inventory, relics, lifetime statistics |
| 10 | Menu profile: Steam ID (`0x08`), character name (`0x1962`), expedition log (`RSCL`) |
| 12 | `RSLT`: one compressed detail file per logged expedition, with route and event log |

## Entry 0: lifetime statistics

Offsets are relative to the character's name (UTF-16), because the inventory before it varies in length.

| Offset | Type | Meaning |
|---|---|---|
| `0x104` | u32 | Deep of Night rating |
| `0xDBB5` / `0xDBB9` | u32 | Expeditions / victories |
| `0xDBBD` / `0xDBC1` | u32 | Current / best win streak in normal expeditions |
| `0xDBC5` / `0xDBC9` | u32 | Current / best win streak in Deep of Night |
| `0xDBD1` / `0xDBD5` | u32 | Highest Depth / highest rating |
| `0x2A77D` | table | Per Nightfarer (IDs 1-10): expeditions, victories |
| `0x2B939` | table | Per Nightlord (IDs 0-9): victories, Everdark victories |

A table is `[u32 tag][u32 1024][u32 rows]`, then 12-byte rows of `[u8 id][3 other bytes][u32][u32]`.

## Entry 10: expedition log

Find `RSCL`; 100 records of `0x750` bytes start `0x1C` after it. It is a ring buffer, so sort by run
number. Pinned runs are never overwritten, which is why very old ones can still be there.

| Offset | Type | Meaning |
|---|---|---|
| `0x04` | u32 | Run number (0 = unused slot) |
| `0x08` | u64 | Start time: FILETIME of the player's **local** clock |
| `0x10` | u32 | Duration in ms |
| `0x18` | u32 | 1 = pinned |
| `0x28` | u8 | Ended in: 0 day 1, 1 night 1 boss, 2 day 2, 3 night 2 boss, 4 Nightlord |
| `0x2C` | u8 | 1 = victory |
| `0x2D` | u8 | 2 = Deep of Night (0 and 1 are normal; 1 only appears with Night Aspect) |
| `0x2E` | u8 | Nightlord ID |
| `0x2F` | u8 | 1 = Everdark |
| `0x30` | 5 x u32 | Party totals: enemies felled, great enemies felled, treasure, graces, rescues |
| `0x44` | u8 | Depth the match was played at |
| `0x58` | 3 x `0x250` | Players, save owner first |
| `0x748` / `0x749` | u8 / u16 | Depth / rating before |
| `0x74C` / `0x74D` | u8 / u16 | Depth / rating after |

Player block: seat `0x00` (1-3, how events refer to the player), name `0x04`, Nightfarer ID `0x26`
(u16), level `0x28`, flask charges `0x2C`, runes `0x30`, five **unidentified** counters from `0x34`,
six weapons from `0x48` (`0x50` apart, ID first) and two talismans at `0x228` (ID in the low 28 bits).
Weapon ID / 1 000 000 is the weapon class, numbered as in Elden Ring. The last two digits are the
upgrade level: 41750002 is weapon 41750000 at +2.

A weapon's rarity is its base rarity (`rarity` in the game's `EquipParamWeapon`: 0 common, 1 uncommon,
2 rare, 3 legendary) plus the upgrade level. Byte `0x1E` of the weapon slot is 3 for the red armaments
of Deep of Night, which the game calls "unique"; their ID is that of the rare version. The value 2
marks an ordinary armament with a demerit.

## Entry 12: details of each expedition

Slots of `0x8C04` bytes start at `0x14`: `[u32 size][DCX file]`, zlib inside. Unpacked, in order:

| Part | Layout |
|---|---|
| Header | u32 version, u32 run number, u8 circle count |
| Night's circles | 22 bytes: u8 day, u8 stage, f32 radius, f32 x, f32 y, u32 from ms, u32 to ms |
| Map | u32 layout seed, u8 map: 0 Limveld, 1 Mountaintop, 2 Crater, 3 Rotted Woods, 4 Great Hollow, 5 Noklateo |
| Markers | u16 count, then 12 bytes: u32 ID, u8 kind, 3 bytes, u16 time, u16 time. Kind 0: y and x packed in 12 bits each. Kind 2: the marker's icon changes to the number in the last two of the 3 bytes |
| Marker icons | u16 count, then 10 bytes: u32 marker ID, u16 icon, u16 flags, u16 affinity icon |
| Routes | Three lists, save owner first, others in player order: u16 count, then u32 ms and u32 position (x in the top 12 bits, y in the next 12). 0 means no position |
| Events | u16 count, then 25 bytes: u32 ms, u32 type, u8 subject kind, u32 subject ID, f32 x, f32 y, i32 slot |
| Weapons | u16 count, then 80 bytes each. Not read, the expedition log has them |
| Names | u16 count, then 42 bytes each: u64 Steam ID, 17 UTF-16 characters |
| Relics | For each of the three players: u16 power count, u16 effect count, u32 per power, u32 per effect, u8 per effect, then six relics |

The last three parts are in files of version 9. Runs from the game's first months have version 8, which
ends differently and has no relics. A relic is 28 bytes: u32 ID with the top bit set, three u32 effects,
three u32 curses, with `0xFFFFFFFF` for none. Names are in the game's `AntiqueName` and `AttachEffectName`;
effects without a name of their own use another one's, given at `0x1C` of `AttachEffectParam`.

Positions are metres from the top-left of the map picture (1536 x 1536). Packed ones are 12-bit
floats: `2^(e + 3) * (1 + m / 256) - 8`, with `e` the top 4 bits and `m` the low 8.

Event types are row IDs of the game's `UserDispLogParam` table, whose third field is the line the
in-game timeline shows. Subject kinds: 1 enemy (`NpcName`), 3 weapon, 5 player seat. The log belongs
to the save's owner: it has their deaths (5011-5013) and only the rescues they took part in
(5001 rescued by, 5005 rescued). **Teammates' deaths are not recorded.** A lost run usually ends with
9500, "Defeated by". If the owner was the last one down, the same death is also logged as 5011-5013 up
to 4,4 s earlier. Armament finds have one type per rarity: 1220 rare, 1230 legendary, 1240 unique (red),
and 1430 for the Crater's upgrade to legendary.

## Evidence

- **Victory flag:** matches the direction of the rating change in 166 of 166 Deep of Night runs.
- **Ratings:** each run starts at the rating the previous one ended on, with no gaps in 166 runs.
  Depths always match the published thresholds (1000 / 2000 / 4000 / 6000).
- **Ended in:** defeat penalties match the published extra -200 on day 1 and -100 on day 2.
- **Lifetime tables:** per-Nightfarer and per-Nightlord victories both add up to total victories.
- **Nightfarer IDs:** each one carries their signature weapon class most often (3 = bows, 6 = seals,
  7 = staves, 8 = katanas...).
- **Nightlord IDs 0-7 and Everdark:** runs on 19 June, 3 July and 7 August 2025 fall on the Everdark
  releases of Gaping Jaw, Sentient Pest and Fissure in the Fog. ID 7 is never Everdark.
- **Nightlord IDs 8 and 9 (DLC):** the game's own `NightBossMenuParam` names them Balancers and Dreglord.
- **Local time:** run start + duration lands just before the file's own modified time in local time,
  and would be after it in UTC.

- **Party totals:** between two snapshots the lifetime counters grew by 461, 52, 141, 46 and 28,
  exactly the sums over the three normal runs in between.
- **Flask charges:** 3 plus the "Added a charge to flask" events in 208 of 209 runs.
- **Rarity:** base plus upgrades gives the rarity named by the event type in all 487 "rare" and 60
  "legendary" finds of 209 runs. All 6 "specially strengthened" events come out as legendary and
  happened on the Crater map.
- **Red armaments:** all 741 slots marked 3 are otherwise rare and come from Deep of Night. The mark
  agrees with how the owner found the weapon in 624 of 640 cases; in 12 of the other 16 the
  party held several copies of it.
- **Rescue direction:** before 5001 the owner had barely moved, before 5005 the teammate had.
- **Route order:** at each rescue the teammate named is a median 3.6 m away; 10.4 m if swapped.
- **Positions:** players are inside the 40 m circle when each night closes, as the game forces them to be.
- **Relics:** all 204 version 9 files are read to their last byte, and all 3 548 relics in them have a
  name. Of the owner's 102 most recent ones, 101 are in their vault with the same effects.
- **Concealment (events 11350 and 11360):** counting +100 for each, the published rating rules give
  the exact rating change of all 107 Deep of Night victories.

## Putting saves together

Two saves of one character agree on the Steam ID, and on the start time of every run number they
share. Run numbers and start times rise together. Four saves of one player (203 to 312 lifetime
expeditions) hold 209 different runs with no gap from 113 to 316; all 191 copies of runs that appear
in more than one save are identical.

## After a game patch

Run the consistency test against a fresh save (see the README). It fails if the offsets have moved.
