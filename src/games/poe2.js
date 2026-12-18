'use strict';
// Module Path of Exile 2.
// - Version actuelle et notes de patch : wiki PoE2 (poe2wiki.net, le wiki communautaire de PoE2,
//   « frère » de poewiki.net qui couvre PoE 1).
// - Ton personnage : le journal du jeu (logs/Client.txt) que PoE2 écrit lui-même sur le disque :
//   niveau, classe, zone, morts. Tandem ne fait que le lire ; rien ne touche au jeu.
// - Builds : Mobalytics (lu dans le navigateur de Tandem, car le site vérifie les visiteurs).
const fs = require('fs');
const path = require('path');
const { htmlToText, norm, clip, grep, sections } = require('./util');
const poe2db = require('./poe2db');
const ninja = require('./poeninja');
const poe2data = require('./poe2data');

// Synthèse du jeu (src/games/poe2-savoir.md) : un thème par « ## ».
const SAVOIR = (() => {
  try {
    const md = fs.readFileSync(path.join(__dirname, 'poe2-savoir.md'), 'utf8');
    return md.split(/^## /m).slice(1).map((b) => { const i = b.indexOf('\n'); return { titre: b.slice(0, i).trim(), texte: b.slice(i + 1).trim() }; });
  } catch { return []; }
})();
function savoir({ theme } = {}) {
  const list = SAVOIR.map((x) => x.titre).join(', ');
  const q = norm(theme || '');
  if (!q) return `Synthèse de Path of Exile 2 (version 1.0). Thèmes : ${list}. Demande un thème.`;
  const hit = SAVOIR.find((x) => norm(x.titre) === q) || SAVOIR.find((x) => norm(x.titre).includes(q) || q.includes(norm(x.titre)))
    || SAVOIR.map((x) => { const t = norm(x.titre), b = norm(x.texte); return { x, n: q.split(/\s+/).filter((w) => w.length > 3).reduce((acc, w) => acc + (t.includes(w) ? 20 : 0) + b.split(w).length - 1, 0) }; })
      .filter((r) => r.n).sort((a, b) => b.n - a.n).map((r) => r.x)[0];
  return hit ? `Path of Exile 2 — ${hit.titre} (synthèse Tandem, version 1.0) :\n${hit.texte}` : `Thème « ${theme} » inconnu. Thèmes : ${list}.`;
}

const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} j`; };

const WIKI = 'https://www.poe2wiki.net/w/api.php';
const MOBA = 'https://mobalytics.gg';
// Guides en français de poe2tutos.fr. Son robots.txt interdit aux assistants IA (dont Claude) de lire ses pages :
// Tandem ne les lit pas. Claude connaît seulement ses rubriques, pour y renvoyer le joueur avec le bon lien.
const TUTOS = 'https://poe2tutos.fr';
const GUIDES_FR = [
  ['débuter (campagne, ligues, filtre de butin, arbre passif, raccourcis)', '/guides-debutant'],
  ['mécaniques (dégâts, critique, défenses, altérations, gemmes, esprit…)', '/guides-des-mecaniques-de-path-of-exile-2'],
  ['craft et économie (affixes, échange, améliorer son équipement, diagnostiquer un build)', '/craft-et-economie'],
  ['fin de jeu (atlas, brèches, rituel, expédition, boss ultimes)', '/endgame'],
  ['base de données (classes et ascendances, monnaies, butin des boss, lexique)', '/base-de-donnees'],
  ['builds', '/builds'],
  ['notes de patch 1.0.0 en français', '/patch-notes/1.0.0'],
];
const H = 3600e3;
const ASCENDANCIES = ['titan', 'warbringer', 'smith of kitava', 'deadeye', 'pathfinder', 'chronomancer', 'stormweaver', 'disciple of varashta',
  'gemling legionnaire', 'witch hunter', 'tactician', 'invoker', 'martial artist', 'acolyte of chayula', 'blood mage', 'infernalist', 'lich', 'abyssal lich',
  'amazon', 'spirit walker', 'ritualist', 'shaman', 'oracle', 'knight', 'master-at-arms', 'assassin', 'infiltrator'];
const CLASSES = { warrior: 'warrior', guerrier: 'warrior', ranger: 'ranger', rodeuse: 'ranger', sorceress: 'sorceress', sorciere: 'sorceress', mercenary: 'mercenary', mercenaire: 'mercenary',
  monk: 'monk', moine: 'monk', witch: 'witch', sorciere2: 'witch', huntress: 'huntress', chasseresse: 'huntress', druid: 'druid', druide: 'druid', duelist: 'duelist', duelliste: 'duelist', shadow: 'shadow', ombre: 'shadow' };
// En français, la Sorcière (Witch) et l'Ensorceleuse (Sorceress) : PoE2 nomme la Witch « Sorcière ».
CLASSES.sorciere = 'witch'; CLASSES.ensorceleuse = 'sorceress'; CLASSES.rodeur = 'ranger';
// Noms français des compétences courantes -> noms anglais des guides (filtre de poe2_builds).
const SKILLS_FR = [['fleche de foudre', 'lightning arrow'], ['fleche paratonnerre', 'lightning rod'], ['tige de foudre', 'lightning rod'], ['bombe de givre', 'frost bomb'], ['etincelle', 'spark']];
const STOP = new Set(['build', 'builds', 'pour', 'avec', 'les', 'des', 'une', 'mon', 'guide', 'the', 'and', 'for']);
function filterWords(f) {
  let n = String(f || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const [fr, en] of SKILLS_FR) n = n.split(fr).join(en);
  n = n.split(/\s+/).map((w) => CLASSES[w] || w).join(' ');
  return n;
}

const BUILD_LIST = `(() => {
  const seen = new Set(), out = [];
  for (const a of document.querySelectorAll('a[href*="/poe-2/builds/"]')) {
    const href = (a.getAttribute('href') || '').split('#')[0];
    const t = (a.innerText || '').trim();
    if (!t || t.length < 8 || seen.has(href)) continue;
    seen.add(href);
    let card = a;
    for (let i = 0; i < 6 && card.parentElement; i++) { card = card.parentElement; if (card.innerText.length > t.length + 25) break; }
    out.push({ href, title: t.replace(/\\s+/g, ' ').slice(0, 160), info: card.innerText.replace(t, '').replace(/\\s*\\n\\s*/g, ' · ').slice(0, 200) });
  }
  return out.slice(0, 40);
})()`;
const HEADINGS = '[...document.querySelectorAll("main h2, main h3")].map((h) => ({ t: h.innerText.trim(), l: h.tagName === "H2" ? 2 : 3 })).filter((h) => h.t)';

// Coupe une page de build Mobalytics avant les commentaires.
function cutComments(text) {
  const t = String(text || '');
  const i = t.search(/\n\d+\s+Comments?\n|\nComments\n|\nCommentaires\n/);
  return i > 0 ? t.slice(0, i) : t;
}

// ---------- journal du jeu (Client.txt) ----------
function steamLibraries() {
  const roots = ['C:/Program Files (x86)/Steam'];
  try {
    const vdf = fs.readFileSync('C:/Program Files (x86)/Steam/steamapps/libraryfolders.vdf', 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) roots.push(m[1].replace(/\\\\/g, '/'));
  } catch { /* pas de Steam */ }
  return [...new Set(roots)];
}
function findLog() {
  const cands = [];
  for (const lib of steamLibraries()) cands.push(path.join(lib, 'steamapps/common/Path of Exile 2/logs/Client.txt'));
  for (const d of ['C', 'D', 'E', 'F']) {
    cands.push(`${d}:/Program Files (x86)/Grinding Gear Games/Path of Exile 2/logs/Client.txt`);
    cands.push(`${d}:/Program Files/Grinding Gear Games/Path of Exile 2/logs/Client.txt`);
    cands.push(`${d}:/Program Files/Epic Games/PathOfExile2/logs/Client.txt`);
    cands.push(`${d}:/SteamLibrary/steamapps/common/Path of Exile 2/logs/Client.txt`);
  }
  const ok = cands.filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  ok.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return ok[0] ? path.normalize(ok[0]) : '';
}

function actOf(areaId) {
  const id = String(areaId || '');
  let m;
  if ((m = /^(?:C_)?G(\d+)_/i.exec(id))) return `acte ${m[1]}`;
  if (/^Map/i.test(id)) return 'Atlas (cartes)';
  if (/hideout/i.test(id)) return 'repaire';
  return '';
}

const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`);

