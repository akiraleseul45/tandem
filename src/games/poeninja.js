'use strict';
// poe.ninja : ce que jouent vraiment les joueurs de PoE2 (classement public des personnages de la ligue).
// Son robots.txt n'interdit que /dev/ : on lit les pages publiques telles qu'un visiteur les voit,
// dans le navigateur caché de Tandem (avec cache et pauses), jamais l'API interne du site.

const pob = require('./pob');

const BASE = 'https://poe.ninja';
const H = 3600e3;
// Sur la fiche d'un personnage, le code « Import Code for Path of Building » affiché dans la page.
const POB_SCRIPT = `(() => { const i = [...document.querySelectorAll('input, textarea')].find((x) => /^eN[\\w-]{100,}/.test(x.value || '')); return i ? i.value : null; })()`;

// Lu dans la page affichée : les répartitions (« Deadeye 5% ») et le tableau des meilleurs personnages.
const SCRIPT = `(() => {
  const t = document.body.innerText;
  const found = (t.match(/Found ([\\d,]+) characters/) || [])[1] || '';
  const rows = [...document.querySelectorAll('table tbody tr')].slice(0, 100).map((tr) => {
    const c = [...tr.querySelectorAll('td')].map((td) => td.innerText.trim());
    const im = [...tr.querySelectorAll('img')].map((i) => i.alt).filter(Boolean);
    const a = tr.querySelector('a');
    return { lvl: c[1], life: c[2], es: c[3], ehp: c[4], dps: c[5], cls: im[0] || '', skill: im[1] || '', href: a ? a.getAttribute('href') : '' };
  });
  const leagues = [...document.querySelectorAll('a[href^="/poe2/builds/"]')].map((a) => ({ slug: a.getAttribute('href').split('/')[3], text: a.innerText }))
    .filter((l) => l.slug && /characters/.test(l.text));
  return { found, rows, leagues, body: t.slice(0, 60000) };
})()`;

const HEADS = ['ITEMS', 'MAIN SKILLS', 'SPIRIT SKILLS', 'MAIN SKILL TRAITS', 'PASSIVES', 'ALL SKILLS', 'ANOINTED PASSIVES', 'WEAPON CONFIGURATION'];

// « Nom\n12%\nNom\n3%… » -> [{ name, pct }]
function pairs(block) {
  const L = block.split('\n').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < L.length - 1; i++) if (/^[\d.]+%$/.test(L[i + 1]) && !/^[\d.]+%$/.test(L[i])) { out.push({ name: L[i], pct: parseFloat(L[i + 1]) }); i++; }
  return out;
}

function sections(body) {
  const out = {};
  const start = body.indexOf('Hour 3');
  const idx = HEADS.map((h) => [h, body.indexOf(`\n${h}\n`, Math.max(0, start))]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]);
  if (start >= 0 && idx.length) out.classes = pairs(body.slice(start + 6, idx[0][1]));
  idx.forEach(([h, i], k) => { out[h] = pairs(body.slice(i + h.length + 2, k + 1 < idx.length ? idx[k + 1][1] : i + 4000)); });
  return out;
}

const num = (s) => {
  const m = /^([\d.]+)\s*([kKmM]?)$/.exec(String(s || '').replace(/,/g, '').trim());
  return m ? parseFloat(m[1]) * (m[2] ? (/k/i.test(m[2]) ? 1e3 : 1e6) : 1) : null;
};
const median = (a) => { const v = a.filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
const short = (n) => (n == null ? '?' : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} M` : n >= 1e4 ? `${Math.round(n / 1e3)} k` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.', ',')} k` : String(Math.round(n)));

