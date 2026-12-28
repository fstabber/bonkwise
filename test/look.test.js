'use strict';
const assert = require('node:assert');
const { real } = require('./real.js'), { load } = require('./picture.js'), { read } = require('../src/core/reader.js');
real('no offer screen, no reading', () => { const im = load('shop'); im.d.fill(120); assert.strictEqual(read(im), null); });
