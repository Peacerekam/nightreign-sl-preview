# Nightreign Hub

A place for Elden Ring: Nightreign players to show their expedition history, Deep of Night standing
and favourite Nightfarers.

Open a PC save file, see that player's profile. It is a static site: the browser reads the save itself
and keeps a copy for the next visit, and nothing is uploaded anywhere. Profiles that can be shared,
with accounts and MongoDB behind them, are the plan for later.

**Live site: <https://peacerekam.github.io/nightreign-sl-preview/>**

## Run it

Needs Node 22.15 or newer.

```
npm install
npm run dev
```

Then open <http://127.0.0.1:5173> and choose `NR0000.sl2` from `%APPDATA%\Nightreign\<your Steam ID>`.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 5173 |
| `npm run build` | Builds the site into `client/dist`, ready for any static host |
| `npm run preview` | Serves that build on port 4173 |
| `npm run deploy` | Tests, builds and publishes to GitHub Pages (the `gh-pages` branch) |
| `npm test` | Runs the tests against generated saves |
| `npm run extract-assets -- "D:\...\ELDEN RING NIGHTREIGN\Game"` | Takes icons, maps and names from your own copy of the game |
| `npm run inspect -- "C:\path\to\NR0000.sl2"` | Prints the profile as JSON |

### Icons and maps

The pictures are FromSoftware's artwork, so they are not in this repository. `extract-assets` reads
them from an installed copy of the game (Windows only, about 15 seconds, changes nothing there) and
puts them in `client/public/game`. Without them the site works and shows names only. Run it again
after a patch that adds weapons or bosses; it also refreshes `save-reader/src/gameNames.json`.

### Publishing

`npm run deploy` publishes what is on your computer, including the pictures if you have extracted them,
so run `extract-assets` first on a new machine. In the repository's settings, Pages must be set to
deploy from the `gh-pages` branch.

### After a game patch

Check that the offsets still hold with a real save:

```powershell
$env:NIGHTREIGN_SAVE = "C:\path\to\NR0000.sl2"; npm test
```

## How it fits together

```
save-reader/src/container.js   .sl2 file -> decrypted, checksum-verified entries
save-reader/src/profile.js     entries   -> plain data
save-reader/src/details.js     entry 12  -> route, circles, markers and events of each run
save-reader/src/gameData.js    IDs       -> names and icon numbers
save-reader/src/timeline.js    events    -> readable timeline
save-reader/src/stats.js       plain data -> the profile the site shows
client/src                     React (Vite)
client/src/savedGame.js        keeps the opened save in the browser (IndexedDB)
tools/game-assets              reads names, icons and maps out of the game's archives
```

`save-reader` only uses web standards, so a server can use the same package later. The Express API
that did this job at first is in the history, under the tag `express-server`.

[docs/save-format.md](docs/save-format.md) describes the format, how each field was verified, and
what is still unknown.

## Worth knowing before profiles can be shared

- **The save holds only the last 100 expeditions in detail.** Lifetime totals survive, but win rates
  per Nightlord cover those 100. Run numbers are stable, so storing runs by player and run number
  would build a longer history with every save.
- **Saves can be edited.** The checksum catches corruption, not cheating, so a leaderboard would need
  to treat numbers as self-reported.
- **Saves name other people.** Each run lists teammates by name, and the file holds the owner's Steam
  ID. The save reader leaves the Steam ID out; shared profiles should probably hide teammates too,
  unless they have joined.
- **The artwork belongs to FromSoftware.** Fan sites commonly show it, but that is tolerance, not a
  licence.
