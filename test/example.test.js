const { test } = require('node:test');
const assert = require('node:assert/strict');
const { add } = require('../example');

test('add(1, 2) 应返回 3', () => {
  assert.strictEqual(add(1, 2), 3);
});
