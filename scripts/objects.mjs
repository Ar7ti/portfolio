// Packs the 3D objects for the web: meshopt geometry, WebP textures up to 1024 px, light meshes.
// Usage: npm run objects -- <dir with .glb files from art/objects.py and art/borrow.py>
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const from = process.argv[2];
if (!from) throw new Error('Give the folder with the .glb files');
const out = 'public/media/objects';
mkdirSync(out, { recursive: true });
const cli = 'node_modules/@gltf-transform/cli/bin/cli.js';

await Promise.all(
  readdirSync(from)
    .filter((f) => f.endsWith('.glb'))
    .map(async (f) => {
      const target = join(out, basename(f));
      await run(process.execPath, [
        cli,
        'optimize',
        join(from, f),
        target,
        '--compress',
        'meshopt',
        '--texture-compress',
        'webp',
        '--texture-size',
        '1024',
        '--simplify-error',
        '0.0006',
        '--palette',
        'false',
      ]);
      console.log(target, Math.round(statSync(target).size / 1024), 'KB');
    }),
);
