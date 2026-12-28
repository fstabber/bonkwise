# <img src="src/ui/icon.png" width="40" alt=""> Bonkwise

An overlay for Megabonk. It shows Take, Okay or Weak beside each level-up, shrine reward, item offer and shop item, and tells you when Refresh, Banish or Skip is the better move. At a microwave it picks the item worth cloning. While you play, a small panel under the game's goal says what to focus on: a chest you can afford, the boss portal when time runs short, or what your build needs. It looks at the game's window, reads the offers and your build, and works out what helps most. It isn't a mod and doesn't touch the game.

![Badges beside a shop's items](preview.png)

## Install

| System | How |
| --- | --- |
| Windows 10/11 | Download the `.exe` from [Releases](../../releases) and run it. It isn't signed, so Windows will warn you the first time. |
| Linux, X11 or Wayland | Download the `.AppImage` from [Releases](../../releases), make it executable and run it. It needs FUSE 2 (`libfuse2` on Ubuntu and Debian). On Wayland, XWayland has to be on (it usually is). |
| NixOS | `nix run git+ssh://git@github.com/fstabber/bonkwise` |

Then play. The badges appear when an offer screen opens and go away with it.

The advice is a good guess, not a guarantee. It compares what each offer adds to your build right now, partly with estimates, and it can't see the enemies or how you play.

- **Tray icon:** choose how your run is going ("I keep dying" favours survival, "Enemies won't die" favours damage), hide the focus panel, or quit. No tray? Start it again with `--mode=hurt`, `--mode=slow`, `--mode=fine`, `--focus=off`, `--focus=on` or `--quit`.
- **Game settings:** English, a 16:9 screen, 1920x1080 or larger, full screen or borderless. On Windows use borderless if no badges appear.
- **Privacy:** it only looks while Megabonk is the window you're using. Pictures stay in memory and nothing is sent anywhere. Only the current run is saved, as text.

## Work on it

Needs Node.js 24.

```
npm install
npm start            # run it
npm test             # reading and advice, on the pictures in test/fixtures
npm run build        # make the .exe or .AppImage in dist/
```

Every push to `main` and every pull request is tested and built on Windows and Linux. Pushing a tag like `v1.0.0` puts the finished downloads on the Releases page, so built files never go in the repository.

| Path | What it does |
| --- | --- |
| `src/core` | Reads a picture of the game and rates the offers. Plain JavaScript, the same everywhere |
| `src/platform` | Finds the game's window and copies its pixels: one file for Windows, one for Linux |
| `src/watcher.js` | Checks for an offer screen and asks `core` about it |
| `src/main.js`, `src/ui` | The badge window and the tray icon |
| `tools/icon.js` | Draws the app's icon |
| `tools/simulate.js` | Plays random runs with different rules and compares them; use it before changing how offers are rated |
| `tools/build-data.py` | Rebuilds the icon and letter templates from your game install after an update (needs UnityPy and Pillow) |

`src/core/data.json`, `src/ui/alagard.ttf` and the test pictures contain Megabonk's art, so keep this repository private while they are in it.
