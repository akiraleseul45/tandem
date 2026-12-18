'use strict';
// Règles robots.txt des sites lus par Tandem.
//
// Tandem lit des pages à ta demande pour les donner à Claude : il suit donc les règles écrites pour lui
// (« Tandem ») et pour l'agent de Claude qui lit le web à la demande d'un utilisateur (« Claude-User »).
// Un site qui interdit ces agents, ou qui refuse que ses pages servent de réponse à une IA
// (Content-Signal: ai-input=no), n'est pas lu : Tandem le dit et propose de l'ouvrir toi-même.
// Norme suivie : RFC 9309 (groupe le plus précis, règle la plus longue, Allow gagne à égalité).

const TOKENS = ['tandem', 'claude-user'];

function parse(text) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent || !cur) { cur = { agents: [], rules: [], signals: {} }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' || key === 'disallow') { if (val) cur.rules.push({ allow: key === 'allow', path: val }); } else if (key === 'content-signal') {
      for (const part of val.split(',')) {
        const [k, v] = part.split('=').map((s) => (s || '').trim().toLowerCase());
        if (k) cur.signals[k] = v;
      }
    }
  }
  return groups;
}

// Les groupes qui s'appliquent à un agent : ceux qui le nomment, sinon ceux de « * ».
function groupsFor(groups, token) {
  const named = groups.filter((g) => g.agents.includes(token));
  return named.length ? named : groups.filter((g) => g.agents.includes('*'));
}

function patternRe(p) {
  const end = p.endsWith('$');
  const body = (end ? p.slice(0, -1) : p).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${end ? '$' : ''}`);
}

function decide(groups, token, target) {
  let best = null;
  for (const g of groupsFor(groups, token)) {
    for (const r of g.rules) {
      let p = r.path;
      try { p = decodeURI(p); } catch { /* tel quel */ }
      if (!patternRe(p).test(target)) continue;
      if (!best || p.length > best.len || (p.length === best.len && r.allow)) best = { len: p.length, allow: r.allow };
    }
  }
  return best ? best.allow : true;
}

// { ok, reason } pour une adresse, d'après le texte du robots.txt de son site.
function check(text, url) {
  const groups = parse(text);
  let target;
  try { const u = new URL(url); target = decodeURI(u.pathname + u.search); } catch { return { ok: true }; }
  for (const t of TOKENS) {
    const gs = groupsFor(groups, t);
    if (gs.some((g) => g.signals['ai-input'] === 'no')) return { ok: false, reason: 'ai-input' };
    if (!decide(groups, t, target)) return { ok: false, reason: t };
  }
  return { ok: true };
}

module.exports = { parse, check, TOKENS };
