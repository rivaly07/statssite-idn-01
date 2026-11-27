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

import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

type Tally = { files: number; bytes: number };

// Copies one tree into the output, visiting each directory's entries in sorted order so two runs of
// the same source lay the files down the same way. Symlinks and special files stop the run instead of
// being followed: the reference gate refuses them, and following one would pull content from outside
// the entry into the output.
function copyTree(from: string, to: string, tally: Tally): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).sort()) {
    const source = join(from, name);
    const target = join(to, name);
    const info = lstatSync(source);
    if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) {
      const kind = info.isSymbolicLink() ? 'symlink' : 'special file';
      throw new Error(`refusing ${kind}: ${relative(here, source)}`);
    }
    if (info.isDirectory()) copyTree(source, target, tally);
    else {
      copyFileSync(source, target);
      tally.files += 1;
      tally.bytes += info.size;
    }
  }
}

mkdirSync(out, { recursive: true });
const tally: Tally = { files: 0, bytes: 0 };
copyTree(join(here, 'app'), join(out, 'app'), tally);
if (existsSync(join(here, 'screenshots'))) copyTree(join(here, 'screenshots'), join(out, 'screenshots'), tally);
else mkdirSync(join(out, 'screenshots'), { recursive: true });
console.log(`${tally.files} files ${tally.bytes} bytes`);

// The caps below are the reference gate's own numbers, passed through so buildDossier refuses an entry
// the scorer would refuse: a text budget for the source it carries, at most four screenshots of at most
// 256 KiB each, and app/ under 993 files and 16 MiB.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 }),
);