// Les meilleurs personnages regroupés par ascendance + compétence principale : combien sont dans le top, et leurs chiffres.
function combos(rows) {
  const m = new Map();
  for (const r of rows) {
    if (!r.cls) continue;
    const k = `${r.cls}|${r.skill}`;
    if (!m.has(k)) m.set(k, { cls: r.cls, skill: r.skill, n: 0, lvl: [], ehp: [], dps: [], life: [], es: [], ex: r.href });
    const c = m.get(k);
    c.n++; c.lvl.push(num(r.lvl)); c.ehp.push(num(r.ehp)); c.dps.push(num(r.dps)); c.life.push(num(r.life)); c.es.push(num(r.es));
  }
  return [...m.values()].map((c) => ({ cls: c.cls, skill: c.skill, n: c.n, lvl: median(c.lvl), ehp: median(c.ehp), dps: median(c.dps), life: median(c.life), es: median(c.es), ex: c.ex }))
    .sort((a, b) => b.n - a.n || (b.dps || 0) - (a.dps || 0));
}

function create(web) {
  async function page(url) {
    const p = await web.get(url, { as: 'page', script: SCRIPT, minText: 2000, ttl: 3 * H });
    if (!p || !p.data) throw new Error('poe.ninja n\'a rien affiché.');
    return p.data;
  }

  // Ligue du moment : la première ligue de défi en cours (HC / SSF à la demande).
  async function league(mode = 'softcore') {
    const d = await page(`${BASE}/poe2/builds`);
    const live = d.leagues.filter((l) => !/Ended/.test(l.text));
    const want = { softcore: (l) => !/^(HC|SSF)\b/.test(l.text.trim()), hc: (l) => /^HC (?!SSF)/.test(l.text.trim()), ssf: (l) => /^SSF\b/.test(l.text.trim()), hcssf: (l) => /^HC SSF\b/.test(l.text.trim()) }[mode] || (() => true);
    const l = live.find(want) || live[0] || d.leagues[0];
    if (!l) throw new Error('Ligue introuvable sur poe.ninja.');
    return { slug: l.slug, name: l.text.split('\n')[0].trim(), chars: (/([\d,]+) characters/.exec(l.text) || [])[1] || '' };
  }

  async function meta({ ascendance = '', competence = '', arme = '', mode = 'softcore' } = {}) {
    const lg = await league(mode);
    const q = new URLSearchParams();
    if (ascendance) q.set('class', ascendance.trim());
    if (competence) q.set('skills', competence.trim());
    if (arme) q.set('weaponmode', arme.trim());
    const url = `${BASE}/poe2/builds/${lg.slug}${q.toString() ? `?${q}` : ''}`;
    const d = await page(url);
    const s = sections(d.body);
    return { league: lg, url, found: d.found, s, top: combos(d.rows), rows: d.rows.length, list: d.rows };
  }

  // La fiche publique d'un personnage du classement : niveau, stats, compétences principales et leur DPS,
  // chaque gemme avec son niveau et ses soutiens dans l'ordre où le joueur les a mis.
  async function character(href) {
    const url = `${BASE}${String(href).split('#')[0]}`;
    const p = await web.get(url, { as: 'page', script: POB_SCRIPT, minText: 600, ttl: 6 * H });
    let build = null;
    if (typeof p.data === 'string') { try { build = { ...pob.read(p.data), code: p.data }; } catch { build = null; } }
    return { url, ...parseCharacter(p.text || ''), pob: build };
  }

  return { league, meta, character };
}

const STAT_KEYS = ['Attributes', 'Movement Speed', 'Life', 'Energy shield', 'Mana', 'Spirit', 'Armour', 'Damage Reduction', 'Evasion rating', 'Resistances', 'Effective Health Pool', 'Max Hit', 'Life regen', 'Mana regen'];