class LogState {
  constructor() { this.reset(); }
  reset() {
    this.me = null; this.cls = ''; this.level = 0; this.zone = ''; this.zoneAt = 0; this.areaLevel = 0; this.areaId = '';
    this.deaths = []; this.others = new Set(); this.passives = []; this.levels = new Map(); this.lastLine = 0;
    this.sess = null; // session de jeu : commence après 30 min sans rien dans le journal
  }
  session(now = Date.now()) {
    const s = this.sess;
    if (!s || !this.me) return null;
    const end = this.lastLine, minutes = Math.max(0, Math.round((end - s.start) / 60e3));
    const zones = { ...s.zones };
    if (this.zone) zones[this.zone] = (zones[this.zone] || 0) + Math.max(0, end - s.zoneAt);
    const gained = s.level ? this.level - s.level : 0;
    const top = (o, f) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 3).map(f);
    return {
      debut: s.start, fin: end, minutes, active: now - end < 10 * 60e3,
      niveaux: gained, de: s.level || this.level, a: this.level,
      parHeure: minutes >= 15 && gained > 0 ? Math.round((gained / (minutes / 60)) * 10) / 10 : null,
      morts: s.deaths, mortsZones: top(s.deathZones, ([z, n]) => ({ zone: z, n })),
      zones: top(zones, ([z, ms]) => ({ zone: z, minutes: Math.round(ms / 60e3) })),
    };
  }
  line(l) {
    const tm = /^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d)/.exec(l);
    const at = tm ? new Date(+tm[1], +tm[2] - 1, +tm[3], +tm[4], +tm[5], +tm[6]).getTime() : Date.now();
    if (!this.sess || at - this.lastLine > 30 * 60e3) this.sess = { start: at, level: this.level, deaths: 0, deathZones: {}, zones: {}, zoneAt: at };
    this.lastLine = at;
    let m;
    if ((m = /\] : (.+?) a rejoint la zone\.|\] : (.+?) has joined the area\./.exec(l))) { this.others.add(m[1] || m[2]); return; }
    if ((m = /\] : (.+?) \((.+?)\) (?:a atteint le niveau|is now level) (\d+)/.exec(l))) {
      if (this.others.has(m[1])) return;
      this.levels.set(m[1], { cls: m[2], level: +m[3], at });
      if (!this.sess.level || this.me !== m[1]) this.sess.level = +m[3] - 1;
      this.me = m[1]; this.cls = m[2]; this.level = +m[3];
      return;
    }
    if ((m = /\] : (.+?) (?:vient de mourir|has been slain)\./.exec(l))) { if (!this.others.has(m[1])) { this.deaths.push({ who: m[1], at, zone: this.zone }); if (m[1] === this.me) { this.sess.deaths++; const z = this.zone || '?'; this.sess.deathZones[z] = (this.sess.deathZones[z] || 0) + 1; } } if (this.deaths.length > 50) this.deaths.shift(); return; }
    if ((m = /Generating level (\d+) area "([^"]+)"/.exec(l))) { this.areaLevel = +m[1]; this.areaId = m[2]; return; }
    if ((m = /\[SCENE\] Set Source \[(.+?)\]/.exec(l))) { if (!/^\((null|unknown)\)$/.test(m[1]) && m[1] !== this.zone) { if (this.zone) this.sess.zones[this.zone] = (this.sess.zones[this.zone] || 0) + (at - this.sess.zoneAt); this.zone = m[1]; this.zoneAt = at; this.sess.zoneAt = at; } return; }
    if ((m = /Successfully allocated passive skill id: [^,]+, name: (.+)$/.exec(l))) { this.passives.push(m[1].trim()); if (this.passives.length > 12) this.passives.shift(); }
  }
  text({ brief = false } = {}) {
    if (!this.me && !this.zone) return '';
    const now = Date.now();
    const old = now - this.lastLine > 10 * 60e3;
    const parts = [];
    if (old) parts.push(`(D'après le journal du jeu, dernière activité il y a ${ago(now - this.lastLine)} : ce n'est peut-être plus à jour.)`);
    if (this.me) parts.push(`Personnage : ${this.me} (${this.cls}), niveau ${this.level}.`);
    if (this.zone) parts.push(`Zone : ${this.zone}${this.areaId ? ` (${[actOf(this.areaId), this.areaLevel ? `niveau de zone ${this.areaLevel}` : ''].filter(Boolean).join(', ')})` : ''}${old ? '' : `, depuis ${ago(now - this.zoneAt)}`}.`);
    const mine = this.deaths.filter((d) => d.who === this.me);
    const hour = mine.filter((d) => now - d.at < 3600e3);
    if (mine.length) parts.push(`Morts : ${hour.length} dans la dernière heure, la dernière il y a ${ago(now - mine[mine.length - 1].at)}${mine[mine.length - 1].zone ? ` (${mine[mine.length - 1].zone})` : ''}.`);
    const s = this.session(now);
    if (s && s.minutes >= 5) parts.push(`Session ${s.active ? 'en cours' : 'précédente'} : ${dur(s.minutes)}, ${s.niveaux > 0 ? `+${s.niveaux} niveau${s.niveaux > 1 ? 'x' : ''}${s.parHeure ? ` (${String(s.parHeure).replace('.', ',')} par heure)` : ''}` : 'pas de niveau gagné'}, ${s.morts} mort${s.morts > 1 ? 's' : ''}${s.mortsZones.length ? ` (${s.mortsZones.map((x) => `${x.zone} ×${x.n}`).join(', ')})` : ''}${s.zones.length ? ` ; le plus de temps : ${s.zones.map((x) => `${x.zone} ${dur(x.minutes)}`).join(', ')}` : ''}.`);
    if (!brief && this.passives.length) parts.push(`Derniers passifs pris : ${this.passives.slice(-6).join(', ')}.`);
    return parts.join(' ');
  }
}

