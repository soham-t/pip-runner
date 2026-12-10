import { test, assert, eq } from './harness.js';

test('harness: eq passes on deep-equal values', () => {
  eq({ a: [1, 2] }, { a: [1, 2] });
});

test('harness: eq and assert throw on mismatch', () => {
  let threw = 0;
  try { eq(1, 2); } catch { threw++; }
  try { assert(false, 'x'); } catch { threw++; }
  assert(threw === 2, 'both should throw');
});
