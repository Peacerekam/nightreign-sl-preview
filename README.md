# Nightreign Hub

A place for Elden Ring: Nightreign players to show their expedition history, Deep of Night standing
and favourite Nightfarers.

This is the first prototype: open one PC save file, see that player's profile. There are no accounts
and no database yet, and uploaded saves are parsed in memory and never stored.

## Run it

Needs Node 20.19 or newer.

```
npm install
npm run dev
```

Then open <http://127.0.0.1:5173> and choose `NR0000.sl2` from `%APPDATA%\Nightreign\<your Steam ID>`.

| Command | What it does |
|---|---|
| `npm run dev` | API on port 4000 (change with `API_PORT`) and the Vite dev server on 5173 |
| `npm run build` then `npm start` | Builds the client and serves everything from port 4000 |
| `npm test` | Runs the tests against generated saves |
| `npm run inspect -- "C:\path\to\NR0000.sl2"` | Prints the profile as JSON |

After a game patch, check that the offsets still hold with a real save:

```powershell
$env:NIGHTREIGN_SAVE = "C:\path\to\NR0000.sl2"; npm test
```

## How it fits together

```
server/src/save/container.js   .sl2 file -> decrypted, checksum-verified entries
server/src/save/profile.js     entries   -> plain data (all byte offsets live here)
server/src/save/gameData.js    IDs       -> Nightfarer, Nightlord and weapon class names
server/src/stats.js            plain data -> the profile JSON the site shows
server/src/app.js              POST /api/profile
client/src                     React (Vite)
```

[docs/save-format.md](docs/save-format.md) describes the format, how each field was verified, and
what is still unknown.

## Worth knowing before this becomes a public site

- **The save holds only the last 100 expeditions in detail.** Lifetime totals survive, but win rates
  per Nightlord cover those 100. Run numbers are stable, so storing runs by player and run number
  would let the site build a longer history with every upload.
- **Saves can be edited.** The checksum catches corruption, not cheating, so a leaderboard built on
  uploads would need to treat numbers as self-reported.
- **Saves name other people.** Each run lists teammates by name, and the file holds the owner's Steam
  ID. The API leaves the Steam ID out; public profiles should probably hide teammates too, unless they
  have joined.