function parseCharacter(text) {
  const L = text.split('\n').map((x) => x.trim()).filter(Boolean);
  const head = L.find((x) => /^Level \d+ /.test(x)) || '';
  const [, lvl = '', cls = ''] = /^Level (\d+) (.+)$/.exec(head) || [];
  const stats = {};
  for (let i = 0; i < L.length - 1; i++) if (STAT_KEYS.includes(L[i]) && !(L[i] in stats)) stats[L[i]] = L[i + 1];
  const iMain = L.indexOf('MAIN SKILLS'), iTree = L.findIndex((x, k) => k > iMain && /^Passive tree$/.test(x));
  const main = [];
  if (iMain >= 0) {
    const blk = L.slice(iMain + 1, iTree > 0 ? iTree : iMain + 40);
    for (let i = 0; i < blk.length; i++) {
      if (/^[\d.]+\/s ·/.test(blk[i + 1] || '')) {
        const j = blk.findIndex((x, k) => k > i + 1 && /^[\d.,]+\s*[kKmM]?$/.test(x));
        main.push({ name: blk[i], detail: blk[i + 1], dps: j > 0 ? blk[j] : '' });
      }
    }
  }
  const pts = iTree > 0 ? L[iTree + 1] : '';
  const iSk = L.lastIndexOf('Skills');
  const gems = [];
  if (iSk >= 0) {
    const blk = L.slice(iSk + 1);
    for (let i = 0; i < blk.length; i++) {
      const lv = /^(\d{1,2})(?: \/ (\d{1,2}))?$/.exec(blk[i + 1] || '');
      if (lv && !/^[\d /]+$/.test(blk[i])) { gems.push({ name: blk[i].replace(/ \(trigger\)$/, ''), lvl: +lv[1], q: lv[2] ? +lv[2] : 0, supports: [] }); i++; }
      else if (gems.length && !/^[\d /]+$/.test(blk[i])) gems[gems.length - 1].supports.push(blk[i].replace(/ \(trigger\)$/, ' (déclencheur)'));
    }
  }
  return { lvl: +lvl || null, cls, stats, main, points: pts, gems };
}

// Une fiche de personnage -> quelques lignes pour Claude.
function characterText(c, i = 0) {
  const st = c.stats;
  const s = [st.Life && `vie ${st.Life}`, st['Energy shield'] && st['Energy shield'] !== '-' && `BE ${st['Energy shield']}`, st.Armour && `armure ${st.Armour}`, st['Evasion rating'] && `évasion ${st['Evasion rating']}`,
    st.Resistances && `résistances ${st.Resistances}`, st['Effective Health Pool'] && `EHP ${st['Effective Health Pool']}`, st.Spirit && `esprit ${st.Spirit}`, st.Attributes && `attributs F/D/I ${st.Attributes}`, st['Movement Speed'] && `vitesse ${st['Movement Speed']}`].filter(Boolean).join(', ');
  const L = [`Personnage ${i + 1} : ${c.cls || '?'} niveau ${c.lvl || '?'} (${c.url})`];
  if (s) L.push(`  Stats : ${s}.`);
  if (c.main.length) L.push(`  Compétences principales (DPS moyen calculé) : ${c.main.map((m) => `${m.name} ${m.dps}`).join(', ')}.`);
  if (c.gems.length) L.push(`  Gemmes (niveau : soutiens dans l'ordre) : ${c.gems.map((g) => `${g.name} ${g.lvl}${g.q ? ` (qualité ${g.q})` : ''}${g.supports.length ? ` : ${g.supports.join(', ')}` : ''}`).join(' | ')}.`);
  if (c.pob && c.pob.items.length) L.push(`  Objets portés : ${pob.itemsText(c.pob)}.`);
  if (c.tree) {
    if (c.tree.keystones.length && !(c.tree.byDistance && c.tree.byDistance.length)) L.push(`  Clés de voûte : ${c.tree.keystones.join(', ')}.`);
    if (c.tree.byDistance && c.tree.byDistance.length) L.push(`  Notables et clés de voûte pris (${c.tree.count} points dans l'arbre), du plus proche au plus loin du départ ; entre parenthèses, le nombre de points pour l'atteindre en suivant son chemin : ${c.tree.byDistance.join(', ')}.`);
    else if (c.tree.notables.length) L.push(`  Passifs notables pris (${c.tree.count} points dans l'arbre) : ${c.tree.notables.join(', ')}.`);
    if (c.tree.asc.length) L.push(`  Ascendance prise : ${c.tree.asc.join(', ')}.`);
  }
  return L.join('\n');
}

