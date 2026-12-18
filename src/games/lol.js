'use strict';
// Module League of Legends.
// - Patch actuel : Data Dragon (données officielles de Riot), donc jamais la mémoire de Claude.
// - Partie en cours : l'API officielle « Live Client Data » que le jeu ouvre sur le PC
//   (https://127.0.0.1:2999, lecture seule, celle qu'utilisent les overlays autorisés par Riot).
//   Rien ne touche au jeu : pas d'injection, pas de lecture de mémoire, pas de clic.
// - Builds, runes, matchups : op.gg (Émeraude+, tous serveurs), en français.
// - Sorts, objets : Data Dragon en français ; notes de patch et mécaniques : wiki LoL.
const https = require('https');
const { htmlToText, metaDescription, norm, clip, grep, fmtInt, mmss, mainHtml, title: htmlTitle, pageVariants } = require('./util');

const DD = 'https://ddragon.leagueoflegends.com';
// Pages du wiki lues directement : son robots.txt interdit aux robots l'API (api.php) et la recherche (?search=).
const WIKI = 'https://wiki.leagueoflegends.com/en-us/';
const H = 3600e3;
const ROLES = { top: 'top', haut: 'top', toplane: 'top', jungle: 'jungle', jungler: 'jungle', jgl: 'jungle', jng: 'jungle',
  mid: 'mid', middle: 'mid', milieu: 'mid', midlane: 'mid', adc: 'adc', bot: 'adc', bottom: 'adc', tireur: 'adc', carry: 'adc', marksman: 'adc',
  support: 'support', supp: 'support', sup: 'support', utility: 'support' };
const ROLE_FR = { top: 'haut', jungle: 'jungle', mid: 'milieu', adc: 'tireur', support: 'support' };
const POS_ROLE = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc', UTILITY: 'support' };
const DRAGON_FR = { Fire: 'Infernal', Water: 'Océan', Earth: 'Montagne', Air: 'Nuages', Hextech: 'Hextech', Chemtech: 'Chemtech', Elder: 'Ancien' };

const roleOf = (r) => ROLES[norm(r)] || '';

// ---------- op.gg ----------
// Données des composants React (runes actives) cachées dans la page.
function rscPayload(html) {
  let all = '';
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m;
  while ((m = re.exec(html))) { try { all += JSON.parse(`"${m[1]}"`); } catch { /* morceau illisible */ } }
  return all;
}
function balanced(s, i) {
  let d = 0, inStr = false, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') d++;
    else if (c === '}' || c === ']') { d--; if (!d) return s.slice(i, j + 1); }
  }
  return '';
}
function activeRunes(html) {
  try {
    const all = rscPayload(html);
    const i = all.indexOf('{"data":{"rune_pages"');
    if (i < 0) return '';
    const pages = JSON.parse(balanced(all, i)).data.rune_pages;
    const b = pages[0].builds[0];
    const act = (arr) => (arr || []).flat(3).filter((r) => r && r.isActive).map((r) => r.name);
    const main = act(b.main_runes), sub = act(b.sub_runes), shards = act(b.shards);
    return `${b.primary_perk_style.name} : ${main.join(', ')} · ${b.perk_sub_style.name} : ${sub.join(', ')}${shards.length ? ` · fragments : ${shards.join(', ')}` : ''} (${Math.round(pages[0].pick_rate * 100)} % des joueurs)`;
  } catch { return ''; }
}

