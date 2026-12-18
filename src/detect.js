'use strict';
// Reconnaît le jeu lancé d'après la liste des programmes ouverts (tasklist de Windows).
// Rien n'est lu dans le jeu : seulement le nom des programmes, comme le Gestionnaire des tâches.
const { execFile } = require('child_process');

// rank : un jeu en cours (2) passe avant un lanceur ou un client ouvert à côté (1).
// path : vérifié par le chemin du programme quand deux jeux partagent le même nom d'exécutable (PoE 1 et PoE 2).
const KNOWN = [
  { id: 'poe2', name: 'Path of Exile 2', exe: /^PathOfExile(Steam|_x64Steam|_x64|_x64EGS|EGS|_KG|_x64_KG)?\.exe$/i, path: /path of exile 2/i, rank: 2 },
  { id: 'lol', name: 'League of Legends', exe: /^League of Legends\.exe$/i, rank: 2 },
  { id: 'lol', name: 'League of Legends', exe: /^LeagueClientUx\.exe$/i, rank: 1 },
];

const run = (cmd, args, timeout = 8000) => new Promise((resolve) => {
  execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 }, (err, out) => resolve(err ? '' : String(out || '')));
});

const paths = new Map(); // pid -> chemin du programme (demandé une seule fois par processus)
async function exePath(pid) {
  if (paths.has(pid)) return paths.get(pid);
  const out = (await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue).Path`])).trim();
  paths.set(pid, out);
  if (paths.size > 50) paths.delete(paths.keys().next().value);
  return out;
}

function parseTasklist(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^"([^"]+)","(\d+)"/.exec(line);
    if (m) out.push({ exe: m[1], pid: Number(m[2]) });
  }
  return out;
}

// Le jeu reconnu le plus important, ou null.
async function scan() {
  if (process.platform !== 'win32') return null;
  const procs = parseTasklist(await run('tasklist', ['/FO', 'CSV', '/NH']));
  let best = null;
  for (const k of KNOWN) {
    if (best && best.rank >= k.rank) continue;
    for (const p of procs) {
      if (!k.exe.test(p.exe)) continue;
      if (k.path && !k.path.test(await exePath(p.pid))) continue;
      best = { id: k.id, name: k.name, rank: k.rank, exe: p.exe, pid: p.pid };
      break;
    }
  }
  return best;
}

module.exports = { scan, parseTasklist, KNOWN };
