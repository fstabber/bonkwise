# Megabonk overlay

Shows Take / Okay / Skip beside each upgrade, shrine reward and shop item. It reads the screen; it doesn't touch the game.

![Overlay on a shop screen](preview.png)

Needs Linux with Hyprland, [Quickshell](https://quickshell.org), `grim` and Node.js. Megabonk has to run fullscreen on a 16:9 monitor with the game in English.

- `./megabonk-overlay` starts it, `./megabonk-overlay stop` ends it. It stays hidden until an offer screen opens.
- `./megabonk-overlay hurt` favours survival, `slow` favours damage, `fine` is the default.
- It only captures while Megabonk is the visible fullscreen window. Captures stay in memory. The current run is kept in `~/.local/state/megabonk-overlay.json`.

| File | What it does |
| --- | --- |
| `daemon.js` | Watches for the offer panel, prints advice as JSON |
| `reader.js` | Reads names, numbers and icons from a screenshot |
| `advisor.js` | Keeps track of the run and rates the offers |
| `engine.js` | Game data and scoring |
| `shell.qml` | Draws the badges (Quickshell) |
| `data.json`, `alagard.ttf` | Icons and letters taken from your own game install. Keep the repo private while these are in it. |
| `tools/build-data.py` | Rebuilds those two after a game update (needs UnityPy and Pillow) |

Test on a saved PPM screenshot: `node daemon.js --image shot.ppm`