const NOISE = /^(ADVERTISEMENT|PUBLICIT[ÉE]|Remove ads|Supprimer les pub|Retirer les pub|\d)$/i;
// Tableaux d'op.gg (objets, sorts, ordre des compétences, contres) -> lignes courtes.
function compactTables(text) {
  const t = String(text || '');
  const start = t.search(/SummonerSpells Table|Items Table/);
  if (start < 0) return '';
  let end = t.length;
  const stop = t.slice(start).search(/\n(Bottom|Top|Mid|Jungle|Support|Bas|Haut|Milieu|Jungle|Soutien)?\s*\S*\s*(Synergies|Synergie)|mastery ranking|classement de maîtrise|Classement des maîtres/i);
  if (stop > 0) end = start + stop;
  const lines = t.slice(start, end).split('\n').map((l) => l.trim()).filter((l) => l && !NOISE.test(l) && !/^ADVERTISEMENT|^PUBLICIT/i.test(l));
  const out = [];
  let row = [], stats = [];
  const flush = () => { if (row.length || stats.length) out.push(`  ${row.join(' + ')}${stats.length ? ` — ${stats.join(' ')}` : ''}`); row = []; stats = []; };
  for (const l of lines) {
    if (/\bTable\b/.test(l)) { flush(); out.push(`${l.replace(/^.*?\bTable\s*/, '').replace(/\s+(Pick rate|Taux de sélection).*$/i, '')} :`); continue; }
    const items = l.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (items) {
      if (stats.length) flush();
      if (items[2] && /%/.test(items[2])) { row.push(items[1]); stats.push(items[2]); flush(); continue; } // « [Sivir] 30,77 % 52 parties »
      row.push(items[1] + (items[2] && !/^[QWER]$/.test(items[2]) ? ` ${items[2]}` : items[2] ? ` (${items[2]})` : ''));
      continue;
    }
    if (/^[QWER](\s[QWER]){5,}$/.test(l)) { flush(); out.push(`  ordre : ${l}`); continue; }
    if (/%|parties|games|\d/.test(l)) {
      if (row.length) { stats.push(l); continue; }
      if (out.length && /^ {2}/.test(out[out.length - 1])) { out[out.length - 1] += ` — ${l}`; continue; } // stats de la ligne précédente
    }
    flush();
    out.push(l.length > 80 ? `${l.slice(0, 80)}…` : `${l} :`);
  }
  flush();
  // un titre suivi directement d'un autre titre ne sert à rien
  return out.filter((l, i) => !(/ :$/.test(l) && !/^ /.test(l) && out[i + 1] !== undefined && / :$/.test(out[i + 1]) && !/^ /.test(out[i + 1]))).join('\n').trim();
}

// ---------- Data Dragon ----------
const stripTags = (s) => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<li>/gi, '\n- ').replace(/<[^>]+>/g, '').replace(/\n{2,}/g, '\n').trim();

