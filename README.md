# <img src="static/icon.png" width="40" alt=""> Bonkwise

An overlay for Megabonk. It shows Take, Okay or Weak beside each level-up, shrine reward, item offer and shop item, and tells you when Refresh, Banish or Skip is the better move. At a microwave it picks the item worth cloning. While you play, a small panel under the game's goal says what to focus on: a chest you can afford, the boss portal when time runs short, or what your build needs. Between runs in the menus, a panel in the top-right shows what to buy next, which quests you're closest to finishing, and what to unlock next. It looks at the game's window, reads the offers, your build and your local save, and works out what helps most. It isn't a mod and doesn't change the game.

![Take, Okay and Weak badges beside three upgrades in Megabonk](screenshot.jpg)

## Install

| System                | How                                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows 10/11         | Download the `.exe` from [Releases](../../releases) and run it. It isn't signed, so Windows will warn you the first time.                                                                      |
| Linux, X11 or Wayland | Download the `.AppImage` from [Releases](../../releases), make it executable and run it. It needs FUSE 2 (`libfuse2` on Ubuntu and Debian). On Wayland, XWayland has to be on (it usually is). |
| NixOS                 | `nix run github:fstabber/bonkwise`                                                                                                                                                             |

Then play. The badges appear when an offer screen opens and go away with it.

The advice is a good guess, not a guarantee. It compares what each offer adds to your build right now, partly with estimates, and it can't see the enemies or how you play.

- **Tray icon & hotkey:** starts in **Auto** mode (detects whether you're doing fine, taking heavy damage, or killing slowly from your HUD) and shows the current state in the overlay. Press **`F8`** anytime to cycle modes (`Auto`, "Doing fine", "I keep dying", "Enemies won't die"), or change it from the tray menu along with hiding the focus or quests & unlocks panel. No tray? Start it again with `--mode=auto`, `--mode=hurt`, `--mode=slow`, `--mode=fine`, `--focus=off`, `--focus=on`, `--progress=off`, `--progress=on` or `--quit`.
- **Megabonk's folder:** it reads the icons and letters from your copy of the game, so Megabonk has to be installed. It looks through your Steam libraries and asks for the folder if it can't find it. You can also start it once with `--game=<folder>`.
- **Game settings:** English, a 16:9 screen, 1920x1080 or larger, full screen or borderless. On Windows use borderless if no badges appear.
- **Privacy:** it only looks while Megabonk is the window you're using. Pictures stay in memory and nothing is sent anywhere. Only the current run is saved, as text.

## Work on it

Needs Node.js 24. Written in TypeScript, checked by Oxlint and formatted by Oxfmt.

```
npm install
npm start            # run it
npm test             # advice, and reading a stand-in for the game
npm run lint         # check the types, the rules and the format
npm run format       # fix the format
npm run build        # make the .exe or .AppImage in dist/
```

Every push to `main` and every pull request is checked, tested and built on Windows and Linux. Pushing a tag like `v1.0.0` puts the finished downloads on the Releases page, so built files never go in the repository.

| Path                              | What it does                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/core`                        | Gets the icons and letters from the game's files, reads a picture of the game and rates the offers. The same on every system |
| `src/platform`                    | Finds the game's window and copies its pixels: one file for Windows, one for Linux                                           |
| `src/watcher.ts`                  | Checks for an offer screen and asks `core` about it                                                                          |
| `src/main.ts`, `src/ui`, `static` | The badge window and the tray icon                                                                                           |
| `tools/icon.ts`                   | Draws the app's icon                                                                                                         |
| `tools/simulate.ts`               | Plays random runs with different rules and compares them; use it before changing how offers are rated                        |
| `test/fake.ts`                    | Makes the stand-in: the same kind of files and screens, with made-up icons and a free font                                   |

Apart from the screenshot above, none of Megabonk's art is in this repository or in the downloads. Tests on real pictures of the game run only if you have the game and put your own pictures in `test/fixtures`; Git ignores that folder.

Bonkwise is a fan project. It isn't made or endorsed by the makers of Megabonk, and the game's art in the screenshot is theirs.

## License

Copyright (C) 2026 Szymon. Bonkwise is free software under the [GNU General Public License, version 3](LICENSE). You may use, change and share it. If you share it or something built from it, you have to share the source code under the same license.
