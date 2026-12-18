'use strict';
// Profil d'un jeu : ce que le joueur règle lui-même pour guider Claude.
// - consignes : comment répondre pour ce jeu (rôle, rang, style, longueur…)
// - notes : faits à tenir pour vrais (version, méta, son perso…)
// - guide / coachHint : lecture de l'écran et ce que le coach surveille (remplacent ceux du module)
// - sources : des pages (URL) que Claude peut lire avec un outil, avec ou sans recherche
// - off : outils intégrés coupés ; web : 'auto' (si besoin) ou 'off' (jamais) pour la recherche web
const { htmlToText, title: htmlTitle, clip, grep, norm, mainHtml, pageVariants } = require('./util');

const LIMITS = { consignes: 2000, notes: 4000, guide: 2000, coachHint: 600 };
const MAX_SOURCES = 8;
const H = 3600e3;

const txt = (v, max) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const hostOf = (u) => { try { return new URL(u.replace(/\{recherche\}/g, 'x')).hostname.replace(/^www\./, ''); } catch { return ''; } };

function cleanSource(s) {
  if (!s || typeof s !== 'object') return null;
  const url = txt(s.url, 500);
  if (!/^https?:\/\/[^\s]+$/i.test(url) || !hostOf(url)) return null;
  return { nom: txt(s.nom, 40) || hostOf(url), url, usage: txt(s.usage, 240), navigateur: !!s.navigateur };
}

// Ne garde que des champs connus, aux bonnes tailles. toolNames : outils intégrés du module.
function cleanProfile(patch, { custom = false, toolNames = [], id = '' } = {}) {
  const p = patch && typeof patch === 'object' ? patch : {};
  const out = {};
  if ('on' in p) out.on = !!p.on;
  for (const k of Object.keys(LIMITS)) if (k in p) out[k] = txt(p[k], LIMITS[k]);
  if ('web' in p) out.web = p.web === 'off' ? 'off' : 'auto';
  if ('sources' in p && Array.isArray(p.sources)) out.sources = p.sources.map(cleanSource).filter(Boolean).slice(0, MAX_SOURCES);
  if ('off' in p && Array.isArray(p.off)) out.off = [...new Set(p.off.filter((n) => toolNames.includes(n)))];
  if (custom) {
    if ('name' in p) { const n = txt(p.name, 40); if (n) out.name = n; }
    if ('keywords' in p) {
      const list = Array.isArray(p.keywords) ? p.keywords : String(p.keywords || '').split(',');
      out.keywords = list.map((k) => txt(k, 40)).filter((k) => norm(k).length >= 2).slice(0, 6);
    }
  } else {
    if ('live' in p) out.live = !!p.live;
    if (id === 'lol' && ['fr', 'en'].includes(p.lang)) out.lang = p.lang;
    if (id === 'poe2' && 'guidesFr' in p) out.guidesFr = !!p.guidesFr;
    if (id === 'poe2' && typeof p.logPath === 'string' && (p.logPath.trim() === '' || /\.txt$/i.test(p.logPath.trim()))) out.logPath = p.logPath.trim().slice(0, 400);
  }
  return out;
}

// Le contenu principal d'une page plutôt que son menu : <main>, <article> ou le bloc « content ».
const toolSlug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'page';

// Lit une source du joueur : l'URL telle quelle, ou avec {recherche} remplacé ; navigateur si demandé.
// {recherche} dans le chemin de l'adresse (…/wiki/{recherche}) = un nom de page ; après « ? » = une recherche du site.
const slotInPath = (url) => { const i = url.indexOf('{recherche}'), qm = url.indexOf('?'); return i >= 0 && (qm < 0 || i < qm); };

async function readSource(web, src, recherche) {
  const q = String(recherche || '').trim();
  const slot = /\{recherche\}/.test(src.url);
  if (slot && !q) throw new Error(`La source « ${src.nom} » a besoin d'une recherche.`);
  if (!slot || src.navigateur || !slotInPath(src.url)) return readOne(web, src, q, slot ? q : null);
  // Nom de page dans l'adresse : si elle n'existe pas, on essaie quelques variantes avant d'abandonner.
  const tried = [];
  for (const v of pageVariants(q)) {
    try { return await readOne(web, src, q, v); } catch (err) {
      if (!/a répondu 404/.test(err.message)) throw err;
      tried.push(v);
    }
  }
  throw new Error(`Aucune page « ${tried.join(' », « ')} » sur ${hostOf(src.url)}. Réessaie avec le nom exact d'une page (1 à 3 mots, majuscules comprises), par exemple le nom d'une arme, d'un boss ou d'un lieu.`);
}

async function readOne(web, src, q, fill) {
  const slot = fill !== null && fill !== undefined;
  const enc = slot ? (slotInPath(src.url) ? encodeURIComponent(fill).replace(/%20/g, '_') : encodeURIComponent(fill)) : '';
  const url = slot ? src.url.replace(/\{recherche\}/g, enc) : src.url;
  let text, t;
  if (src.navigateur) {
    const page = await web.get(url, { as: 'page', minText: 200, ttl: 3 * H });
    text = page.text; t = page.title;
  } else {
    const raw = await web.get(url, { ttl: 3 * H });
    const s = typeof raw === 'string' ? raw : JSON.stringify(raw);
    const isHtml = /<\/?(html|body|div|p)\b/i.test(s.slice(0, 5000));
    text = isHtml ? htmlToText(q && !slot ? s : mainHtml(s)) : s;
    t = isHtml ? htmlTitle(s) : '';
  }
  const body = q && !slot ? (grep(text, q, { max: 4500 }) || `Rien sur « ${q} » dans cette page. Début de la page :\n${clip(text, 2000)}`) : clip(text, 5000);
  return { url, title: t, text: `${src.nom}${t ? ` (« ${t} »)` : ''} :\n${body}\nSource : ${url}` };
}

// Une source = un outil pour Claude (le nom et l'usage indiqués par le joueur servent de description).
function sourceTools(prefix, gameName, sources, web) {
  const used = new Set();
  return (sources || []).map((src) => {
    let name = `${prefix}_${toolSlug(src.nom)}`.slice(0, 60);
    for (let i = 2; used.has(name); i++) name = `${prefix}_${toolSlug(src.nom)}_${i}`.slice(0, 64);
    used.add(name);
    const slot = /\{recherche\}/.test(src.url);
    const how = !slot ? 'Sans recherche : le début de la page ; avec une recherche : seulement les passages qui en parlent.'
      : slotInPath(src.url) ? `Adresse : ${src.url}. « recherche » remplace {recherche} : c'est le NOM EXACT d'une page du site (ex. un nom d'arme, de boss, de lieu, dans la langue du site), pas une question ni une phrase.`
        : `Adresse : ${src.url}. « recherche » remplace {recherche} : quelques mots-clés, dans la langue du site.`;
    return {
      name,
      source: src,
      description: `${gameName} : ${src.nom} (${hostOf(src.url)}), source choisie par le joueur.${src.usage ? ` À utiliser pour : ${src.usage}.` : ''} ${how}`,
      schema: { type: 'object', properties: { recherche: { type: 'string', description: slot ? (slotInPath(src.url) ? 'Nom exact de la page' : 'Mots-clés à chercher') : 'Facultatif : mots à trouver dans la page' } }, ...(slot ? { required: ['recherche'] } : {}) },
      run: async (a) => (await readSource(web, src, a && a.recherche)).text,
    };
  });
}

module.exports = { LIMITS, MAX_SOURCES, cleanProfile, cleanSource, sourceTools, readSource, toolSlug };