// Configurations d'arme de poe.ninja -> libellé français du joueur.
const WEAPONS = {
  'Bow / Quiver': 'Arc + carquois', Crossbow: 'Arbalète', 'Two Handed Sword': 'Épée à deux mains', 'Two Handed Mace': 'Masse à deux mains', 'Two Handed Axe': 'Hache à deux mains',
  'Dual Dagger': 'Deux dagues', 'Dual Sword': 'Deux épées', 'Dual Mace': 'Deux masses', 'Dual Axe': 'Deux haches', 'Dual Claw': 'Deux griffes',
  'Sword / Shield': 'Épée + bouclier', 'Mace / Shield': 'Masse + bouclier', 'Axe / Shield': 'Hache + bouclier', 'Sceptre / Shield': 'Sceptre + bouclier', 'Wand / Shield': 'Baguette + bouclier',
  'Dagger / Shield': 'Dague + bouclier', 'Spear / Buckler': 'Lance + targe', 'Spear / Shield': 'Lance + bouclier', Spear: 'Lance',
  'Wand / Focus': 'Baguette + focus', 'Wand / Sceptre': 'Baguette + sceptre', 'Sceptre / Focus': 'Sceptre + focus', Staff: 'Bâton (sorts)', Quarterstaff: 'Bâton de combat',
  Talisman: 'Talisman (druide)', Unarmed: 'Mains nues', Trap: 'Pièges', Flail: 'Fléau',
};
const PIECES = { 'Two Handed Sword': 'épée à deux mains', 'Two Handed Mace': 'masse à deux mains', 'Two Handed Axe': 'hache à deux mains', Sword: 'épée', Mace: 'masse', Axe: 'hache', Dagger: 'dague', Claw: 'griffe', Spear: 'lance', Shield: 'bouclier', Buckler: 'targe', Focus: 'focus', Wand: 'baguette', Sceptre: 'sceptre', Bow: 'arc', Quiver: 'carquois', Crossbow: 'arbalète', Staff: 'bâton', Quarterstaff: 'bâton de combat', Flail: 'fléau', Talisman: 'talisman' };
const piece = (p) => { const m = /^Dual (.+)$/.exec(p); if (m) return `deux ${PIECES[m[1]] ? PIECES[m[1]].replace(/^(épée|masse|hache|dague|griffe|lance)/, '$1s').replace(/ à deux mains$/, 's à deux mains').replace('ss à', 's à') : m[1]}`; return PIECES[p] || p; };
const weaponFr = (n) => {
  if (WEAPONS[n]) return WEAPONS[n];
  const t = String(n).split(' / ').map(piece).join(' + ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// Les classes de base et leurs ascendances (noms de poe.ninja) ; le nom français de la classe pour le joueur.
const CLASSES = [
  ['Warrior', 'Guerrier', ['Titan', 'Warbringer', 'Smith of Kitava']],
  ['Ranger', 'Rôdeur', ['Deadeye', 'Pathfinder']],
  ['Huntress', 'Chasseresse', ['Amazon', 'Ritualist', 'Spirit Walker']],
  ['Witch', 'Sorcière', ['Infernalist', 'Blood Mage', 'Lich', 'Abyssal Lich']],
  ['Sorceress', 'Ensorceleuse', ['Stormweaver', 'Chronomancer', 'Disciple of Varashta']],
  ['Mercenary', 'Mercenaire', ['Witchhunter', 'Gemling Legionnaire', 'Tactician']],
  ['Monk', 'Moine', ['Invoker', 'Acolyte of Chayula', 'Martial Artist']],
  ['Druid', 'Druide', ['Shaman', 'Oracle']],
  ['Duelist', 'Duelliste', ['Knight', 'Master at Arms']],
  ['Shadow', 'Ombre', ['Assassin', 'Infiltrator']],
].map(([en, fr, asc]) => ({ en, fr, asc }));
const baseOf = (name) => CLASSES.find((c) => c.en === name || c.asc.includes(name)) || null;

// Texte pour Claude. fr : nom anglais -> nom français du jeu (gemmes), ou null.
async function toText(r, { fr = async () => null, filtre = '' } = {}) {
  const tr = async (list, n) => Promise.all(list.slice(0, n).map(async (x) => { const f = await fr(x.name); return `${f && f.fr !== x.name ? `${f.fr} (${x.name})` : x.name} ${x.pct} %`; }));
  const L = [];
  L.push(`poe.ninja, ligue ${r.league.name}${filtre ? `, filtre : ${filtre}` : ''} : ${r.found || '?'} personnages${r.league.chars && !filtre ? '' : r.league.chars ? ` (sur ${r.league.chars} dans la ligue)` : ''}. Chiffres réels du classement public, mis à jour en continu. Source : ${r.url}`);
  const s = r.s;
  if (s.classes && s.classes.length && !/class=/.test(r.url)) L.push(`Ascendances : ${s.classes.slice(0, 12).map((x) => `${x.name} ${x.pct} %`).join(', ')}.`);
  if (s['MAIN SKILLS']) L.push(`Compétences principales : ${(await tr(s['MAIN SKILLS'], 10)).join(', ')}.`);
  if (s['ALL SKILLS']) L.push(`Gemmes les plus utilisées (aptitudes et soutiens) : ${(await tr(s['ALL SKILLS'], 12)).join(', ')}.`);
  if (s['SPIRIT SKILLS']) L.push(`Esprit : ${(await tr(s['SPIRIT SKILLS'], 8)).join(', ')}.`);
  if (s.PASSIVES) L.push(`Passifs notables / ascendance : ${s.PASSIVES.slice(0, 10).map((x) => `${x.name} ${x.pct} %`).join(', ')}.`);
  if (s['WEAPON CONFIGURATION'] && !/weaponmode=/.test(r.url)) L.push(`Armes : ${s['WEAPON CONFIGURATION'].filter((x) => x.pct > 0).slice(0, 6).map((x) => `${weaponFr(x.name)} (${x.name}) ${x.pct} %`).join(', ')}.`);
  if (s.ITEMS) {
    const uniq = s.ITEMS.filter((x) => !/^(Rare|Magic|Normal) /.test(x.name)).slice(0, 8);
    if (uniq.length) L.push(`Objets uniques : ${uniq.map((x) => `${x.name} ${x.pct} %`).join(', ')}.`);
  }
  if (r.top.length) {
    L.push(`Parmi les ${r.rows} meilleurs personnages (par niveau), ascendance + compétence principale, avec leurs valeurs médianes (PV effectifs = EHP, DPS de la compétence principale tel que calculé par poe.ninja) :`);
    for (const c of r.top.slice(0, 10)) L.push(`- ${c.cls} · ${c.skill || 'compétence non relevée'} : ${c.n} dans le top, niveau ${c.lvl || '?'}, vie ${short(c.life)}, bouclier d'énergie ${short(c.es)}, EHP ${short(c.ehp)}, DPS ${short(c.dps)}. Exemple : ${c.ex ? `${BASE}${c.ex.split('#')[0]}` : '—'}`);
  }
  L.push('Lecture : une forte part = build éprouvé et facile à trouver en guide ; une petite part avec de gros chiffres = pépite moins jouée. Le DPS affiché dépend de l\'équipement : compare des personnages de niveau proche.');
  return L.join('\n');
}

module.exports = { create, toText, sections, pairs, combos, num, short, SCRIPT, parseCharacter, characterText, WEAPONS, weaponFr, CLASSES, baseOf };
