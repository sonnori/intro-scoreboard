/**
 * Run the serverless API on this machine, against a throwaway store.
 *
 * `vercel dev` would do this, but it needs the CLI and a linked project, and
 * it talks to the real database. This serves the built site and routes /api to
 * the same handler Vercel runs, backed by an in-memory stand-in for Upstash —
 * so the new screens can be driven and photographed without a password and
 * without touching anything a shoot depends on.
 *
 *   npm run dev:api        then open http://localhost:4455/boards.html
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createHmac } from 'node:crypto';

const PORT = 4455;
const DIST = new URL('../dist/', import.meta.url).pathname;
const PASSWORD = 'dev';

// ── a tiny Upstash REST stand-in ───────────────────────────────────────────
const store = new Map();
const fake = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const [cmd, ...args] = JSON.parse(Buffer.concat(chunks).toString());
  let result = null;
  switch (cmd.toUpperCase()) {
    case 'GET': result = store.get(args[0]) ?? null; break;
    case 'SET': store.set(args[0], args[1]); result = 'OK'; break;
    case 'MSET': for (let i = 0; i < args.length; i += 2) store.set(args[i], args[i + 1]); result = 'OK'; break;
    case 'MGET': result = args.map((k) => store.get(k) ?? null); break;
    case 'DEL': for (const k of args) store.delete(k); result = args.length; break;
    case 'INCR': { const n = Number(store.get(args[0]) || 0) + 1; store.set(args[0], String(n)); result = n; break; }
    case 'DBSIZE': result = store.size; break;
  }
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ result }));
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));

process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${fake.address().port}`;
process.env.UPSTASH_REDIS_REST_TOKEN = 'dev';
process.env.SCOREBOARD_PASSWORD = PASSWORD;

const { default: api } = await import('../api/index.mjs');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');

  if (pathname.startsWith('/api')) {
    try {
      return await api(req, res);
    } catch (err) {
      return res.writeHead(500).end(String(err));
    }
  }

  // `normalize` keeps a crafted path from walking out of dist/.
  const rel = normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
  try {
    const file = await readFile(join(DIST, rel));
    res.writeHead(200, { 'content-type': TYPES[extname(rel)] || 'application/octet-stream' }).end(file);
  } catch {
    const spa = await readFile(join(DIST, 'index.html')).catch(() => null);
    if (spa) res.writeHead(200, { 'content-type': TYPES['.html'] }).end(spa);
    else res.writeHead(404).end('ไม่พบไฟล์ — รัน npm run build ก่อน');
  }
}).listen(PORT, () => {
  const token = createHmac('sha256', `scoreboard:${PASSWORD}`).update('control').digest('hex');
  console.log(`เปิดที่  http://localhost:${PORT}/boards.html`);
  console.log(`รหัส     ${PASSWORD}  (ของทิ้ง ใช้เฉพาะเครื่องนี้)`);
  console.log(`cookie   sb_control=${token}`);
});
