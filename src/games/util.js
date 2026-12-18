'use strict';
// Petits outils pour transformer des pages web en texte court, lisible par Claude.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'", '#32': ' ', '#160': ' ', '#8592': '←', '#8594': '→' };
function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (ENT[e.toLowerCase()] !== undefined) return ENT[e.toLowerCase()];
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return m;
  });
}

// HTML -> texte : une ligne par bloc, les images remplacées par leur nom entre crochets.
function htmlToText(html) {
  return decode(String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<img[^>]*\balt="([^"]+)"[^>]*>/gi, ' [$1] ')
    .replace(/<(br|hr)\b[^>]*>/gi, '\n')
    .replace(/<\/(div|li|tr|p|h\d|section|table|dd|dt|ul|ol|header|footer|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function metaDescription(html) {
  const m = String(html || '').match(/<meta\s+name="description"\s+content="([^"]*)"/i) || String(html || '').match(/<meta\s+content="([^"]*)"\s+name="description"/i);
  return m ? decode(m[1]).trim() : '';
}

function title(html) {
  const m = String(html || '').match(/<title[^>]*>([^<]*)/i);
  return m ? decode(m[1]).trim() : '';
}

// Clé de comparaison : minuscules, sans accents ni ponctuation.
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');

function clip(text, max) {
  const t = String(text || '');
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const i = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '));
  return `${cut.slice(0, i > max * 0.6 ? i + 1 : max).trim()}\n[…]`;
}

// Paragraphes qui parlent d'un mot-clé (pour fouiller de longues notes de patch sans tout envoyer).
function grep(text, query, { max = 3500, context = 1 } = {}) {
  const lines = String(text || '').split('\n');
  const words = String(query || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9']+/).filter((w) => w.length > 2);
  if (!words.length) return '';
  const low = lines.map((l) => l.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const keep = new Set();
  low.forEach((l, i) => {
    const hits = words.filter((w) => l.includes(w)).length;
    if (hits >= Math.min(words.length, 2) || (words.length === 1 && hits)) for (let j = i - context; j <= i + context; j++) if (j >= 0 && j < lines.length) keep.add(j);
  });
  const out = [];
  let last = -2, size = 0;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i > last + 1 && out.length) out.push('…');
    out.push(lines[i]);
    size += lines[i].length + 1;
    last = i;
    if (size > max) { out.push('[…]'); break; }
  }
  return out.join('\n');
}

// Sections d'un texte d'après une liste de titres (dans l'ordre où ils apparaissent).
function sections(text, heads) {
  const t = String(text || '');
  const pos = [];
  let from = 0;
  for (const hd of heads || []) {
    const i = t.indexOf(hd, from);
    if (i >= 0) { pos.push({ head: hd, at: i }); from = i + hd.length; }
  }
  return pos.map((p, k) => ({ head: p.head, text: t.slice(p.at + p.head.length, k + 1 < pos.length ? pos[k + 1].at : t.length).trim() }));
}

const fmtInt = (n) => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ');
const mmss = (sec) => { const s = Math.max(0, Math.floor(Number(sec) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Le contenu principal d'une page (sans menus ni pied de page), pour les wikis et la plupart des sites.
function mainHtml(html) {
  const m = /<main\b[\s\S]*?<\/main>/i.exec(html) || /<article\b[\s\S]*<\/article>/i.exec(html);
  if (m && htmlToText(m[0]).length > 400) return m[0];
  const i = html.search(/<[a-z]+[^>]+(?:id|class)="[^"]*\b(?:mw-parser-output|wiki-content|page-content|main-content|content-body|entry-content|post-content)\b/i);
  return i > 0 ? html.slice(i) : html;
}

const titleCase = (q) => q.split(/\s+/).map((w) => (w.length > 2 || /^[a-z]/i.test(w) === false ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

// Noms de page à essayer quand la page demandée n'existe pas : tel quel, en majuscules, puis avec moins de mots.
function pageVariants(q) {
  const words = q.split(/\s+/).filter(Boolean);
  const out = [q, titleCase(q)];
  for (let n = Math.min(words.length - 1, 2); n >= 1; n--) out.push(titleCase(words.slice(0, n).join(' ')));
  return [...new Set(out)].slice(0, 4);
}

module.exports = { decode, htmlToText, metaDescription, title, norm, clip, grep, sections, fmtInt, mmss, mainHtml, titleCase, pageVariants };
