// Aurora Courier hand-in program.
//
// The grader runs this file with Node 22 from the repository root. It stages
// the playable game and its screenshots into the output directory, then asks
// the vendored make.fun library to build the dossier the judge reads. Locally
// MAKEFUN_OUTPUT_DIR stands in for the grader's /output.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage one deliverable folder, replacing whatever a previous run left there.
function stageFolder(name: string): void {
  cpSync(join(repoRoot, name), join(outputDir, name), {
    recursive: true,
    force: true,
  });
}

mkdirSync(outputDir, { recursive: true });
stageFolder('game');
stageFolder('screenshots');

// Caps for this bounty: 160 KiB of source text in the dossier, at most four
// screenshots of at most 256 KiB each.
const dossierBytes = buildDossier(repoRoot, {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
});
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

console.log(`Aurora Courier handed in: game, screenshots and dossier.json (${dossierBytes.length} bytes) in ${outputDir}`);
