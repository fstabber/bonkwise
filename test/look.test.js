'use strict';
const test = require('node:test'), assert = require('node:assert');
const { load } = require('./picture.js'), { read } = require('../src/core/reader.js');
test('no offer screen, no reading', () => { const im = load('shop'); im.d.fill(120); assert.strictEqual(read(im), null); });
