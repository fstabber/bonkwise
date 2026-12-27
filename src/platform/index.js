'use strict';
// Both parts offer the same functions: findGame(match), grab(game, x, y, w, h) and prepareOverlay(window id).
const parts = { win32: './windows.js', linux: './x11.js' };
if (!parts[process.platform]) throw new Error(`Megabonk doesn't run on ${process.platform}`);
module.exports = require(parts[process.platform]);