function create(ctx) {
  const { web } = ctx;
  const cfg = () => ctx.settings();
  const st = new LogState();
  const db = poe2db.create(web);
  const nin = ninja.create(web);
  const pdata = poe2data.create({ web });
  async function meta({ ascendance = '', competence = '', arme = '', mode = 'softcore' } = {}) {
    let skill = String(competence || '').trim();
    if (skill) { const f = await db.frName(skill).catch(() => null); if (f) skill = f.en; } // poe.ninja ne connaît que les noms anglais
    const r = await nin.meta({ ascendance, competence: skill, arme, mode });
    return ninja.toText(r, { fr: (n) => db.frName(n).catch(() => null), filtre: [ascendance, arme, skill, mode !== 'softcore' ? mode : ''].filter(Boolean).join(' · ') });
  }
  // Résumé chiffré d'un build de la bibliothèque : combien le jouent, quelle part prend son ascendance, chiffres du top.
  async function metaOf({ ascendance = '', aptitude = '' } = {}) {
    const f = aptitude ? await db.frName(aptitude).catch(() => null) : null;
    const skill = f ? f.en : '';
    const asc = String(ascendance || '').toLowerCase();
    const r = await nin.meta({ competence: skill, ascendance: skill ? '' : ascendance });
    const cls = (r.s.classes || []).find((c) => asc && asc.includes(c.name.toLowerCase()));
    const top = (cls && r.top.find((c) => c.cls === cls.name)) || r.top[0] || null;
    const n = parseInt(String(r.found).replace(/,/g, ''), 10) || 0;
    const total = parseInt(String(r.league.chars).replace(/,/g, ''), 10) || 0;
    return { ligue: r.league.name, joueurs: n, partLigue: total ? Math.round((n / total) * 1000) / 10 : null, skill, asc: cls ? cls.name : '', partAsc: cls ? cls.pct : null,
      top: top && { cls: top.cls, skill: top.skill, n: top.n, lvl: top.lvl, ehp: top.ehp, dps: top.dps }, url: r.url, at: Date.now() };
  }
  // ---------- atelier de build : ce que le joueur choisit + ce que font les vrais joueurs qui ont fait ces choix ----------
  const pickAsc = (classes, base) => { const b = ninja.CLASSES.find((c) => c.en === base); return b ? (classes || []).find((c) => b.asc.includes(c.name)) : null; };
  async function skillEn(x) { const v = String(x || '').trim(); if (!v) return ''; const f = await db.frName(v).catch(() => null); return f ? f.en : v; }
  // Pour l'écran de choix : ascendances jouées, armes jouées (pour la classe), compétences jouées (classe + arme), avec leur part.
  async function forgeOptions({ classe = '', ascendance = '', arme = '', mode = 'softcore' } = {}) {
    const all = await nin.meta({ mode });
    const base = ninja.CLASSES.find((c) => c.en === classe) || ninja.baseOf(ascendance);
    const pct = (n) => { const c = (all.s.classes || []).find((x) => x.name === n); return c ? c.pct : 0; };
    const out = { ligue: all.league.name, classes: ninja.CLASSES.map((c) => ({ en: c.en, fr: c.fr, pct: Math.round((pct(c.en) + c.asc.reduce((a, n) => a + pct(n), 0)) * 10) / 10, asc: c.asc.map((n) => ({ name: n, pct: pct(n) })) })) };
    // sans ascendance choisie, la classe de base seule ne compte que les personnages non ascendés : on regarde alors la plus jouée
    let asc = ascendance;
    if (!asc && base) asc = (base.asc.map((n) => ({ n, p: pct(n) })).sort((a, b) => b.p - a.p)[0] || {}).n || base.en;
    if (asc) {
      const byClass = await nin.meta({ ascendance: asc, mode });
      out.armes = (byClass.s['WEAPON CONFIGURATION'] || []).map((w) => ({ name: w.name, fr: ninja.weaponFr(w.name), pct: w.pct }));
      out.ascendance = asc; out.trouves = byClass.found;
      const pick = arme ? await nin.meta({ ascendance: asc, arme, mode }) : byClass;
      out.competences = await Promise.all((pick.s['MAIN SKILLS'] || []).slice(0, 8).map(async (k) => { const f = await db.frName(k.name).catch(() => null); return { name: k.name, fr: f ? f.fr : k.name, pct: k.pct }; }));
      if (arme) out.trouvesArme = pick.found;
    }
    out.autresArmes = Object.entries(ninja.WEAPONS).map(([name, fr]) => ({ name, fr }));
    return out;
  }
  // ---------- arbre et paliers des gemmes (données de Path of Building) ----------
  async function treeSummary(p) {
    const t = await pdata.tree(p.treeVersion);
    const ns = p.nodes.map((id) => t.nodes[id]).filter(Boolean);
    const names = (f) => [...new Set(ns.filter(f).map((n) => n.n))];
    // notables et clés de voûte rangés par distance (en points) depuis le départ, sur le chemin du personnage
    const dist = poe2data.costs(t, p.nodes, p.cls);
    const near = p.nodes.filter((id) => t.nodes[id] && !t.nodes[id].a && (t.nodes[id].t === 'n' || t.nodes[id].t === 'k'))
      .map((id) => ({ n: t.nodes[id].n, d: dist.has(id) ? dist.get(id) : null })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
    return { keystones: names((n) => n.t === 'k' && !n.a), notables: names((n) => n.t === 'n' && !n.a), asc: names((n) => n.a && n.t === 'n'), count: ns.filter((n) => !n.a && n.t !== 'c').length,
      byDistance: near.map((x) => `${x.n} (${x.d == null ? '?' : x.d})`) };
  }
  // Armes de poe.ninja (« Spear / Buckler ») -> mots des prérequis de gemmes de Path of Building.
  const WEAPON_WORDS = { 'Two Handed Mace': 'Two Hand Mace', Mace: 'One Hand Mace', 'Two Handed Sword': 'Two Hand Sword', Sword: 'One Hand Sword', 'Two Handed Axe': 'Two Hand Axe', Axe: 'One Hand Axe', Shield: 'Shield', Buckler: 'Any Shield' };
  function weaponWords(mode) {
    const parts = String(mode || '').split(' / ').map((x) => x.trim().replace(/^Dual /, '')).filter(Boolean);
    const caster = parts.length > 0 && parts.every((x) => /^(Wand|Staff|Sceptre|Focus)$/.test(x));
    return { words: parts.map((x) => WEAPON_WORDS[x] || x), caster };
  }
  const fitsWeapon = (g, w) => {
    if (!g.weapon) return w.caster ? g.type === 'Spell' : false;
    if (w.caster) return false;
    return w.words.some((x) => g.weapon.includes(x)) || (/Any (non-Talisman )?(Melee )?Martial Weapon/.test(g.weapon) && !w.words.includes('Talisman'));
  };
  // Pour le leveling : à quel niveau chaque gemme du dossier devient utilisable, et les aptitudes de bas palier
  // jouables avec l'arme choisie (ce qu'on met en attendant).
  async function gemAvailability(names, arme, mainTags = '') {
    const all = await pdata.gems();
    const w = weaponWords(arme);
    const skillLine = (n) => { const g = all[n]; if (!g) return null; const lv = pdata.levelFor(g); return `${n} — ${g.tier ? `palier ${g.tier}, vers le niveau ${lv}` : 'sans palier : donnée par l\'arme, l\'ascendance ou un objet'}${g.weapon ? ` (${g.weapon})` : ''}`; };
    const used = [...new Set(names)].filter((n) => all[n]);
    const skills = used.filter((n) => !all[n].support).map(skillLine).filter(Boolean);
    const supports = used.filter((n) => all[n].support).map((n) => `${n} — rang ${all[n].tier || 'spécial'}`);
    const tags = String(mainTags).split(/,\s*/).filter(Boolean);
    const early = Object.entries(all)
      .filter(([n, g]) => !g.support && g.tier && g.tier <= 7 && !used.includes(n) && fitsWeapon(g, w) && ['Attack', 'Spell', 'Warcry', 'Buff', 'Minion', 'Totem', 'Mark'].includes(g.type))
      .sort((a, b) => (a[1].tier - b[1].tier) || (tags.filter((t) => b[1].tags.includes(t)).length - tags.filter((t) => a[1].tags.includes(t)).length))
      .slice(0, 24).map(([n]) => skillLine(n));
    const L = ['Disponibilité des gemmes (données de Path of Building : une aptitude de palier P se taille dans une gemme d\'aptitude brute de niveau P ou plus ; le niveau de personnage indiqué est celui que demande une gemme de ce niveau) :'];
    if (skills.length) L.push(`Aptitudes des personnages lus : ${skills.join(' ; ')}`);
    if (supports.length) L.push(`Soutiens des personnages lus (le rang demande une gemme de soutien brute du même niveau ; les rangs hauts tombent plus tard) : ${supports.join(' ; ')}`);
    if (early.length) L.push(`Autres aptitudes de palier bas jouables avec ${arme || 'cette arme'} (pour les premiers niveaux, en attendant les gemmes du build) : ${early.join(' ; ')}`);
    return L.join('\n');
  }

  // Le dossier que Sonnet reçoit pour écrire le build : choix du joueur, répartitions poe.ninja filtrées,
  // et 3 ou 4 vrais personnages lus en entier (gemmes, soutiens, stats).
  async function forgeDossier(c = {}) {
    const mode = c.mode || 'softcore';
    const skill = await skillEn(c.competence);
    let asc = c.ascendance || '';
    const base = ninja.CLASSES.find((x) => x.en === c.classe) || ninja.baseOf(asc);
    if (!asc && base) { // la meilleure ascendance de la classe pour cette arme / compétence, d'après les joueurs
      const wide = await nin.meta({ arme: c.arme, competence: skill, mode });
      asc = (pickAsc(wide.s.classes, base.en) || {}).name || (base.asc[0]);
    }
    let r = await nin.meta({ ascendance: asc, arme: c.arme, competence: skill, mode });
    const relaxed = [];
    if (!r.rows && skill) { r = await nin.meta({ ascendance: asc, arme: c.arme, mode }); relaxed.push('compétence'); }
    if (!r.rows && c.arme) { r = await nin.meta({ ascendance: asc, mode }); relaxed.push('arme'); }
    const fr = (n) => db.frName(n).catch(() => null);
    const L = [];
    const filtre = [asc, c.arme && `${ninja.weaponFr(c.arme)} (${c.arme})`, skill, mode !== 'softcore' ? mode : ''].filter(Boolean).join(' · ');
    L.push(await ninja.toText(r, { fr, filtre }));
    if (relaxed.length) L.push(`Attention : personne dans le classement ne joue exactement ce choix (${relaxed.join(' et ')} retiré${relaxed.length > 1 ? 's' : ''} du filtre pour trouver des exemples). Le build sera en partie théorique : dis-le dans le résumé.`);
    // personnages à lire : 2 de la combinaison la plus jouée, puis 1 de chacune des deux suivantes (pour les variantes)
    const combos = r.top.slice(0, 3);
    const chosen = [];
    for (const [k, cb] of combos.entries()) for (const row of r.list.filter((x) => x.cls === cb.cls && x.skill === cb.skill).slice(0, k === 0 ? 2 : 1)) chosen.push({ row, combo: k });
    const chars = [];
    for (const { row, combo } of chosen.slice(0, 4)) {
      if (!row.href) continue;
      try { const ch = await nin.character(row.href); if (ch.gems.length) chars.push({ ...ch, combo }); } catch { /* une fiche illisible : on passe */ }
    }
    for (const ch of chars) if (ch.pob && ch.pob.nodes.length) { try { ch.tree = await treeSummary(ch.pob); } catch { /* arbre indisponible */ } }
    if (chars.length) {
      L.push('Vrais personnages du classement qui correspondent, lus en entier avec leur code Path of Building (le 1 et le 2 jouent la combinaison la plus fréquente ; les suivants, d\'autres combinaisons du top, utiles pour les variantes) :');
      chars.forEach((ch, i) => L.push(ninja.characterText(ch, i)));
    }
    try {
      const names = chars.flatMap((ch) => ch.gems.flatMap((g) => [g.name, ...g.supports.map((x) => x.replace(/ \(déclencheur\)$/, ''))]));
      const all = await pdata.gems();
      const main = chars[0] && chars[0].gems[0] ? all[chars[0].gems[0].name] : null;
      L.push(await gemAvailability(names, c.arme || ((r.s['WEAPON CONFIGURATION'] || [])[0] || {}).name || '', main ? main.tags : ''));
    } catch { /* données des gemmes indisponibles */ }
    for (const t of ['Comprendre et juger un build', 'Défenses', 'Campagne et leveling']) { const x = SAVOIR.find((y) => y.titre === t); if (x) L.push(`Rappel du jeu — ${t} :\n${x.texte}`); }
    return {
      text: L.join('\n\n'), ascendance: asc, classe: base ? base.en : '', arme: c.arme || '', competence: skill, found: r.found, ligue: r.league.name, url: r.url, relaxed,
      sources: [{ titre: `poe.ninja — ${filtre || 'ligue entière'}`, url: r.url }, ...chars.map((ch) => ({ titre: `${ch.cls} niv. ${ch.lvl} — ${(ch.main[0] || {}).name || 'personnage'}`, url: ch.url }))],
      // l'arbre de chaque personnage lu, pour l'onglet Arbre (la référence est choisie par Sonnet)
      trees: chars.map((ch, i) => (ch.pob && ch.pob.nodes.length ? { perso: i + 1, label: `${ch.pob.asc || ch.cls} niv. ${ch.lvl || ch.pob.lvl || '?'} — ${(ch.main[0] || {}).name || 'personnage'}`, url: ch.url, cls: ch.pob.cls, asc: ch.pob.asc, version: ch.pob.treeVersion, nodes: ch.pob.nodes, treeUrl: ch.pob.url, code: ch.pob.code } : null)).filter(Boolean),
    };
  }
  let logPath = '', offset = 0, watching = '', version = null, verErr = '', polling = null;

  async function getVersion() {
    const j = await web.get(`${WIKI}?action=cargoquery&tables=versions&fields=versions.version,versions.release_date&order_by=versions.release_date%20DESC&format=json` /* sans limit= : interdit par le robots.txt du wiki */, { as: 'json', ttl: 3 * H });
    const t = j.cargoquery[0].title;
    version = { version: t.version, date: String(t['release date'] || '').slice(0, 10), league: version && version.version === t.version ? version.league : '' };
    if (!version.league) {
      try {
        const notes = await patchText();
        const m = /\n([^\n]{3,60}?) (?:League|Ligue)\n/.exec(notes);
        if (m) version.league = m[1].replace(/^\d+(\.\d+)*\s+/, '').trim();
      } catch { /* sans nom de ligue */ }
    }
    return version;
  }

  async function wikiText(title) {
    const j = await web.get(`${WIKI}?action=parse&page=${encodeURIComponent(title)}&prop=text&format=json&formatversion=2&redirects=1`, { as: 'json', ttl: 12 * H });
    if (j.error) throw new Error(`Page du wiki introuvable : ${title}.`);
    return htmlToText(j.parse.text).replace(/\[ ?edit ?\]|\[ edit \| edit source \]/g, '');
  }
  async function patchText() {
    const v = version ? version.version : (await getVersion()).version;
    return wikiText(`Version ${v}`);
  }

  async function patchNotes({ recherche, query } = {}) {
    const v = version || (await getVersion());
    const text = await patchText();
    const q = String(recherche || query || '').trim();
    const body = q ? grep(text, q, { max: 4000 }) || `Rien sur « ${q} » dans les notes de la version ${v.version}.` : clip(text, 5000);
    return `Notes de patch de Path of Exile 2, version ${v.version} (${v.date}), wiki PoE2 (anglais) :\n${body}\nSource : https://www.poe2wiki.net/wiki/Version_${v.version}`;
  }

  async function wiki({ recherche, query } = {}) {
    const q = String(recherche || query || '').trim();
    if (!q) throw new Error('Recherche vide.');
    const s = await web.get(`${WIKI}?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=5&format=json`, { as: 'json', ttl: 12 * H });
    const hits = (s.query && s.query.search) || [];
    if (!hits.length) throw new Error(`Rien trouvé sur le wiki PoE2 pour « ${q} ».`);
    const t = hits[0].title;
    const text = await wikiText(t);
    const focus = q.split(/\s+/).length > 1 ? grep(text, q, { max: 2500 }) : '';
    return `Wiki PoE2 (anglais), page « ${t} » :\n${focus || clip(text, 4500)}\nAutres pages : ${hits.slice(1).map((h) => h.title).join(', ')}\nSource : https://www.poe2wiki.net/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}`;
  }

  function listUrl(filtre) {
    const n = filterWords(filtre).trim();
    const asc = ASCENDANCIES.find((a) => n.includes(a));
    if (asc) return `${MOBA}/poe-2/${asc.replace(/[^a-z]+/g, '-')}-builds`;
    const cls = Object.keys(CLASSES).find((c) => n.split(/\s+/).includes(c));
    if (cls) return `${MOBA}/poe-2/${CLASSES[cls]}-builds`;
    return `${MOBA}/poe-2/builds`;
  }

  async function builds({ filtre, filter } = {}) {
    const f = String(filtre || filter || '').trim();
    const url = listUrl(await db.toEnglish(f).catch(() => f));
    const page = await web.get(url, { as: 'page', script: BUILD_LIST, minText: 800, ttl: 6 * H });
    let list = Array.isArray(page.data) ? page.data : [];
    const words = filterWords(await db.toEnglish(f).catch(() => f)).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && !url.includes(w));
    let note = '';
    if (words.length) {
      // les builds qui ont le plus de mots du filtre d'abord (« lightning arrow leveling » avant « lightning »)
      const scored = list.map((b) => ({ b, n: words.filter((w) => `${b.title} ${b.info}`.toLowerCase().includes(w)).length })).filter((x) => x.n);
      if (scored.length) list = scored.sort((a, b) => b.n - a.n).map((x) => x.b);
      else note = `Aucun build ne contient « ${words.join(' ')} » : voici les plus suivis.\n`;
    }
    if (!list.length) return `Mobalytics n'a pas renvoyé de liste lisible.\n${clip(page.text, 2500)}`;
    return `${note}Builds PoE2 sur Mobalytics${f ? ` (« ${f} »)` : ''} :\n${list.slice(0, 15).map((b, i) => `${i + 1}. ${b.title} — ${b.info} — ${MOBA}${b.href}`).join('\n')}\nSource : ${url}`;
  }

  async function buildPage(url) {
    const u = String(url || '').trim();
    if (!/^https:\/\/mobalytics\.gg\/poe-2\/builds\/[\w-]+/.test(u)) throw new Error('Il faut l\'adresse d\'un build Mobalytics PoE2 (https://mobalytics.gg/poe-2/builds/…).');
    const page = await web.get(u.split('#')[0], { as: 'page', script: HEADINGS, minText: 2000, ttl: 6 * H });
    const text = cutComments(page.text);
    const heads = (Array.isArray(page.data) ? page.data : []).filter((h) => h && h.t && text.includes(h.t));
    return { url: u, title: page.title.replace(/\s*-\s*PoE 2.*$/i, ''), text, heads };
  }

  async function build({ url, section } = {}) {
    const p = await buildPage(url);
    const sec = String(section || '').trim();
    const level = new Map(p.heads.map((h) => [h.t, h.l]));
    const outline = p.heads.map((h) => (h.l === 2 ? `\n• ${h.t}` : ` / ${h.t}`)).join('').trim();
    if (sec) {
      const all = sections(p.text, p.heads.map((h) => h.t));
      const n = norm(sec);
      const hit = all.find((s) => norm(s.head) === n) || all.find((s) => norm(s.head).includes(n) || (norm(s.head).length > 3 && n.includes(norm(s.head))));
      if (hit) {
        // une grande section (h2) emporte ses sous-sections (h3) jusqu'à la suivante
        const i = all.indexOf(hit);
        let body = hit.text;
        if (level.get(hit.head) === 2) for (let k = i + 1; k < all.length && level.get(all[k].head) !== 2 && body.length < 5000; k++) body += `\n${all[k].head}\n${all[k].text}`;
        return `${p.title} — section « ${hit.head} » :\n${clip(body, 5000)}\nSource : ${p.url}`;
      }
      return `Section « ${sec} » introuvable. Plan du guide :\n${outline}`;
    }
    const third = p.heads.filter((h) => h.l === 2)[2];
    const overview = p.text.slice(0, third ? Math.max(1500, p.text.indexOf(third.t)) : 3500);
    return `${p.title}\nPlan du guide (demande une partie avec « section ») :\n${outline}\n\n${clip(overview, 3500)}\nSource : ${p.url}`;
  }

  // ---------- journal ----------
  let found = { at: 0, path: '' };
  function readNew() {
    if (!cfg().logPath && Date.now() - found.at > 60e3) found = { at: Date.now(), path: findLog() }; // chercher le journal : une fois par minute, pas à chaque lecture
    const want = cfg().logPath || found.path;
    if (want !== logPath) { logPath = want; offset = 0; st.reset(); watching = ''; }
    if (!logPath) return;
    let size;
    try { size = fs.statSync(logPath).size; } catch { return; }
    if (size < offset) { offset = 0; st.reset(); }
    if (!offset) offset = Math.max(0, size - 400000); // au démarrage : la fin du journal suffit
    if (size === offset) return;
    const fd = fs.openSync(logPath, 'r');
    try {
      const len = Math.min(size - offset, 2e6);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, offset);
      const text = buf.toString('utf8');
      const last = text.lastIndexOf('\n');
      if (last < 0) return;
      offset += Buffer.byteLength(text.slice(0, last + 1), 'utf8');
      const before = `${st.me}|${st.level}|${st.zone}|${st.deaths.length}`;
      for (const l of text.slice(0, last).split('\n')) if (l) st.line(l.trim());
      if (`${st.me}|${st.level}|${st.zone}|${st.deaths.length}` !== before) ctx.onChange();
    } finally { fs.closeSync(fd); }
    watching = logPath;
  }

  const playing = () => !!watching && Date.now() - st.lastLine < 10 * 60e3;

  return {
    start() {
      if (polling) return;
      const tick = () => { try { if (cfg().on && cfg().live) readNew(); } catch { /* journal illisible */ } };
      tick();
      polling = setInterval(tick, 2000);
      getVersion().catch((e) => { verErr = e.message; });
    },
    stop() { clearInterval(polling); polling = null; },
    running: playing,
    async refresh() { await getVersion(); },
    status() {
      return {
        patch: version ? `version ${version.version}${version.league ? ` (${version.league})` : ''}` : verErr ? `version inconnue : ${verErr}` : '',
        live: !cfg().live ? 'désactivé' : !logPath ? 'journal du jeu introuvable (indique le chemin de Client.txt)' : st.me ? `${st.me}, ${st.cls} niv. ${st.level}${st.zone ? ` — ${st.zone}` : ''}` : `journal trouvé, en attente d'une partie (${logPath})`,
        logPath,
        perso: st.me ? { nom: st.me, classe: st.cls, niveau: st.level, zone: st.zone,
          morts: st.deaths.filter((d) => d.who === st.me).map((d) => ({ at: d.at, zone: d.zone })).slice(-10) } : null,
        session: st.session(),
      };
    },
    knowledge(game) {
      const v = version;
      const lines = [`Path of Exile 2 : version actuelle ${v ? `${v.version}, sortie le ${v.date}${v.league ? `, ligue « ${v.league} »` : ''}` : 'en cours de lecture'}. Le jeu a beaucoup changé depuis ton entraînement : compétences, gemmes, ascendances, objets, passifs et fin de jeu ont pu être modifiés ou renommés. Pour une mécanique, un chiffre ou un build, appuie-toi sur tes outils (notes de patch, wiki PoE2, Mobalytics) plutôt que sur ta mémoire.`,
        'Les noms affichés en jeu sont en français ; les guides sont en anglais : fais la correspondance (ex. Sorcière = Witch, Ensorceleuse = Sorceress, Rôdeuse = Ranger). Pour une gemme, donne toujours son nom français exact du jeu : vérifie-le avec poe2_gemme ou poe2_gemmes (poe2db) plutôt que de traduire toi-même (ex. Lightning Rod = Flèche paratonnerre, Chain = Ricochet).',
        'Pour proposer, comparer ou classer des builds (« le meilleur », « le plus fort », « quoi jouer ») : regarde d\'abord ce que jouent vraiment les joueurs avec poe2_meta (sans filtre pour la méta, puis filtré par ascendance ou compétence), ensuite lis un guide qui correspond (poe2_builds puis poe2_build) et vérifie les noms de gemmes. Donne les vrais chiffres (part de joueurs, PV effectifs et DPS médians du top) et adapte au joueur : niveau, budget, mode (hc ou ssf). Un build peu joué mais aux gros chiffres peut être une bonne surprise : dis-le. Quand le joueur veut un build détaillé selon ses choix (classe, arme, compétence), lis aussi poe2_vrais_builds : les gemmes et soutiens exacts de vrais personnages qui jouent ces choix.',
        `Essentiel de la 1.0 : 6 actes, ligue « Conquerors of Wraeclast », 10 classes (Duelliste et Ombre nouvelles). Presque plus de chance de critique, de Saignement, de Poison ni d'Empalement dans l'arbre passif (ça vient des gemmes et objets). Soutiens : 2 châsses par aptitude, jusqu'à 5 avec les Orbes de joaillier, une seule gemme par catégorie. Résistances max 75 % (priorité en fin de jeu). 4 paliers d'épreuves = 8 points d'ascendance.${SAVOIR.length ? ` Synthèse approfondie du jeu avec poe2_savoir (thèmes : ${SAVOIR.map((x) => x.titre).join(', ')}) : lis le thème utile quand tu expliques une mécanique ou un build.` : ''}`];
      if (cfg().guidesFr !== false) {
        lines.push(`Guides en français à conseiller : poe2tutos.fr. Ce site interdit aux IA de lire ses pages : tu ne connais pas leur contenu, ne le résume pas et ne cite rien de lui. Quand un guide détaillé en français aiderait le joueur, donne le lien de la bonne rubrique : ${GUIDES_FR.map(([t, u]) => `${t} ${TUTOS}${u}`).join(' ; ')}.`);
      }
      return lines.join('\n');
    },
    liveText({ brief = false } = {}) { return playing() || st.me ? st.text({ brief }) : ''; },
    guide: 'Lire l\'écran de Path of Exile 2 : le globe rouge en bas à gauche est la vie (une couche bleu clair par-dessus = bouclier d\'énergie), le globe bleu en bas à droite le mana ; les flacons de vie et de mana sont à côté des globes, avec les charmes ; la barre de compétences est en bas à droite (une icône assombrie avec un chiffre = recharge). La fine barre en bas est l\'expérience. Couleur des noms : blanc = normal, bleu = magique, jaune = rare, orange-brun = unique ; quand tu vises un monstre, sa vie et ses modificateurs s\'affichent en haut de l\'écran. Les infos exactes du personnage (niveau, classe, zone, morts) te sont données en texte depuis le journal du jeu : fie-toi à elles plutôt qu\'à l\'image pour ces chiffres.',
    coachHint: 'Surveille : globe de vie bas ou flacons vides, monstre rare ou boss dangereux, effet au sol dangereux, inventaire plein, montée de niveau avec des points de passif à placer.',
    tools: [
      { name: 'poe2_meta', description: `Ce que jouent VRAIMENT les joueurs de la ligue en cours (poe.ninja, classement public de plus de 100 000 personnages) : part de chaque ascendance, compétences principales, gemmes et soutiens les plus utilisés, esprit, passifs, armes, objets uniques, et les combinaisons ascendance + compétence du top 100 avec leurs vie, bouclier d\'énergie, PV effectifs et DPS médians. À utiliser AVANT de proposer ou comparer des builds (« le meilleur build », « le plus fort », « méta », « quoi jouer »), et pour vérifier qu\'un build est encore joué. Filtres facultatifs : ascendance (nom anglais exact : Deadeye, Pathfinder, Invoker, Acolyte of Chayula, Master at Arms, Infernalist, Lich, Titan, Witchhunter, Chronomancer, Stormweaver…), compétence (français ou anglais), arme (configuration poe.ninja en anglais : ${Object.keys(ninja.WEAPONS).join(', ')}), mode (softcore, hc, ssf, hcssf).`,
        schema: { type: 'object', properties: { ascendance: { type: 'string' }, competence: { type: 'string' }, arme: { type: 'string' }, mode: { type: 'string', enum: ['softcore', 'hc', 'ssf', 'hcssf'] } } },
        run: (a) => meta(a) },
      { name: 'poe2_vrais_builds', description: 'Pour construire un build complet sur mesure : ce que font les vrais joueurs qui ont choisi cette classe / ascendance, cette arme et cette compétence (poe.ninja filtré), plus 3 ou 4 de leurs personnages lus en entier (chaque gemme avec son niveau et ses soutiens dans l\'ordre, vie, défenses, résistances, DPS). Plus lent que poe2_meta (lit plusieurs pages) : à utiliser quand le joueur veut un build détaillé selon ses choix (« un build lance pour Chasseresse », « un Titan à la masse à deux mains »). classe : nom anglais de la classe de base (Warrior, Ranger, Huntress, Witch, Sorceress, Mercenary, Monk, Druid, Duelist, Shadow) ; ascendance, arme et compétence comme pour poe2_meta.',
        schema: { type: 'object', properties: { classe: { type: 'string' }, ascendance: { type: 'string' }, arme: { type: 'string' }, competence: { type: 'string' }, mode: { type: 'string', enum: ['softcore', 'hc', 'ssf', 'hcssf'] } } },
        run: async (a) => (await forgeDossier(a)).text },
      { name: 'poe2_builds', description: 'Liste des builds PoE2 du moment sur Mobalytics, filtrable par classe, ascendance ou compétence (en français ou en anglais : Rôdeur, Deadeye, Flèche de foudre, Spark…). Renvoie titres, auteurs et adresses ; pour guider le joueur, lis ensuite le guide choisi avec poe2_build.',
        schema: { type: 'object', properties: { filtre: { type: 'string', description: 'Classe, ascendance ou compétence (facultatif)' } } },
        run: (a) => builds(a) },
      { name: 'poe2_build', description: 'Lit un guide de build Mobalytics PoE2. Sans « section » : le plan du guide et sa présentation ; avec « section » (ex. Skill Gems, Equipment, Passive Tree, ACT 3 SKILL USAGE) : cette partie seulement.',
        schema: { type: 'object', properties: { url: { type: 'string', description: 'https://mobalytics.gg/poe-2/builds/…' }, section: { type: 'string' } }, required: ['url'] },
        run: (a) => build(a) },
      { name: 'poe2_notes_patch', description: 'Notes de patch de la version actuelle de PoE2 (wiki, anglais). Avec une recherche (compétence, ascendance, objet, mécanique), seuls les passages qui en parlent.',
        schema: { type: 'object', properties: { recherche: { type: 'string' } } },
        run: (a) => patchNotes(a) },
      { name: 'poe2_wiki', description: 'Cherche dans le wiki communautaire de PoE2 (poe2wiki.net, anglais) : gemmes, objets uniques, mécaniques, boss, zones.',
        schema: { type: 'object', properties: { recherche: { type: 'string' } }, required: ['recherche'] },
        run: (a) => wiki(a) },
      { name: 'poe2_gemmes', description: 'Liste des gemmes PoE2 avec leurs noms français exacts du jeu (poe2db) : gemmes d\'aptitude, de soutien ou d\'esprit, filtrables par mot-clé (Foudre, Projectile, Arc, Créature, Aura, Mêlée…) ou morceau de nom. Donne palier, attribut et mots-clés. Sers-t\'en pour vérifier un nom avant de le donner, ou trouver les soutiens qui vont avec une aptitude (mêmes mots-clés).',
        schema: { type: 'object', properties: { type: { type: 'string', enum: ['aptitude', 'soutien', 'esprit'] }, filtre: { type: 'string', description: 'Mots-clés ou morceau de nom, en français ou en anglais' } } },
        run: (a) => db.gemList(a) },
      { name: 'poe2_gemme', description: 'Fiche détaillée d\'une gemme PoE2 en français (poe2db) : ce qu\'elle fait, coût, prérequis, effets par niveau, qualité ; pour un soutien, les aptitudes concernées. Nom français ou anglais.',
        schema: { type: 'object', properties: { nom: { type: 'string' } }, required: ['nom'] },
        run: (a) => db.gem(a) },
      { name: 'poe2_savoir', description: 'Synthèse approfondie de Path of Exile 2 version 1.0 écrite pour Tandem : un thème à la fois (Version 1.0, Classes et ascendances, Dégâts et conversion, Altérations, Défenses, Gemmes, Arbre passif, Flacons et charmes, Artisanat, Campagne et leveling, Épreuves, Fin de jeu, Comprendre et juger un build).',
        schema: { type: 'object', properties: { theme: { type: 'string' } } },
        run: (a) => savoir(a) },
      { name: 'poe2_personnage', description: 'Ton personnage d\'après le journal du jeu : nom, classe, niveau, zone, acte, morts récentes, derniers passifs pris.',
        schema: { type: 'object', properties: {} },
        run: async () => { readNew(); return st.text() || 'Le journal du jeu ne montre pas encore de personnage.'; } },
    ],
    buildPage,
    metaOf,
    forgeOptions,
    forgeDossier,
    db,
    passiveTree: (v) => pdata.tree(v),
    _test: { meta, forgeDossier, forgeOptions, gemAvailability, treeSummary, pdata, savoir, LogState, findLog, getVersion, patchNotes, wiki, builds, build, listUrl, cutComments },
  };
}

