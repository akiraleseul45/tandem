'use strict';
// Pont local entre Claude Code et les outils de jeu de Tandem.
// Claude Code lance src/mcp-server.js (un petit serveur MCP) qui transmet chaque appel d'outil ici,
// sur 127.0.0.1 seulement, avec un jeton tiré au hasard à chaque démarrage de Tandem.
const http = require('http');
const crypto = require('crypto');
const path = require('path');

function startBridge({ list, call, onCall = () => {} }) {
  const token = crypto.randomBytes(18).toString('hex');
  const server = http.createServer((req, res) => {
    const json = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
    if (req.headers['x-tandem'] !== token) return json(403, { error: 'refusé' });
    if (req.method === 'GET' && req.url === '/tools') {
      return json(200, list().map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema })));
    }
    if (req.method === 'POST' && req.url === '/call') {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (d) => { body += d; if (body.length > 1e5) req.destroy(); });
      req.on('end', async () => {
        let q;
        try { q = JSON.parse(body); } catch { return json(400, { text: 'Requête illisible.', isError: true }); }
        onCall(q.name);
        try { json(200, await call(q.name, q.arguments || {})); } catch (err) { json(200, { text: `Échec : ${err.message}`, isError: true }); }
      });
      return undefined;
    }
    return json(404, { error: 'inconnu' });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({
      port: server.address().port,
      token,
      close: () => server.close(),
      // Configuration MCP passée à Claude Code (--mcp-config).
      mcpConfig() {
        return { mcpServers: { tandem: {
          type: 'stdio',
          command: process.execPath,
          args: [path.join(__dirname, 'mcp-server.js')],
          env: { ELECTRON_RUN_AS_NODE: '1', TANDEM_BRIDGE: `http://127.0.0.1:${server.address().port}`, TANDEM_TOKEN: token },
        } } };
      },
    }));
  });
}

module.exports = { startBridge };
