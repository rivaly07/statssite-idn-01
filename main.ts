// NusaData's hand-in program. It copies the site (app/) and its four screenshots (screenshots/) from
// this directory into the output directory, then writes dossier.json beside them with the vendored
// builder, so the judge reads one file holding the first load, the source and the shots. Five pages,
// hand-drawn SVG charts.
//
// Node 22 with --experimental-strip-types runs this as-is. Its only import outside node: is
// vendor/makefun-frontend.ts, which stays byte-identical to the kit's copy: the scorer writes its own
// dossier.json and compares, so a hand-edited builder would fail that comparison.
//
// Serve the site locally with `node serve.ts` (http://localhost:8080). Outside the grader's
// container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The caps below are the reference gate's own numbers, passed through so buildDossier refuses an entry
// the scorer would refuse: a text budget for the source it carries, at most four screenshots of at most
// 256 KiB each, and app/ under 993 files and 16 MiB.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 }),
);
