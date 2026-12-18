'use strict';
// Performances du PC, en lecture seule : processeur, mémoire, carte graphique (nvidia-smi).
// Tandem ne s'injecte pas dans le jeu, donc pas de compteur d'images par seconde.
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');

const SMI = fs.existsSync('C:\\Windows\\System32\\nvidia-smi.exe') ? 'C:\\Windows\\System32\\nvidia-smi.exe' : 'nvidia-smi';
const FIELDS = ['name', 'utilization.gpu', 'memory.used', 'memory.total', 'temperature.gpu', 'power.draw', 'clocks.gr', 'pcie.link.gen.current', 'pcie.link.gen.max', 'pcie.link.gen.hostmax'];

function snap() {
  let idle = 0, total = 0;
  for (const c of os.cpus()) { const t = c.times; idle += t.idle; total += t.user + t.nice + t.sys + t.idle + t.irq; }
  return { idle, total };
}
let prev = snap();
let gpuCache = null, gpuAt = 0, gpuMissing = false;

function cpu() {
  const s = snap(), di = s.idle - prev.idle, dt = s.total - prev.total;
  prev = s;
  return dt > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - di / dt)))) : 0;
}

function gpu() {
  if (gpuMissing) return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile(SMI, [`--query-gpu=${FIELDS.join(',')}`, '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 4000 }, (err, out) => {
      if (err) { if (err.code === 'ENOENT') gpuMissing = true; return resolve(null); }
      const cols = String(out).trim().split(/\r?\n/)[0].split(',').map((s) => s.trim());
      const n = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
      resolve({
        name: cols[0], util: n(cols[1]), memUsed: n(cols[2]), memTotal: n(cols[3]), temp: n(cols[4]),
        power: n(cols[5]), clock: n(cols[6]), pcieGen: n(cols[7]), pcieMax: n(cols[8]), pcieHost: n(cols[9]),
      });
    });
  });
}

async function sample() {
  const c = cpu();
  if (Date.now() - gpuAt > 1200) { gpuCache = await gpu(); gpuAt = Date.now(); }
  const total = os.totalmem(), free = os.freemem();
  return {
    cpu: c,
    cpuName: (os.cpus()[0] || {}).model || '',
    ram: { used: (total - free) / 2 ** 30, total: total / 2 ** 30 },
    gpu: gpuCache,
    ts: Date.now(),
  };
}

module.exports = { sample };