module.exports = {
  id: 'poe2',
  name: 'Path of Exile 2',
  short: 'PoE 2',
  coachEdge: 1024, // vie, mana et dangers se lisent à l'image : une image plus nette
  vocab: 'Path of Exile 2. Classes : Guerrier, Rôdeur, Sorcière, Ensorceleuse, Mercenaire, Moine, Chasseresse, Druide, Duelliste, Ombre. Ascendance, gemme de compétence, gemmes de soutien, esprit, arbre des passifs, points de passif, Flèche de foudre, Étincelle, Bombe de givre, orbe, flacon, charme, leveling, build, acte, boss, Atlas, Mobalytics.',
  defaults: { on: true, live: true, logPath: '', guidesFr: true },
  match: (g) => /path of exile 2|\bpoe ?2\b/i.test(`${g.name} ${g.windowName || ''}`),
  sources: ['wiki PoE2 (poe2wiki.net) : version, notes de patch, mécaniques', 'journal du jeu (Client.txt) : niveau, classe, zone, morts', 'Mobalytics : builds', 'poe.ninja : ce que jouent les meilleurs joueurs de la ligue (ascendances, gemmes, DPS, PV)', 'poe2db.tw : gemmes d\'aptitude, de soutien et d\'esprit en français', 'poe2tutos.fr : guides en français (liens seulement : le site refuse la lecture par les IA)'],
  create,
};
