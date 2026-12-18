'use strict';
// Serveur MCP minimal lancé par Claude Code (stdio, une ligne JSON-RPC par message).
// Il ne fait rien lui-même : il relaie la liste des outils et chaque appel au pont local de Tandem.
const BRIDGE = process.env.TANDEM_BRIDGE;
const TOKEN = process.env.TANDEM_TOKEN;

const out = (msg) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);

async function bridge(route, body) {
  const res = await fetch(`${BRIDGE}${route}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-tandem': TOKEN, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`Tandem a répondu ${res.status}`);
  return res.json();
}

async function handle(m) {
  if (m.id === undefined || m.id === null) return; // notification : pas de réponse
  try {
    if (m.method === 'initialize') {
      return out({ id: m.id, result: { protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'tandem', version: '1.0.0' } } });
    }
    if (m.method === 'ping') return out({ id: m.id, result: {} });
    if (m.method === 'tools/list') return out({ id: m.id, result: { tools: await bridge('/tools') } });
    if (m.method === 'tools/call') {
      const r = await bridge('/call', { name: m.params && m.params.name, arguments: (m.params && m.params.arguments) || {} });
      return out({ id: m.id, result: { content: [{ type: 'text', text: String(r.text || '') }], isError: !!r.isError } });
    }
    return out({ id: m.id, error: { code: -32601, message: `Méthode inconnue : ${m.method}` } });
  } catch (err) {
    return out({ id: m.id, error: { code: -32603, message: err.message } });
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    handle(m);
  }
});
process.stdin.on('end', () => process.exit(0));
