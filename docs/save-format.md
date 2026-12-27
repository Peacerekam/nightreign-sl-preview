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
| 12 | `RSLT`: one compressed (DCX/zlib) detail file per logged expedition. **Not decoded yet** |

## Entry 0: lifetime statistics

Offsets are relative to the character's name (UTF-16), because the inventory before it varies in length.

| Offset | Type | Meaning |
|---|---|---|
| `0x104` | u32 | Deep of Night rating |
| `0xDBB5` / `0xDBB9` | u32 | Expeditions / victories |
| `0xDBC5` / `0xDBC9` | u32 | Current / best win streak |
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
| `0x30` | 5 x u32 | Party totals, meaning **not confirmed** |
| `0x44` | u8 | Depth the match was played at |
| `0x58` | 3 x `0x250` | Players, save owner first |
| `0x748` / `0x749` | u8 / u16 | Depth / rating before |
| `0x74C` / `0x74D` | u8 / u16 | Depth / rating after |

Player block: name `0x04`, Nightfarer ID `0x26` (u16), level `0x28`, runes `0x30`, five
**unconfirmed** counters from `0x34`, and six weapons from `0x48` (`0x50` apart, ID first).
Weapon ID / 1 000 000 is the weapon class, numbered as in Elden Ring.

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
- **Nightlord IDs 8 and 9 (DLC):** told apart by 8 having an Everdark version and 9 not having one.
  This is the least directly proven part.
- **Local time:** run start + duration lands just before the file's own modified time in local time,
  and would be after it in UTC.

## After a game patch

Run the consistency test against a fresh save (see the README). It fails if the offsets have moved.
