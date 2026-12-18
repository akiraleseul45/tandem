'use strict';
// Gemmes de Path of Exile 2 en français, lues sur poe2db.tw (son robots.txt autorise la lecture).
// - Trois listes : gemmes d'aptitude, de soutien et d'esprit (nom français, nom anglais, palier, attribut, mots-clés).
// - La page d'une gemme : description, coût, prérequis, effets, qualité.
// Les listes sont lourdes (jusqu'à 4 Mo) : lues une fois par semaine, gardées en cache, analysées une fois en mémoire.
const DB = 'https://poe2db.tw';
const LISTS = {
  aptitude: { url: `${DB}/fr/Skill_Gems`, label: "gemme d'aptitude" },
  soutien: { url: `${DB}/fr/Support_Gems`, label: 'gemme de soutien' },
  esprit: { url: `${DB}/fr/Spirit_Gems`, label: "gemme d'esprit" },
};
const ATTR = { gem_red: 'Force', gem_green: 'Dextérité', gem_blue: 'Intelligence' };
const WEEK = 7 * 24 * 3600e3;

const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const bare = (s) => plain(s).replace(/'/g, ''); // « Sniper's Mark » = « Snipers Mark » (le nom anglais vient de l'adresse poe2db, sans apostrophe)
const unent = (s) => String(s || '').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

// Une liste poe2db -> gemmes (sans doublons : la page répète les gemmes dans plusieurs onglets).
function parseList(html, type) {
  const out = new Map();
  // gem_red/green/blue : gemmes à tailler ; gemitem : aptitudes données par une arme ou un objet (Jet de lance…)
  const re = /<a class="(gem_\w+|gemitem)"[^>]*href="\/fr\/([^"#?]+)">([^<]+)<\/a>\s*\((\d+)\)\s*<div class="gem_tags small">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) {
    const slug = m[2];
    if (out.has(slug)) continue;
    const tags = [...m[5].matchAll(/>([^<]+)<\/span>/g)].map((x) => unent(x[1]).trim()).filter(Boolean);
    out.set(slug, { slug, fr: unent(m[3]).trim(), en: decodeURIComponent(slug).replace(/_/g, ' '), tier: Number(m[4]), attr: ATTR[m[1]] || '', type, tags, ...(m[1] === 'gemitem' ? { granted: true } : {}) });
  }
  return [...out.values()];
}

// Page d'une gemme -> texte utile (sans menus, sans identifiants techniques du jeu).
function parseGem(html, name) {
  let t = String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    .replace(/<br\s*\/?>/g, '\n').replace(/<\/(div|tr|p|li|h\d|td)>/g, '\n').replace(/<[^>]+>/g, ' ');
  t = unent(t).replace(/[ \t]+/g, ' ');
  const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
  // le corps commence au nom de la gemme juste avant « Palier » (le nom apparaît aussi dans le menu de la page)
  let start = lines.findIndex((l, i) => /^Palier\s*:/.test(l) && lines.slice(Math.max(0, i - 3), i).includes(name));
  if (start > 0) { while (start > 0 && lines[start] !== name) start--; } else start = 0;
  const body = [];
  for (const l of lines.slice(start)) {
    if (/^[a-z0-9 %+_-]+\[-?[\d.]+\]$/.test(l)) continue; // stats internes du jeu (en anglais, illisibles)
    if (/^Show hidden stats$/.test(l)) continue;
    if (/^Gemmes d'aptitude \/\d+$/.test(l)) { body.push('Aptitudes concernées (par palier) :'); continue; }
    if (/^Palier Gemmes$/.test(l)) continue;
    if (/^(De \/\d|Level Effect)/.test(l)) break;
    if (body.length > 6 && (/^(Class|TargetTypes|Microtransactions|Supported By|Supported Gem)/.test(l) || /Palier\s*:\s*\d+( \(Niveau de l'objet \d+\))?$/.test(l))) break;
    if (/^Les Aptitudes peuvent/.test(l)) break;
    body.push(l);
    if (body.join('\n').length > 3200) break;
  }
  return body.join('\n');
}

function create(web) {
  let index = null, loading = null;

  async function load() {
    if (index) return index;
    if (loading) return loading;
    loading = (async () => {
      const all = [];
      for (const [type, l] of Object.entries(LISTS)) {
        const html = await web.get(l.url, { as: 'html', ttl: WEEK, minText: 1000 });
        all.push(...parseList(html, type));
      }
      if (!all.length) throw new Error('poe2db n\'a pas renvoyé de liste de gemmes lisible.');
      index = all.sort((a, b) => !!a.granted - !!b.granted); // les gemmes à tailler d'abord pour les recherches approchées
      return index;
    })();
    try { return await loading; } finally { loading = null; }
  }

  // Trouve une gemme par son nom français ou anglais (sans accents, morceau de nom accepté).
  async function find(nom) {
    const list = await load();
    const q = plain(nom).replace(/^(gemme|support|soutien)\s+(de\s+)?/, '');
    if (!q) return null;
    return list.find((g) => plain(g.fr) === q || plain(g.en) === q || bare(g.en) === bare(q))
      || list.find((g) => plain(g.fr).startsWith(q) || plain(g.en).startsWith(q))
      || list.find((g) => plain(g.fr).includes(q) || plain(g.en).includes(q))
      || null;
  }

  const line = (g) => `${g.fr} (${g.en}) — ${g.granted ? 'aptitude donnée par une arme ou un objet' : LISTS[g.type].label}, palier ${g.tier}${g.attr ? `, ${g.attr}` : ''} — ${g.tags.join(', ')}`;

  async function gemList({ type, filtre } = {}) {
    const list = await load();
    const t = Object.keys(LISTS).find((k) => plain(type).startsWith(k.slice(0, 4)));
    const words = plain(filtre).split(/[\s,]+/).filter((w) => w.length > 1);
    let hits = list.filter((g) => !t || g.type === t);
    if (words.length) hits = hits.filter((g) => { const s = plain(`${g.fr} ${g.en} ${g.tags.join(' ')} ${g.attr}`); return words.every((w) => s.includes(w)); });
    if (!hits.length) return `Aucune gemme${t ? ` (${LISTS[t].label})` : ''} ne correspond à « ${filtre || ''} ». Essaie un mot-clé (Foudre, Projectile, Arc, Minion, Aura…) ou un morceau de nom.`;
    const shown = hits.sort((a, b) => a.tier - b.tier).slice(0, 45);
    return `Gemmes PoE2 (poe2db, noms français du jeu)${t ? ` — ${LISTS[t].label}s` : ''}${filtre ? ` — « ${filtre} »` : ''} : ${hits.length} trouvée(s)${hits.length > shown.length ? `, ${shown.length} affichées` : ''}.\n${shown.map(line).join('\n')}\nSource : ${t ? LISTS[t].url : `${DB}/fr/Gem`}`;
  }

  async function gem({ nom, name } = {}) {
    const q = nom || name;
    if (!q) throw new Error('Donne le nom de la gemme (français ou anglais).');
    const g = await find(q);
    if (!g) throw new Error(`Gemme « ${q} » introuvable sur poe2db. Cherche-la avec poe2_gemmes (mot-clé ou morceau de nom).`);
    const url = `${DB}/fr/${g.slug}`;
    const html = await web.get(url, { as: 'html', ttl: WEEK, minText: 500 });
    return `${line(g)}\n\n${parseGem(html, g.fr)}\nSource : ${url}`;
  }

  // Français -> anglais pour une phrase (« Flèche de foudre leveling » -> « lightning arrow leveling »).
  async function toEnglish(text) {
    let s = plain(text);
    if (!s) return s;
    let list = index;
    if (!list) { try { list = await load(); } catch { return s; } }
    for (const g of [...list].sort((a, b) => b.fr.length - a.fr.length)) {
      const fr = plain(g.fr);
      if (fr.length > 3 && s.includes(fr)) s = s.split(fr).join(plain(g.en));
    }
    return s;
  }

  // Noms de gemmes cités dans un texte (pour le vocabulaire de la dictée).
  function namesIn(text) {
    if (!index) return [];
    const s = plain(text);
    return index.filter((g) => plain(g.fr).length > 4 && s.includes(plain(g.fr))).map((g) => g.fr).slice(0, 30);
  }

  // Nom de gemme (anglais d'un guide, ou français approximatif) -> { fr, en, url } du jeu, ou null.
  async function frName(name) {
    const raw = String(name || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
    if (!raw) return null;
    const list = index || await load().catch(() => null);
    if (!list) return null;
    const q = plain(raw);
    const g = list.find((x) => plain(x.fr) === q || plain(x.en) === q) || list.find((x) => bare(x.en) === bare(q) || bare(x.fr) === bare(q));
    // garde l'anglais exact du jeu quand la demande l'avait (« Sniper's Mark » et non « Snipers Mark »)
    const en = g && g.en !== raw && bare(g.en) === bare(raw) && /[’']/.test(raw) ? raw.replace(/’/g, "'") : g && g.en;
    return g ? { fr: g.fr, en, url: `${DB}/fr/${g.slug}` } : null;
  }

  return { load, find, frName, gemList, gem, toEnglish, namesIn, ready: () => !!index, count: () => (index ? index.length : 0) };
}

module.exports = { create, parseList, parseGem, LISTS };
