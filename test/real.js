'use strict';
// Tests on the real game: pictures of it in test/fixtures, and its icons and letters from your own copy.
// Neither may be in this repository, so without them these tests are skipped. fake.test.js covers the same steps with a stand-in.
const test = require('node:test'), fs = require('fs'), path = require('path');
const { findGame, loadGame } = require('../src/core/assets.js'), { learn } = require('../src/core/reader.js');
const folder = findGame(), pictures = fs.existsSync(path.join(__dirname, 'fixtures', 'shop.png')); if (folder) learn(loadGame(folder));
const needs = (ok, what) => (name, run) => test(name, { skip: !ok && what }, run);
module.exports = { game: needs(folder, 'needs Megabonk'), real: needs(folder && pictures, 'needs Megabonk and pictures of it') };
