// Sandbox entrypoint for the predicted.gg races.
//
// The live bot (bot.mjs) runs outside the sandbox on the entrant's own
// machine against https://api.predicted.gg; make.fun scores the signed
// performance window it reads directly from predicted.gg. Inside the
// sandbox there is no network and there are no secrets, so this entrypoint
// does exactly one thing: copy the bind-by-receipt file PREDICTED.json
// (handle + resting bind order + signed receipt) to the output directory
// for the grader.

import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [
  join(here, 'PREDICTED.json'),
  '/bot/PREDICTED.json',
  join(process.cwd(), 'PREDICTED.json'),
];
const source = candidates.find((p) => existsSync(p));
if (!source) {
  console.error('PREDICTED.json not found next to the entrypoint');
  process.exit(1);
}

const outDir = process.env.OUTPUT_DIR || '/output';
try {
  mkdirSync(outDir, { recursive: true });
  copyFileSync(source, join(outDir, 'PREDICTED.json'));
  console.log(`copied ${source} to ${join(outDir, 'PREDICTED.json')}`);
} catch (err) {
  // A read-only or absent /output outside the grader is not fatal here:
  // the bind file itself is what the grader reads from the repository.
  console.log(`bind file present at ${source}; output copy skipped: ${err.message}`);
}
