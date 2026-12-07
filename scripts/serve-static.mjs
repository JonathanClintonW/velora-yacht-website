/**
 * Minimal zero-dependency static server for the exported site (`out/`).
 * Used by `npm start` and the Playwright end-to-end tests. Production hosting
 * should use any static host (Netlify, Cloudflare Pages, GitHub Pages, S3...).
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)), 'out');
const port = Number(process.env.PORT ?? 3000);
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/$/, '');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
};

if (!existsSync(root)) {
  console.error('No static export found. Run `npm run build` first.');
  process.exit(1);
}

function resolveFile(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0]);
  if (basePath && p.startsWith(basePath)) p = p.slice(basePath.length) || '/';
  const safe = normalize(p).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, safe);
  if (!file.startsWith(root)) return null;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
  // Extension-less metadata routes such as /opengraph-image.
  if (!existsSync(file)) return null;
  return file;
}

createServer((req, res) => {
  const url = req.url ?? '/';
  // Redirect directory URLs without trailing slash (trailingSlash: true).
  const pathOnly = url.split('?')[0];
  if (!extname(pathOnly) && !pathOnly.endsWith('/')) {
    const candidate = join(root, normalize(decodeURIComponent(pathOnly)));
    if (existsSync(candidate) && statSync(candidate).isDirectory()) {
      res.writeHead(308, { Location: `${pathOnly}/${url.slice(pathOnly.length)}` });
      res.end();
      return;
    }
  }
  const file = resolveFile(url);
  if (!file) {
    const notFound = join(root, '404.html');
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    if (existsSync(notFound)) createReadStream(notFound).pipe(res);
    else res.end('Not found');
    return;
  }
  const ext = extname(file);
  const immutable = file.includes(`${join('_next', 'static')}`);
  res.writeHead(200, {
    'Content-Type': TYPES[ext] ?? (ext === '' ? 'image/png' : 'application/octet-stream'),
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });
  createReadStream(file).pipe(res);
}).listen(port, () => {
  console.log(`VELORA static site on http://localhost:${port}${basePath || ''}/`);
});
