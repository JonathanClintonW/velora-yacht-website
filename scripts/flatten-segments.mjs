/**
 * Post-build step for the static export.
 *
 * Next.js writes per-segment prefetch payloads for client-side navigation as
 * nested folders (e.g. `contact/__next.!KHNpdGUp/contact/__PAGE__.txt`), but
 * the client router requests them with dot-joined names
 * (`contact/__next.!KHNpdGUp.contact.__PAGE__.txt`). Plain static hosts serve
 * files literally, so those requests would 404 and in-app navigation would
 * fall back to empty segments. This script adds the dot-joined copies next to
 * the nested files so the export works on any static host. It is idempotent.
 */
import { copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)), 'out');
if (!existsSync(root)) {
  console.error('flatten-segments: no `out/` folder. Run `next build` first.');
  process.exit(1);
}

let copied = 0;

function filesUnder(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else out.push(full);
  }
  return out;
}

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (!statSync(full).isDirectory()) continue;
    if (entry.startsWith('__next.')) {
      // Every payload inside a segment folder gets a flat sibling in `dir`.
      for (const file of filesUnder(full)) {
        const flat = join(dir, `${entry}.${relative(full, file).split(sep).join('.')}`);
        if (!existsSync(flat)) {
          copyFileSync(file, flat);
          copied++;
        }
      }
    } else if (entry !== '_next') {
      walk(full);
    }
  }
}

walk(root);
console.log(`flatten-segments: added ${copied} flat segment payload${copied === 1 ? '' : 's'}.`);
