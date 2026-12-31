// Serves dist/ under a project path, the way GitHub Pages does. Test use only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const base = process.env.SUBPATH ?? '/any-repo-name/';
const port = Number(process.env.PORT ?? 4179);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.startsWith(base)) {
    const file = normalize(join(root, path.slice(base.length) || 'index.html'));
    if (file.startsWith(normalize(root))) {
      try {
        const body = await readFile(file);
        res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
        return res.end(body);
      } catch { /* fall through to 404 */ }
    }
  }
  res.writeHead(404).end('Not found');
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}${base}`));
