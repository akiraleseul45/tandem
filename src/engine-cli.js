'use strict';
// Moteur « abonnement Claude » : pilote le CLI Claude Code (`claude -p`) installé sur le PC.
// Il utilise ta connexion claude.ai, donc ton abonnement, sans clé API.
// Les images (capture ou clip) partent directement dans le message, sans fichier sur le disque.
// Outils autorisés : WebSearch et WebFetch, et les outils de jeu de Tandem (op.gg, wiki, Mobalytics…)
// via un petit serveur MCP local ; rien d'autre (ni commandes, ni fichiers).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function findClaude(settings = {}) {
  const cands = [];
  if (settings.claudePath) cands.push(settings.claudePath);
  cands.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'));
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) if (dir) cands.push(path.join(dir, 'claude.exe'));
  return cands.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || '';
}

// Variables d'une éventuelle session Claude Code parente, à ne pas transmettre.
function cleanEnv() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_') || k === 'CLAUDE_AGENT_SDK_VERSION' || k.startsWith('ELECTRON_')) delete env[k];
  }
  return env;
}

const GAME_TOOL_STATUS = [
  [/lol_(build|matchup|contres)/, 'Je regarde op.gg…'],
  [/lol_(champion|objet)/, 'Je vérifie les données de Riot…'],
  [/notes_patch/, 'Je lis les notes de patch…'],
  [/_wiki/, 'Je lis le wiki…'],
  [/poe2_build/, 'Je lis Mobalytics…'],
  [/lol_partie|poe2_personnage/, 'Je regarde ta partie…'],
];
function toolStatus(name) {
  const n = String(name || '').toLowerCase();
  for (const [re, label] of GAME_TOOL_STATUS) if (re.test(n)) return label;
  if (n === 'read') return 'Je regarde ta capture…';
  if (n.includes('search')) return 'Je cherche sur le web…';
  if (n.includes('fetch')) return 'Je lis une page…';
  return 'Je réfléchis…';
}

function friendly(stderr, resultText) {
  const s = `${stderr || ''}\n${resultText || ''}`;
  if (/not logged in|please run \/login|invalid api key|authentication|oauth/i.test(s)) {
    return 'Claude Code n\'est pas connecté : ouvre un terminal, tape « claude » puis « /login ».';
  }
  if (/usage limit|rate limit|limit reached|5-hour|weekly limit/i.test(s)) return 'Limite d\'utilisation de ton abonnement Claude atteinte pour le moment.';
  if (/ENOTFOUND|ECONNREFUSED|network|fetch failed/i.test(s)) return 'Claude Code n\'arrive pas à joindre internet.';
  const line = s.split('\n').map((l) => l.trim()).filter(Boolean).pop();
  return `Claude Code a échoué${line ? ` : ${line.slice(0, 300)}` : '.'}`;
}

function runOnce({ claude, args, message, cwd, signal, onEvent }) {
  return new Promise((resolve, reject) => {
    const child = spawn(claude, args, { cwd, env: cleanEnv(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '', stderr = '', sessionId = '', result = null, sawText = false, settled = false;
    let idle = null;
    const finish = (fn, v) => { if (settled) return; settled = true; clearTimeout(idle); signal && signal.removeEventListener('abort', onAbort); fn(v); };
    const bump = () => { clearTimeout(idle); idle = setTimeout(() => { child.kill(); finish(reject, Object.assign(new Error('Claude Code ne répond plus (2 min sans rien).'), {})); }, 120000); };
    const onAbort = () => { child.kill(); finish(reject, Object.assign(new Error('Annulé.'), { cancelled: true })); };
    if (signal) { if (signal.aborted) return onAbort(); signal.addEventListener('abort', onAbort); }
    bump();

    const handle = (line) => {
      let m;
      try { m = JSON.parse(line); } catch { return; }
      if (m.type === 'system' && m.subtype === 'init') { sessionId = m.session_id || sessionId; return; }
      if (m.type === 'stream_event' && !m.parent_tool_use_id) {
        const e = m.event || {};
        if (e.type === 'message_start') { if (sawText) onEvent({ type: 'reset' }); sawText = false; }
        else if (e.type === 'content_block_start' && e.content_block && /tool_use$/.test(e.content_block.type)) onEvent({ type: 'status', text: toolStatus(e.content_block.name) });
        else if (e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta') { sawText = true; onEvent({ type: 'delta', text: e.delta.text }); }
        return;
      }
      if (m.type === 'result') result = m;
    };

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      bump();
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) handle(line); }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { stderr += d; if (stderr.length > 20000) stderr = stderr.slice(-20000); });
    child.on('error', (err) => finish(reject, new Error(`Impossible de lancer Claude Code : ${err.message}`)));
    child.on('close', (code) => {
      if (buf.trim()) handle(buf.trim());
      if (result && !result.is_error && result.subtype === 'success') {
        const u = result.usage || {};
        const contextTokens = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
        finish(resolve, { text: result.result || '', sessionId: result.session_id || sessionId, contextTokens, tokens: contextTokens + (u.output_tokens || 0) });
      } else {
        const err = new Error(friendly(stderr, result && (result.result || (result.errors || []).join(' '))));
        err.resumeFailed = /no conversation found|session.*not found|could not resume/i.test(`${stderr} ${result ? JSON.stringify(result) : ''}`);
        err.code = code;
        finish(reject, err);
      }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(`${JSON.stringify(message)}\n`, 'utf8');
  });
}

// Message utilisateur au format stream-json : légende + image pour chaque image, puis la question.
function userMessage(text, images) {
  const content = [];
  for (const im of images || []) {
    if (im.label) content.push({ type: 'text', text: im.label });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im.base64 } });
  }
  content.push({ type: 'text', text: text || '…' });
  return { type: 'user', message: { role: 'user', content } };
}

// recap : résumé des derniers échanges, ajouté seulement quand la conversation repart de zéro.
// ephemeral : rien n'est gardé sur le disque (vérifications du coach).
// mcp : configuration du serveur d'outils de Tandem (src/bridge.js), ou null.
async function run({ system, text, images = [], recap = '', settings, sessionId, ephemeral = false, mcp = null, cwd, signal, onEvent }) {
  const claude = findClaude(settings);
  if (!claude) throw new Error('Claude Code (claude.exe) est introuvable. Installe-le, ou passe sur le moteur « clé API » dans Réglages.');

  const tools = settings.webSearch ? 'WebSearch,WebFetch' : '';
  const allowed = [tools, mcp ? 'mcp__tandem' : ''].filter(Boolean).join(',');
  const base = [
    '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--restricted', '--strict-mcp-config', '--disable-slash-commands',
    ...(mcp ? ['--mcp-config', JSON.stringify(mcp)] : []),
    '--tools', tools, ...(allowed ? ['--allowedTools', allowed] : []), '--permission-prompts', 'none',
    '--system-prompt', system, '--system-prompt-snapshot', 'off',
    '--model', settings.model, '--effort', settings.effort || 'medium',
    ...(ephemeral ? ['--no-session-persistence'] : []),
  ];
  const fresh = userMessage(recap ? `${recap}\n\n${text}` : text, images);

  try {
    return await runOnce({ claude, args: sessionId ? [...base, '--resume', sessionId] : base, message: sessionId ? userMessage(text, images) : fresh, cwd, signal, onEvent });
  } catch (err) {
    if (sessionId && err.resumeFailed && !err.cancelled) { // conversation perdue : on repart d'une nouvelle
      onEvent({ type: 'reset' });
      return runOnce({ claude, args: base, message: fresh, cwd, signal, onEvent });
    }
    throw err;
  }
}

module.exports = { run, findClaude };
