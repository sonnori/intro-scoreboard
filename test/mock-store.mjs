import { createServer } from 'node:http';

export function startMock(store = new Map()) {
  const bytes = { in: 0, out: 0 };
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    bytes.in += raw.length;
    const [cmd, ...args] = JSON.parse(raw);
    let result = null;
    switch (cmd.toUpperCase()) {
      case 'GET': result = store.has(args[0]) ? store.get(args[0]) : null; break;
      case 'SET': store.set(args[0], args[1]); result = 'OK'; break;
      case 'MSET':
        for (let i = 0; i < args.length; i += 2) store.set(args[i], args[i + 1]);
        result = 'OK'; break;
      case 'MGET': result = args.map((k) => (store.has(k) ? store.get(k) : null)); break;
      case 'DEL': for (const k of args) store.delete(k); result = args.length; break;
      case 'INCR': {
        const n = Number(store.get(args[0]) || 0) + 1;
        store.set(args[0], String(n)); result = n; break;
      }
      case 'DBSIZE': result = store.size; break;
      default: result = null;
    }
    const out = JSON.stringify({ result });
    bytes.out += out.length;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(out);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () =>
      resolve({ url: `http://127.0.0.1:${server.address().port}`, store, bytes, server })
    );
  });
}

/** Stand-in for a Vercel req/res pair. */
export function fakeReqRes(method = 'GET', cookie = '') {
  let payload = null, code = 0;
  const req = { method, headers: { cookie }, body: null };
  const res = { writeHead(s) { code = s; return this; }, end(b) { payload = b; } };
  return { req, res, result: () => ({ status: code, data: JSON.parse(payload) }) };
}