function create(ctx) {
  const { web } = ctx;
  const cfg = () => ctx.settings();
  const lang = () => (cfg().lang === 'en' ? 'en' : 'fr');
  let live = null, liveAt = 0, liveErr = '', poll = null, prep = null, prepKey = '', prepErr = '', patchInfo = null;

  async function patch() {
    const v = await web.get(`${DD}/api/versions.json`, { as: 'json', ttl: 3 * H });
    const dd = v[0];
    const [maj, min] = dd.split('.').map(Number);
    patchInfo = { dd, short: `${maj}.${min}`, display: `${maj + 10}.${min}` };
    return patchInfo;
  }

  async function champions() {
    const { dd } = await patch();
    const [fr, en] = await Promise.all([
      web.get(`${DD}/cdn/${dd}/data/fr_FR/champion.json`, { as: 'json', ttl: 24 * H }),
      web.get(`${DD}/cdn/${dd}/data/en_US/champion.json`, { as: 'json', ttl: 24 * H }),
    ]);
    return Object.values(en.data).map((c) => ({ id: c.id, en: c.name, fr: (fr.data[c.id] || c).name }));
  }
  async function findChampion(name) {
    const n = norm(name);
    if (!n) throw new Error('Nom de champion manquant.');
    const list = await champions();
    const hit = list.find((c) => norm(c.id) === n || norm(c.en) === n || norm(c.fr) === n)
      || list.find((c) => norm(c.en).startsWith(n) || norm(c.fr).startsWith(n))
      || list.find((c) => norm(c.en).includes(n) || norm(c.fr).includes(n));
    if (!hit) throw new Error(`Champion inconnu : « ${name} ».`);
    return hit;
  }

  const opgg = (path) => `https://op.gg/${lang() === 'en' ? '' : `${lang()}/`}lol/champions/${path}`;

  async function build({ champion, role } = {}) {
    const c = await findChampion(champion);
    const r = roleOf(role);
    const url = opgg(`${c.id.toLowerCase()}/build${r ? `/${r}` : ''}`);
    const html = await web.get(url, { ttl: 6 * H });
    const summary = metaDescription(html);
    const runes = activeRunes(html);
    const tables = compactTables(htmlToText(html));
    if (!summary && !tables) throw new Error('op.gg n\'a pas renvoyé de build lisible.');
    return { champion: c, role: r, url, text: `Build op.gg pour ${c.fr}${r ? ` (${ROLE_FR[r]})` : ''} : ${summary}\nRunes les plus jouées : ${runes || '(non lues)'}\n${clip(tables, 2400)}\nSource : ${url}` };
  }

  async function matchup({ champion, adversaire, enemy, role } = {}) {
    const c = await findChampion(champion);
    const e = await findChampion(adversaire || enemy);
    const r = roleOf(role);
    const url = `${opgg(`${c.id.toLowerCase()}/counters${r ? `/${r}` : ''}`)}?target_champion=${e.id.toLowerCase()}`;
    const text = htmlToText(await web.get(url, { ttl: 6 * H }));
    const tip = (text.match(/^(Conseil|Tip|Tips)\s+(.+)$/m) || [])[2] || '';
    const i = text.search(new RegExp(`\\n${c.en.replace(/[^\w ]/g, '.')}\\s+vs\\.?\\s+`, 'i'));
    let block = '';
    if (i >= 0) {
      const rest = text.slice(i + 1);
      const j = rest.search(/\n(Découvrir les counters|Find counters|Discover counters|Rechercher un champion|Search a champion)/i);
      block = (j > 0 ? rest.slice(0, j) : rest.slice(0, 900)).split('\n').filter((l) => !/^\[.*\]\s*(\[.*\]\s*)?[A-Z][\w' .&]+( [A-Z][\w' .&]+){6,}$/.test(l)).join('\n');
    }
    if (!tip && !block) throw new Error('op.gg n\'a pas de données pour ce matchup.');
    return { url, text: `Matchup ${c.fr} contre ${e.fr}${r ? ` (${ROLE_FR[r]})` : ''}, op.gg Émeraude+ :\n${tip ? `Conseil : ${tip}\n` : ''}${clip(block, 1200)}\n(Colonne de gauche : ${c.fr} ; de droite : ${e.fr}.)\nSource : ${url}` };
  }

  async function counters({ champion, role } = {}) {
    const c = await findChampion(champion);
    const r = roleOf(role);
    const url = opgg(`${c.id.toLowerCase()}/counters${r ? `/${r}` : ''}`);
    const html = await web.get(url, { ttl: 6 * H });
    return { url, text: `${metaDescription(html)}\nSource : ${url}` };
  }

  async function championInfo({ champion } = {}) {
    const c = await findChampion(champion);
    const { dd, display } = await patch();
    const loc = lang() === 'en' ? 'en_US' : 'fr_FR';
    const d = (await web.get(`${DD}/cdn/${dd}/data/${loc}/champion/${c.id}.json`, { as: 'json', ttl: 24 * H })).data[c.id];
    const keys = ['Q', 'W', 'E', 'R'];
    const lines = [`${d.name}, ${d.title} (${(d.tags || []).join(', ')}, ressource : ${d.partype || 'aucune'}) — données officielles du patch ${display} :`,
      `Passif — ${d.passive.name} : ${clip(stripTags(d.passive.description), 300)}`];
    d.spells.forEach((s, i) => lines.push(`${keys[i]} — ${s.name} (recharge ${s.cooldownBurn} s${s.costBurn && s.costBurn !== '0' ? `, coût ${s.costBurn}` : ''}${s.rangeBurn && !/^(0|25000)$/.test(s.rangeBurn) ? `, portée ${s.rangeBurn}` : ''}) : ${clip(stripTags(s.description), 320)}`));
    const st = d.stats || {};
    lines.push(`Stats de base : PV ${st.hp} (+${st.hpperlevel}/niv.), armure ${st.armor}, RM ${st.spellblock}, DA ${st.attackdamage}, portée ${st.attackrange}, vitesse ${st.movespeed}.`);
    if (d.allytips && d.allytips.length) lines.push(`Conseils pour le jouer : ${d.allytips.slice(0, 3).join(' ')}`);
    if (d.enemytips && d.enemytips.length) lines.push(`Conseils pour l'affronter : ${d.enemytips.slice(0, 3).join(' ')}`);
    return { text: lines.join('\n') };
  }

  async function itemInfo({ nom, name } = {}) {
    const q = norm(nom || name);
    if (!q) throw new Error('Nom d\'objet manquant.');
    const { dd, display } = await patch();
    const loc = lang() === 'en' ? 'en_US' : 'fr_FR';
    const items = Object.entries((await web.get(`${DD}/cdn/${dd}/data/${loc}/item.json`, { as: 'json', ttl: 24 * H })).data)
      .filter(([, it]) => it.maps && it.maps['11'] && it.gold && (it.gold.purchasable || it.gold.total));
    const hits = items.filter(([, it]) => norm(it.name) === q);
    const list = hits.length ? hits : items.filter(([, it]) => norm(it.name).includes(q)).slice(0, 3);
    if (!list.length) throw new Error(`Objet introuvable : « ${nom || name} ».`);
    return { text: list.map(([, it]) => `${it.name} — ${it.gold.total} PO (patch ${display}) : ${clip(stripTags(it.description), 900)}`).join('\n\n') };
  }

  const pageUrl = (t) => `${WIKI}${encodeURIComponent(t.trim().replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':')}`;
  async function wikiPage(title) {
    const html = await web.get(pageUrl(title), { ttl: 12 * H });
    const t = (htmlTitle(html) || title).replace(/\s*[-–|].*$/, '').trim() || title;
    const text = htmlToText(mainHtml(html)).replace(/\[An icon (?:for|representing) [^\]]*\]\s*/g, '').replace(/\[ edit \| edit source \]\n?/g, '').replace(/^\[([^\]]+)\] \[\1\]\n/gm, '');
    return { title: t, text };
  }
  async function wiki({ recherche, query } = {}) {
    const q = String(recherche || query || '').trim();
    if (!q) throw new Error('Recherche vide.');
    let page = null;
    const tried = [];
    for (const v of pageVariants(q)) {
      try { page = await wikiPage(v); break; } catch (err) {
        if (!/a répondu 404/.test(err.message)) throw err;
        tried.push(v);
      }
    }
    if (!page) throw new Error(`Aucune page « ${tried.join(' », « ')} » sur le wiki LoL. Donne le nom exact d'une page en anglais (ex. Baron Nashor, Critical strike, Ahri).`);
    const words = q.split(/\s+/).filter((w) => w.length > 3);
    const focus = words.length > 1 ? grep(page.text, q, { max: 2500 }) : '';
    return { text: `Wiki LoL (anglais), page « ${page.title} » :\n${focus || clip(page.text, 4500)}\nSource : ${pageUrl(page.title)}` };
  }

  async function patchNotes({ recherche, query } = {}) {
    const { display } = await patch();
    const { text } = await wikiPage(`V${display}`);
    const q = String(recherche || query || '').trim();
    const body = q ? grep(text, q, { max: 3500 }) || `Rien sur « ${q} » dans les notes du patch ${display}.` : clip(text.slice(Math.max(0, text.search(/\nChampions\n(?!.*\n\d)/))), 6000);
    return { text: `Notes du patch ${display} (wiki LoL, anglais) :\n${body}\nSource : https://wiki.leagueoflegends.com/en-us/V${display}` };
  }

  // ---------- partie en cours (API officielle Live Client Data) ----------
  function fetchLive() {
    return new Promise((resolve) => {
      const req = https.get({ host: '127.0.0.1', port: 2999, path: '/liveclientdata/allgamedata', rejectUnauthorized: false, timeout: 1500 }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (d) => { body += d; });
        res.on('end', () => { try { resolve(res.statusCode === 200 ? JSON.parse(body) : null); } catch { resolve(null); } });
      });
      req.on('timeout', () => req.destroy());
      req.on('error', () => resolve(null));
    });
  }

  function players(d) {
    const meRiot = d.activePlayer && (d.activePlayer.riotId || d.activePlayer.summonerName);
    const all = d.allPlayers || [];
    const me = all.find((p) => (p.riotId || p.summonerName) === meRiot) || all[0];
    const idOf = (p) => String(p.rawChampionName || '').replace(/^game_character_displayname_/, '') || p.championName;
    const allies = all.filter((p) => p.team === me.team), enemies = all.filter((p) => p.team !== me.team);
    const opp = me.position ? enemies.find((p) => p.position === me.position) : null;
    return { me, allies, enemies, opp, idOf };
  }

  function summarize(d, { brief = false } = {}) {
    if (!d || !d.gameData) return '';
    const { me, allies, enemies, opp } = players(d);
    const ap = d.activePlayer || {};
    const st = ap.championStats || {};
    const pct = st.maxHealth ? Math.round((st.currentHealth / st.maxHealth) * 100) : 0;
    const itemsOf = (p) => (p.items || []).filter((it) => it.displayName).map((it) => `${it.displayName}${it.count > 1 ? ` ×${it.count}` : ''}`).join(', ') || 'aucun';
    const worth = (team) => team.reduce((a, p) => a + (p.items || []).reduce((b, it) => b + (it.price || 0) * (it.count || 1), 0), 0);
    const kda = (p) => `${p.scores.kills}/${p.scores.deaths}/${p.scores.assists}`;
    const who = (p) => `${p.championName}${p.position ? ` (${ROLE_FR[POS_ROLE[p.position]] || p.position})` : ''} niv. ${p.level}, ${kda(p)}, ${p.scores.creepScore} sbires${p.isDead ? `, MORT (réapparaît dans ${Math.ceil(p.respawnTimer)} s)` : ''}`;
    const t = d.gameData.gameTime;
    const lines = [];
    lines.push(`Partie en cours (${d.gameData.gameMode}${d.gameData.mapNumber === 11 ? ', Faille de l\'invocateur' : d.gameData.mapNumber === 12 ? ', Abîme hurlant' : ''}), chrono ${mmss(t)}.`);
    const res = st.resourceType && st.resourceType !== 'NONE' ? `, ${st.resourceType === 'MANA' ? 'mana' : st.resourceType === 'ENERGY' ? 'énergie' : st.resourceType.toLowerCase()} ${Math.round(st.resourceValue)}/${Math.round(st.resourceMax)}` : '';
    lines.push(`Toi : ${who(me)} ; PV ${Math.round(st.currentHealth)}/${Math.round(st.maxHealth)} (${pct} %)${res}, ${fmtInt(ap.currentGold)} PO en poche.`);
    lines.push(`Tes objets : ${itemsOf(me)}.`);
    if (opp) lines.push(`Ton adversaire direct : ${who(opp)} ; objets : ${itemsOf(opp)}.`);
    const diff = worth(allies) - worth(enemies);
    if (!brief) {
      lines.push(`Ton équipe : ${allies.filter((p) => p !== me).map(who).join(' ; ')}.`);
      lines.push(`Équipe adverse : ${enemies.map((p) => `${who(p)} [${itemsOf(p)}]`).join(' ; ')}.`);
    } else {
      const deadE = enemies.filter((p) => p.isDead).map((p) => `${p.championName} (${Math.ceil(p.respawnTimer)} s)`);
      const deadA = allies.filter((p) => p.isDead && p !== me).map((p) => p.championName);
      if (deadE.length) lines.push(`Ennemis morts : ${deadE.join(', ')}.`);
      if (deadA.length) lines.push(`Alliés morts : ${deadA.join(', ')}.`);
    }
    lines.push(`Valeur des objets : ton équipe ${fmtInt(worth(allies))} PO, l'adverse ${fmtInt(worth(enemies))} PO (${diff >= 0 ? '+' : ''}${fmtInt(diff)} pour vous).`);
    // Objectifs et derniers événements.
    const names = new Map();
    for (const p of [...allies, ...enemies]) for (const n of [p.riotId, p.riotIdGameName, p.summonerName]) if (n) names.set(n, p);
    const side = (killer) => { const p = names.get(killer); return p ? (p.team === me.team ? 'vous' : 'eux') : ''; };
    const ev = (d.events && d.events.Events) || [];
    const drag = { vous: [], eux: [] };
    let turrets = { vous: 0, eux: 0 }, barons = { vous: 0, eux: 0 }, grubs = { vous: 0, eux: 0 };
    for (const e of ev) {
      const s = side(e.KillerName);
      if (e.EventName === 'DragonKill' && s) drag[s].push(DRAGON_FR[e.DragonType] || e.DragonType);
      if (e.EventName === 'BaronKill' && s) barons[s]++;
      if (e.EventName === 'HordeKill' && s) grubs[s]++;
      if (e.EventName === 'TurretKilled') { const m = /_T([12])_/.exec(e.TurretKilled || ''); if (m) turrets[(m[1] === '1') === (me.team === 'ORDER') ? 'eux' : 'vous']++; }
    }
    lines.push(`Objectifs : dragons vous ${drag.vous.length}${drag.vous.length ? ` (${drag.vous.join(', ')})` : ''}, eux ${drag.eux.length}${drag.eux.length ? ` (${drag.eux.join(', ')})` : ''} ; tourelles détruites vous ${turrets.vous}, eux ${turrets.eux}${barons.vous + barons.eux ? ` ; nashor vous ${barons.vous}, eux ${barons.eux}` : ''}${grubs.vous + grubs.eux ? ` ; larves vous ${grubs.vous}, eux ${grubs.eux}` : ''}.`);
    const recent = ev.filter((e) => /ChampionKill|DragonKill|BaronKill|HeraldKill|HordeKill|TurretKilled|InhibKilled|Ace|AtakhanKill/.test(e.EventName) && t - e.EventTime < (brief ? 90 : 240)).slice(-6);
    if (recent.length) {
      const label = (e) => {
        const s = side(e.KillerName);
        if (e.EventName === 'ChampionKill') return `${(names.get(e.KillerName) || {}).championName || e.KillerName} a tué ${(names.get(e.VictimName) || {}).championName || e.VictimName}`;
        if (e.EventName === 'DragonKill') return `dragon ${DRAGON_FR[e.DragonType] || e.DragonType} pris par ${s || '?'}${e.Stolen === 'True' ? ' (volé)' : ''}`;
        if (e.EventName === 'BaronKill') return `nashor pris par ${s || '?'}`;
        if (e.EventName === 'HeraldKill') return `héraut pris par ${s || '?'}`;
        if (e.EventName === 'HordeKill') return `larve prise par ${s || '?'}`;
        if (e.EventName === 'TurretKilled') return 'tourelle détruite';
        if (e.EventName === 'InhibKilled') return 'inhibiteur détruit';
        if (e.EventName === 'Ace') return `ace (équipe ${e.AcingTeam === me.team ? 'à vous' : 'adverse'})`;
        return e.EventName;
      };
      lines.push(`Derniers événements : ${recent.map((e) => `${mmss(e.EventTime)} ${label(e)}`).join(' ; ')}.`);
    }
    return lines.join('\n');
  }

  function current() { return live && Date.now() - liveAt < 15000 ? live : null; }

  async function prepare(force = false) {
    const d = current();
    if (!d) return;
    const { me, opp, idOf } = players(d);
    const r = POS_ROLE[me.position] || '';
    const key = `${idOf(me)}|${r}|${opp ? idOf(opp) : ''}`;
    if (!force && key === prepKey) return;
    prepKey = key;
    prepErr = '';
    try {
      const b = await build({ champion: idOf(me), role: r });
      const m = opp ? await matchup({ champion: idOf(me), adversaire: idOf(opp), role: r }).catch(() => null) : null;
      prep = { key, build: b.text, matchup: m ? m.text : '', at: Date.now() };
    } catch (err) { prepErr = err.message; }
    ctx.onChange();
  }

  async function tick() {
    const cfgNow = cfg();
    if (!cfgNow.on || !cfgNow.live) { live = null; return; }
    const d = await fetchLive();
    const was = !!current();
    if (d && d.gameData) { live = d; liveAt = Date.now(); liveErr = ''; prepare().catch(() => {}); }
    if (was !== !!current()) ctx.onChange();
    clearTimeout(poll);
    poll = setTimeout(() => tick().catch(() => {}), current() ? 3000 : 8000);
  }

  return {
    start() { if (!poll) tick().catch(() => {}); patch().catch(() => {}); },
    stop() { clearTimeout(poll); poll = null; },
    running: () => !!current(),
    async refresh() { prepKey = ''; await patch(); await prepare(true); },
    status() {
      const d = current();
      let game = '';
      if (d) { const { me, opp } = players(d); game = `${me.championName}${opp ? ` contre ${opp.championName}` : ''}, ${mmss(d.gameData.gameTime)}`; }
      return {
        patch: patchInfo ? `patch ${patchInfo.display}` : '',
        live: cfg().live ? (d ? `en partie : ${game}` : 'pas de partie détectée (l\'API de Riot s\'ouvre au chargement d\'une partie)') : 'désactivée',
        ready: prep ? `build et matchup préparés (${prep.key.split('|').filter(Boolean).join(', ')})` : prepErr ? `préparation impossible : ${prepErr}` : '',
      };
    },
    knowledge() {
      const p = patchInfo;
      const lines = [`Patch actuel de League of Legends : ${p ? `${p.display} (« ${p.short} » dans les données de Riot et d'op.gg)` : 'en cours de lecture'}. Ces données viennent de Riot et d'op.gg aujourd'hui.`];
      if (prep) {
        lines.push(`Préparé pour cette partie :\n${prep.build}`);
        if (prep.matchup) lines.push(prep.matchup);
      }
      return lines.join('\n\n');
    },
    liveText({ brief = false } = {}) { const d = current(); return d ? summarize(d, { brief }) : ''; },
    guide: `Lire l'écran de League of Legends : en bas au centre, ton portrait, tes compétences Q W E R (grisées avec un chiffre = en recharge, ce chiffre = secondes restantes), tes sorts d'invocateur D et F, ta barre de vie (verte) et de ressource (bleue) ; à droite du portrait, tes objets et ton or. La mini-carte est dans un coin en bas (à droite par défaut) : alliés en bleu, ennemis en rouge, pings et objectifs. En haut à droite : score des équipes, ton KDA, tes sbires et le chrono. Au-dessus de chaque champion : sa barre de vie et son niveau. Les chiffres exacts de la partie te sont donnés en texte depuis l'API officielle de Riot : pour les chiffres (PV, or, objets, scores, objectifs), fie-toi au texte ; l'image sert pour les positions, les combats, la mini-carte, la vision et les recharges.`,
    coachHint: 'Surveille : PV bas face à un ennemi proche, ennemis absents de la mini-carte (danger de gank), objectif qui apparaît ou adversaire mort à exploiter, or à dépenser en rentrant à la base.',
    tools: [
      { name: 'lol_build', description: 'Build op.gg du patch actuel pour un champion (et un rôle) : runes, sorts, ordre des compétences, objets de départ, bottes, objets principaux, contres. Données Émeraude+, en français.',
        schema: { type: 'object', properties: { champion: { type: 'string', description: 'Nom du champion, en français ou en anglais' }, role: { type: 'string', description: 'top, jungle, mid, adc ou support (facultatif)' } }, required: ['champion'] },
        run: async (a) => (await build(a)).text },
      { name: 'lol_matchup', description: 'Un contre un sur op.gg : conseil, taux de victoire, taux de frag en voie, KDA et autres stats de ce matchup, au patch actuel.',
        schema: { type: 'object', properties: { champion: { type: 'string' }, adversaire: { type: 'string', description: 'Champion adverse' }, role: { type: 'string' } }, required: ['champion', 'adversaire'] },
        run: async (a) => (await matchup(a)).text },
      { name: 'lol_contres', description: 'Matchups les plus durs et les plus faciles d\'un champion (op.gg, patch actuel).',
        schema: { type: 'object', properties: { champion: { type: 'string' }, role: { type: 'string' } }, required: ['champion'] },
        run: async (a) => (await counters(a)).text },
      { name: 'lol_champion', description: 'Compétences d\'un champion au patch actuel (données officielles de Riot, en français) : passif, Q W E R avec recharges, coûts, portées et effets ; stats de base.',
        schema: { type: 'object', properties: { champion: { type: 'string' } }, required: ['champion'] },
        run: async (a) => (await championInfo(a)).text },
      { name: 'lol_objet', description: 'Un objet au patch actuel (données officielles de Riot, en français) : prix, statistiques, effets.',
        schema: { type: 'object', properties: { nom: { type: 'string', description: 'Nom de l\'objet' } }, required: ['nom'] },
        run: async (a) => (await itemInfo(a)).text },
      { name: 'lol_notes_patch', description: 'Notes du patch actuel (wiki LoL, en anglais). Avec une recherche (champion, objet, rune…), seuls les passages qui en parlent.',
        schema: { type: 'object', properties: { recherche: { type: 'string', description: 'Facultatif : champion, objet, rune, mode…' } } },
        run: async (a) => (await patchNotes(a)).text },
      { name: 'lol_wiki', description: 'Lit une page du wiki officiel de la communauté LoL (en anglais) : mécaniques, objectifs, monstres, interactions. « recherche » est le NOM EXACT d\'une page en anglais (ex. Baron Nashor, Critical strike, Ahri), pas une question.',
        schema: { type: 'object', properties: { recherche: { type: 'string', description: 'Nom exact de la page, en anglais' } }, required: ['recherche'] },
        run: async (a) => (await wiki(a)).text },
      { name: 'lol_partie', description: 'État complet de la partie en cours, lu à l\'instant dans l\'API officielle de Riot : les 10 joueurs, objets, niveaux, scores, objectifs, événements.',
        schema: { type: 'object', properties: {} },
        run: async () => { const d = await fetchLive(); if (d && d.gameData) { live = d; liveAt = Date.now(); } return d ? summarize(d) : 'Aucune partie en cours détectée (l\'API de Riot ne répond pas).'; } },
    ],
    // pour les tests
    _test: { compactTables, activeRunes, summarize, findChampion, build, matchup, championInfo, itemInfo, patch, patchNotes, wiki, setLive: (d) => { live = d; liveAt = Date.now(); } },
  };
}

module.exports = {
  vocab: 'League of Legends. Top, jungle, mid, ADC, support, lane, gank, farm, ulti, Flash, Embrasement, Téléportation, Châtiment, Baron Nashor, dragon, Héraut, runes, Conquérant, Électrocution, build, matchup, contre, sbires, tour, inhibiteur, op.gg.',
  id: 'lol',
  name: 'League of Legends',
  short: 'LoL',
  coachEdge: 640, // l'API de Riot donne déjà les chiffres : de petites images suffisent
  defaults: { on: true, live: true, lang: 'fr' },
  match: (g) => /league of legends|\blol\b/i.test(`${g.name} ${g.windowName || ''}`),
  sources: ['Data Dragon (Riot) : patch, sorts, objets', 'API officielle de Riot en partie (127.0.0.1:2999)', 'op.gg : builds, runes, matchups', 'wiki LoL : notes de patch, mécaniques'],
  create,
};
