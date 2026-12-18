'use strict';
// Reconnaissance vocale locale avec whisper.cpp (whisper-server.exe), sans envoi de la voix sur internet.
// Le serveur garde le modèle en mémoire : il est lancé à la première utilisation puis réutilisé.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 8178;
let proc = null, ready = null, procKey = '';

function modelPath(settings) {
  if (!settings.whisperExe) return '';
  const root = path.dirname(path.dirname(settings.whisperExe));
  return path.join(root, 'models', `ggml-${settings.whisperModel || 'small'}.bin`);
}

function available(settings) {
  const exe = settings.whisperExe, model = modelPath(settings);
  const ok = !!exe && fs.existsSync(exe) && !!model && fs.existsSync(model);
  return { ok, exe, model, reason: ok ? '' : !exe || !fs.existsSync(exe) ? 'whisper-server.exe introuvable' : `modèle ${path.basename(model)} introuvable` };
}

async function ping() {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/`, { signal: AbortSignal.timeout(800) }); return r.ok || r.status < 500; } catch { return false; }
}

function ensureServer(settings) {
  const av = available(settings);
  if (!av.ok) return Promise.reject(new Error(`Voix indisponible : ${av.reason}.`));
  const key = `${av.exe}|${av.model}`;
  if (proc && !proc.killed && proc.exitCode === null && procKey === key && ready) return ready;
  stop();
  procKey = key;
  const threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
  proc = spawn(av.exe, [
    '-m', av.model, '-l', 'fr', '--host', '127.0.0.1', '--port', String(PORT), '-t', String(threads), '-nt', '-sns',
    '--prompt', 'Un joueur parle à son coéquipier pendant une partie de jeu vidéo.',
  ], { cwd: path.dirname(av.exe), windowsHide: true, stdio: 'ignore' });
  proc.on('exit', () => { proc = null; ready = null; });
  ready = (async () => {
    for (let i = 0; i < 120; i++) { // jusqu'à 30 s pour charger le modèle
      if (!proc) throw new Error('Le serveur de reconnaissance vocale s\'est arrêté au démarrage.');
      if (await ping()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error('Le serveur de reconnaissance vocale ne démarre pas.');
  })();
  ready.catch(() => {});
  return ready;
}

const JUNK = [
  /sous-titr(es|age).*amara/i, /sous-titrage st'? ?501/i, /merci d'avoir regardé/i, /abonnez-vous/i,
  /^\s*[\[(].*[\])]\s*$/, /^\s*\.+\s*$/, /^\s*(merci\.?)\s*$/i,
];

// hint : vocabulaire du moment (jeu, build, dernière réponse), donné à whisper pour bien écrire les noms du jeu.
async function transcribe(wav, settings, hint = '') {
  await ensureServer(settings);
  const fd = new FormData();
  fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'voix.wav');
  fd.append('response_format', 'json');
  fd.append('temperature', '0.0');
  if (hint) fd.append('prompt', String(hint).slice(-700));
  const r = await fetch(`http://127.0.0.1:${PORT}/inference`, { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Reconnaissance vocale : erreur ${r.status}.`);
  const j = await r.json();
  let text = String(j.text || '').replace(/\[[^\]]*\]|\([^)]*musique[^)]*\)/gi, ' ').replace(/\s+/g, ' ').trim();
  if (JUNK.some((re) => re.test(text))) text = '';
  return text;
}

function stop() { if (proc) { try { proc.kill(); } catch { /* déjà arrêté */ } } proc = null; ready = null; }

module.exports = { available, ensureServer, transcribe, stop };
