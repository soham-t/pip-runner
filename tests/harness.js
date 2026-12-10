const tests = [];

export function test(name, fn) { tests.push({ name, fn }); }

export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new Error(msg);
}

export function eq(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg ? `${msg}: ` : ''}expected ${e}, got ${a}`);
}

export async function run(report) {
  let pass = 0;
  let fail = 0;
  for (const t of tests) {
    try { await t.fn(); pass++; report({ name: t.name, ok: true }); }
    catch (error) { fail++; report({ name: t.name, ok: false, error }); }
  }
  return { pass, fail };
}
