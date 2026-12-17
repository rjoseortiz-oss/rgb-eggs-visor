import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, isAbsolute, join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import worker from './worker.mjs';

const publicRoot = await realpath(fileURLToPath(new URL('./public/', import.meta.url)));
const origin = 'http://127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
let emitterIDs = process.env.EMITTER_IDS ?? '';
if (!emitterIDs && process.platform === 'win32' && process.env.LOCALAPPDATA) {
  try {
    const source = join(process.env.LOCALAPPDATA, 'RadarHuevosCapturas', 'emitter-id.json');
    const config = JSON.parse((await readFile(source, 'utf8')).replace(/^\uFEFF/, ''));
    if (/^[a-f0-9]{32}$/.test(config.id)) emitterIDs = config.id;
  } catch { /* The demo can run without a local RGB Eggs installation. */ }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    const headers = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
    if (url.pathname.startsWith('/api/')) {
      const output = await worker.fetch(new Request(url, { method: req.method }), { EMITTER_IDS: emitterIDs });
      res.writeHead(output.status, { ...headers, ...Object.fromEntries(output.headers) });
      return res.end(Buffer.from(await output.arrayBuffer()));
    }
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, headers).end();
    const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const file = await realpath(join(publicRoot, pathname));
    const fromRoot = relative(publicRoot, file);
    const type = types[extname(file)];
    if (!fromRoot || fromRoot.startsWith('..') || isAbsolute(fromRoot) || !type || !(await stat(file)).isFile()) {
      return res.writeHead(404, headers).end();
    }
    res.writeHead(200, { ...headers, 'Content-Type': type, 'Cache-Control': 'no-cache',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'" });
    if (req.method === 'HEAD') return res.end();
    await pipeline(createReadStream(file), res);
  } catch {
    if (!res.headersSent) res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    if (!res.writableEnded) res.end('Página no disponible');
  }
});
server.listen(port, host, () => {
  console.log(`Vista de prueba: http://${host}:${port}/?demo=1`);
  console.log(`Visor en vivo: http://${host}:${port}/ (${emitterIDs ? 'emisor configurado' : 'falta configurar el emisor'})`);
});
