'use strict';
// Données de Path of Building PoE2 (licence MIT, github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) :
// l'arbre passif (position, nom et effets de chaque nœud) et le palier de chaque gemme.
// Lues sur GitHub une fois par semaine, puis gardées en mémoire.

const RAW = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src';
const WEEK = 7 * 864e5;
// niveau de gemme -> niveau de personnage demandé (tables des gemmes de Path of Building)
const GEM_REQ = [0, 1, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90];

// ---------- lecture d'une table Lua (le format des fichiers de Path of Building) ----------
function parseLua(src) {
  let i = src.indexOf('{');
  const n = src.length;
  const ws = () => {
    for (;;) {
      while (i < n && src.charCodeAt(i) <= 32) i++;
      if (src[i] === '-' && src[i + 1] === '-') { while (i < n && src[i] !== '\n') i++; continue; }
      return;
    }
  };
  const str = () => {
    const q = src[i++];
    let out = '', start = i;
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') {
        out += src.slice(start, i);
        const c = src[i + 1];
        out += c === 'n' ? '\n' : c === 't' ? '\t' : c === 'r' ? '' : c;
        i += 2; start = i;
      } else i++;
    }
    out += src.slice(start, i);
    i++;
    return out;
  };
  const word = () => { const s = i; while (i < n && /[\w.+\-]/.test(src[i])) i++; return src.slice(s, i); };
  const value = () => {
    ws();
    const c = src[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") return str();
    const w = word();
    if (w === 'true') return true;
    if (w === 'false') return false;
    if (w === 'nil') return null;
    const v = Number(w);
    if (Number.isNaN(v)) throw new Error(`Lua illisible près de ${i}`);
    return v;
  };
  const table = () => {
    i++; // {
    const keys = [], vals = [];
    let auto = 1;
    for (;;) {
      ws();
      if (src[i] === '}') { i++; break; }
      let k;
      if (src[i] === '[') {
        i++; ws();
        k = src[i] === '"' || src[i] === "'" ? str() : Number(word());
        ws(); i++; // ]
        ws(); i++; // =
      } else {
        const save = i, w = /[A-Za-z_]/.test(src[i]) ? word() : '';
        ws();
        if (w && src[i] === '=' && src[i + 1] !== '=') { i++; k = w; } else { i = save; k = auto++; }
      }
      keys.push(k); vals.push(value());
      ws();
      if (src[i] === ',' || src[i] === ';') i++;
    }
    if (keys.every((k, j) => k === j + 1)) return vals;
    const o = {};
    keys.forEach((k, j) => { o[k] = vals[j]; });
    return o;
  };
  return value();
}
const at = (t, k) => (Array.isArray(t) ? t[k - 1] : t ? t[k] : undefined); // index Lua (à partir de 1)

