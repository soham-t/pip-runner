// Runs the Node tests in one file: node tests/tools/one.mjs tests/levels.test.js
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { run } from '../harness.js';

await import(pathToFileURL(resolve(process.argv[2])).href);
const { pass, fail } = await run((r) =>
  console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : `\n    ${r.error.message}`}`));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
