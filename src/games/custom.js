'use strict';
// Jeu ajouté par le joueur : pas de source intégrée, tout vient de son profil
// (consignes, infos, sources, lecture de l'écran). Le profil est relu à chaque fois : une modification
// s'applique tout de suite, sans redémarrer.
const { norm } = require('./util');

const short = (name) => {
  const words = String(name || '').split(/\s+/).filter(Boolean);
  if (String(name).length <= 9) return String(name);
  const acro = words.filter((w) => /^[A-Za-z0-9]/.test(w)).map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase())).join('');
  return acro.length >= 2 ? acro.slice(0, 6) : String(name).slice(0, 8);
};

function makeCustom(id, getProfile) {
  const p = () => getProfile() || { name: 'Jeu', keywords: [] };
  return {
    id,
    custom: true,
    get name() { return p().name; },
    get short() { return short(p().name); },
    coachEdge: 640,
    defaults: { on: true, web: 'auto', keywords: [], sources: [] },
    get sources() { return (p().sources || []).map((s) => `${s.nom} (${s.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]})`); },
    match(g) {
      if (!g || g.key === 'general') return false;
      const hay = norm(`${g.name} ${g.windowName || ''}`);
      const words = (p().keywords && p().keywords.length ? p().keywords : [p().name]).map(norm).filter((w) => w.length >= 2);
      return words.some((w) => hay.includes(w));
    },
    create() {
      return {
        start() {}, stop() {}, running: () => false, async refresh() {},
        status: () => ({ patch: '', live: '' }),
        knowledge: () => '',
        liveText: () => '',
        guide: '',
        coachHint: '',
        tools: [],
      };
    },
  };
}

module.exports = { makeCustom, short };