// ---------- l'arbre ----------
// Format compact pour le panneau : nodes { id: { x, y, t, n, s, a, g, o, an } }, edges [[a, b]], classes, starts.
// t : k = clé de voûte, n = notable, s = petit, a = attribut, j = joyau, c = départ de classe, A = départ d'ascendance.
function compactTree(t, version) {
  const radii = t.constants.orbitRadii, angles = t.constants.orbitAnglesByOrbit;
  const nodes = {}, edges = [], starts = {};
  const src = t.nodes;
  const ids = Array.isArray(src) ? src.map((_, k) => k + 1) : Object.keys(src).map(Number);
  for (const id of ids) {
    const d = at(src, id);
    if (!d || d.isOnlyImage || d.group == null) continue;
    const g = at(t.groups, d.group);
    if (!g) continue;
    const r = radii[d.orbit] || 0, an = (at(angles, d.orbit + 1) || [0])[d.orbitIndex] || 0;
    const type = d.classesStart ? 'c' : d.isAscendancyStart ? 'A' : d.isKeystone ? 'k' : d.isNotable ? 'n' : d.isJewelSocket ? 'j' : d.isAttribute ? 'a' : 's';
    const x = Math.round(g.x + r * Math.sin(an)), y = Math.round(g.y - r * Math.cos(an));
    const node = { x, y, t: type, n: d.name || '' };
    const stats = (d.stats || []).filter(Boolean);
    if (stats.length) node.s = stats;
    if (d.ascendancyName) node.a = d.ascendancyName;
    if (r) { node.g = d.group; node.o = d.orbit; node.an = +an.toFixed(4); node.gx = Math.round(g.x); node.gy = Math.round(g.y); }
    if (d.classesStart) for (const c of d.classesStart) starts[c] = id;
    nodes[id] = node;
  }
  const seen = new Set();
  for (const id of ids) {
    const d = at(src, id);
    if (!nodes[id] || !d.connections) continue;
    for (const c of d.connections) {
      const b = c.id;
      if (!nodes[b] || b === id) continue;
      const key = id < b ? `${id}-${b}` : `${b}-${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // pas de trait entre le départ d'une classe et une autre ascendance, ni de l'arbre vers l'ascendance
      if (!!nodes[id].a !== !!nodes[b].a) continue;
      edges.push([id, b]);
    }
  }
  const classes = (t.classes || []).map((c) => ({ name: c.name, asc: (c.ascendancies || []).map((a) => a.id || a.name) }));
  return { version, nodes, edges, classes, starts };
}

// ---------- les gemmes ----------
function compactGems(g) {
  const out = {};
  for (const k of Object.keys(g)) {
    const x = g[k];
    if (!x || !x.name || x.name in out) continue;
    const support = x.gemType === 'Support';
    out[x.name] = { tier: x.Tier || 0, type: x.gemType || '', support, weapon: x.weaponRequirements || '', tags: x.tagString || '' };
  }
  return out;
}

// Pour chaque nœud pris : combien de points il faut pour l'atteindre depuis le départ de la classe,
// en passant seulement par les nœuds pris (le chemin du personnage).
function costs(tree, nodes, cls) {
  const A = new Set(nodes), start = tree.starts[cls];
  const adj = new Map();
  for (const [a, b] of tree.edges) {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b); adj.get(b).push(a);
  }
  const dist = new Map();
  if (!start) return dist;
  dist.set(start, 0);
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const u = q[i];
    for (const v of adj.get(u) || []) if (A.has(v) && !dist.has(v)) { dist.set(v, dist.get(u) + 1); q.push(v); }
  }
  return dist;
}

// Points de passif à un niveau : niveau − 1, plus les points de quêtes de la campagne (estimation prudente).
const pointsAt = (lvl) => Math.max(0, lvl - 1) + Math.min(20, Math.floor(lvl / 3));

// Remet les notables des étapes du leveling au bon endroit : on garde l'ordre voulu par Sonnet (jamais plus tôt
// que l'étape qu'il a choisie), mais un notable ne passe dans une étape que si le chemin pour l'atteindre tient
// dans les points qu'on a à la fin de l'étape. Les notables du modèle oubliés vont à la fin. Modifie etapes.
function paceSteps(tree, nodes, cls, etapes) {
  if (!etapes.length) return { moved: 0 };
  const A = new Set(nodes.filter((id) => tree.nodes[id])), start = tree.starts[cls];
  const adj = new Map();
  for (const [a, b] of tree.edges) {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b); adj.get(b).push(a);
  }
  const reached = new Set(start ? [start] : []);
  const pathTo = (target) => {
    const prev = new Map(), q = [...reached], seen = new Set(q);
    for (let i = 0; i < q.length; i++) {
      const u = q[i];
      if (u === target) break;
      for (const v of adj.get(u) || []) if (!seen.has(v) && A.has(v)) { seen.add(v); prev.set(v, u); q.push(v); }
    }
    if (!seen.has(target)) return null;
    const out = [];
    for (let v = target; v != null && !reached.has(v); v = prev.get(v)) out.push(v);
    return out;
  };
  const byName = new Map();
  for (const id of A) { const n = tree.nodes[id]; if (!n.a && (n.t === 'n' || n.t === 'k')) byName.set(n.n.toLowerCase(), id); }
  const queue = [], used = new Set();
  etapes.forEach((e, i) => (e.notables || []).forEach((nm) => {
    const id = byName.get(String(nm).toLowerCase());
    if (id && !used.has(id)) { used.add(id); queue.push({ id, name: tree.nodes[id].n, from: i }); }
  }));
  const dist = costs(tree, nodes, cls);
  [...byName.values()].filter((id) => !used.has(id)).sort((a, b) => (dist.get(a) ?? 999) - (dist.get(b) ?? 999))
    .forEach((id) => queue.push({ id, name: tree.nodes[id].n, from: etapes.length - 1 }));
  const before = etapes.map((e) => (e.notables || []).join('|'));
  const out = etapes.map(() => []);
  let spent = 0;
  for (let i = 0; i < etapes.length; i++) {
    const last = i === etapes.length - 1, lvl = etapes[i].a || etapes[i].de;
    const budget = last || !lvl ? Infinity : pointsAt(lvl);
    while (queue.length && queue[0].from <= i) {
      const path = pathTo(queue[0].id);
      if (path && spent + path.length > budget) break;
      const x = queue.shift();
      if (path) { path.forEach((v) => reached.add(v)); spent += path.length; }
      out[i].push(x.name);
    }
  }
  etapes.forEach((e, i) => { e.notables = out[i]; });
  return { moved: etapes.filter((e, i) => e.notables.join('|') !== before[i]).length, spent };
}

function create({ web }) {
  const mem = new Map();
  const once = (key, fn) => {
    const hit = mem.get(key);
    if (hit && Date.now() - hit.at < WEEK) return hit.job;
    const job = fn().catch((e) => { mem.delete(key); throw e; });
    mem.set(key, { at: Date.now(), job });
    return job;
  };
  const fetchLua = async (path) => parseLua(await web.get(`${RAW}/${path}`, { as: 'html', ttl: WEEK }));

  const tree = (version = '1_0') => once(`tree:${version}`, async () => {
    if (!/^\d+_\d+$/.test(version)) throw new Error('Version d\'arbre inconnue.');
    return compactTree(await fetchLua(`TreeData/${version}/tree.lua`), version);
  });
  const gems = () => once('gems', async () => compactGems(await fetchLua('Data/Gems.lua')));

  // Niveau de personnage où une aptitude devient utilisable (palier = niveau minimum de la gemme).
  const levelFor = (gem) => (gem && !gem.support && gem.tier ? GEM_REQ[Math.min(gem.tier, 20)] || 1 : null);

  return { tree, gems, levelFor };
}

module.exports = { create, parseLua, compactTree, compactGems, costs, paceSteps, pointsAt, GEM_REQ };
