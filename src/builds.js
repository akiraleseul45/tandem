'use strict';
// Bibliothèque de builds d'un jeu : chaque build proposé ou suivi est synthétisé une fois par Sonnet en
// une fiche structurée (catégorie, gemmes, mécaniques, alternatives…), rangée dans g.builds.
// Le build suivi (g.build) pointe sur l'un d'eux ; sa synthèse est redonnée à Claude à chaque question.

const CATEGORIES = ['Leveling', 'Fin de jeu', 'Boss', 'Nettoyage rapide', 'Budget', 'Défensif', 'Hardcore / SSF', 'Autre'];
const MAX = 24;

const SYNTH_PROMPT = `Tu fais la synthèse d'un build de jeu vidéo pour un joueur francophone qui va le suivre, à partir des sources fournies (guide, fiche, conversation). Réponds uniquement par un bloc \`\`\`build contenant du JSON valide, sans autre texte :
{"titre": "nom court du build", "categorie": "une de : ${CATEGORIES.join(' | ')}", "classe": "…", "ascendance": "…", "aptitude": "aptitude principale", "style": "3 à 6 mots (ex. arc, foudre, à distance)", "resume": "2 phrases : l'idée du build et pourquoi il marche",
"difficulte": "facile | moyen | exigeant", "budget": "faible | moyen | élevé",
"forces": ["…"], "faiblesses": ["…"],
"etapes": [{"de": 1, "a": 12, "titre": "Acte 1", "texte": "quoi prendre et faire à ces niveaux"}],
"gemmes": [{"aptitude": "nom", "role": "principale | boss | mobilité | défense | utilitaire", "soutiens": ["dans l'ordre d'importance"], "note": "quand / pourquoi"}],
"esprit": [{"gemme": "nom", "soutiens": ["…"], "note": "…"}],
"ascendance_ordre": ["point d'ascendance dans l'ordre : nom — effet en quelques mots"],
"passifs": ["priorités de l'arbre, dans l'ordre"],
"equipement": [{"emplacement": "Arme", "priorite": "stats à chercher", "unique": "objet unique utile ou vide"}],
"mecaniques": [{"titre": "…", "texte": "comment ça marche, en clair : d'où viennent les dégâts, la synergie entre les gemmes, l'ascendance et les objets, ce qu'il faut comprendre"}],
"jouer": ["rotation, combo, placement, quoi faire contre un boss"],
"alternatives": [{"titre": "…", "categorie": "une des catégories", "idee": "ce qui change par rapport à ce build", "pour": "quand la choisir"}],
"erreurs": ["erreurs fréquentes à éviter"],
"questions": ["3 questions courtes que le joueur pourrait poser sur ce build"]}
Règles : noms exacts des gemmes, en anglais comme dans le guide si tu n'es pas sûr du nom français (Tandem les traduira). Les niveaux de "etapes" sont des niveaux de personnage. Mets dans "mecaniques" 3 à 6 points qui expliquent vraiment le build. Mets 2 à 4 "alternatives" réalistes, dont si possible une plus défensive et une moins chère. N'invente rien que les sources ne disent pas ou qui contredit le jeu : laisse un tableau vide plutôt.`;

// L'atelier : un build complet sur mesure, à partir des choix du joueur et des vrais personnages de poe.ninja.
const FORGE_PROMPT = `Tu es un spécialiste de la théorie des builds de Path of Exile 2 (version 1.0). Tu construis un build COMPLET et sur mesure pour un joueur francophone, à partir de ses choix et d'un dossier de données réelles : ce que font les joueurs du classement poe.ninja qui ont fait les mêmes choix (répartitions des gemmes, soutiens, esprit, passifs clés, objets uniques) et plusieurs de leurs personnages lus en entier (chaque gemme avec ses soutiens dans l'ordre, vie, défenses, résistances, DPS).
Méthode :
1. Pars des vrais personnages : reprends les combinaisons gemme + soutiens que les meilleurs utilisent vraiment, et les pourcentages des répartitions. Ne propose une gemme absente du dossier que si tu es certain qu'elle existe dans la 1.0 ; sinon ne la mets pas.
2. Adapte aux choix du joueur : objectif, budget, mode (en hardcore, plus de défense ; en SSF, rien qui dépende d'un unique introuvable), défense préférée, difficulté voulue, remarques libres.
3. Va loin : progression du niveau 1 à la fin de jeu, ordre des points d'ascendance, arbre, stats à viser, couches de défense, équipement par palier de budget, rotation contre les boss, erreurs fréquentes.
   Leveling détaillé : dans CHAQUE étape, "gemmes" liste toutes les aptitudes à porter à ce moment avec leurs soutiens. Respecte la « Disponibilité des gemmes » du dossier : une aptitude n'apparaît pas avant le niveau indiqué. Avant, mets une aptitude de palier bas jouable avec l'arme (liste du dossier) et écris dans "en_attendant" ce qu'elle remplace et à quel niveau passer à la gemme du build. Pareil pour les soutiens de rang élevé : un soutien de rang plus bas ou un autre soutien en attendant.
   Arbre : choisis dans "arbre_ref" le numéro du personnage lu dont l'arbre sert de modèle (celui qui colle le mieux aux choix du joueur). Dans chaque étape, "notables" donne les passifs notables et clés de voûte de CE personnage à prendre pendant l'étape, dans l'ordre, avec leurs noms anglais exacts tels que dans le dossier. À la dernière étape, tous ses notables sont placés. Respecte les points : un personnage a environ (niveau − 1) points de passif, plus quelques points bonus donnés par des quêtes de la campagne ; le dossier donne, pour chaque notable, le nombre de points pour l'atteindre depuis le départ. À la fin d'une étape, le plus loin des notables placés ne doit pas demander plus de points que le personnage n'en a. "arbre" explique en clair la direction à prendre dans l'arbre à ces niveaux.
4. Variantes : 3 ou 4 builds alternatifs COMPLETS en résumé, chacun avec son aptitude, ses gemmes et soutiens et ce qu'il faut changer : au moins une plus défensive, une moins chère, une meilleure en boss ou en nettoyage, et une autre aptitude avec la même arme si le dossier en montre une.
5. Justifie avec les chiffres : dans "preuves", 3 à 6 constats tirés du dossier (« 8 des 10 premiers prennent X », « EHP médian 9 k »).
Réponds uniquement par un bloc \`\`\`build contenant du JSON valide, sans autre texte :
{"titre": "nom court", "categorie": "une de : ${CATEGORIES.join(' | ')}", "classe": "nom français de la classe", "ascendance": "nom anglais de l'ascendance", "aptitude": "aptitude principale (nom anglais du dossier)", "arme": "arme", "style": "3 à 6 mots", "resume": "3 phrases : l'idée, pourquoi ça marche, pour qui",
"difficulte": "facile | moyen | exigeant", "budget": "faible | moyen | élevé",
"forces": ["…"], "faiblesses": ["…"], "preuves": ["constat chiffré tiré du dossier"],
"arbre_ref": 1,
"etapes": [{"de": 1, "a": 8, "titre": "Début de l'acte 1", "texte": "ce qu'on fait et pourquoi", "gemmes": [{"aptitude": "…", "role": "…", "soutiens": ["…"]}], "en_attendant": "ce qui remplace provisoirement les gemmes du build, et quand changer", "notables": ["noms anglais exacts"], "arbre": "direction dans l'arbre", "objets": "quoi porter ou chercher"}],
"gemmes": [{"aptitude": "nom", "role": "principale | boss | mobilité | défense | utilitaire | déclencheur", "soutiens": ["dans l'ordre d'importance, jusqu'à 5"], "note": "quand / pourquoi"}],
"esprit": [{"gemme": "nom", "soutiens": ["…"], "note": "…"}],
"ascendance_ordre": ["nom du point — effet en quelques mots"],
"passifs": ["priorités de l'arbre, dans l'ordre, avec les passifs clés"],
"stats_cibles": [{"stat": "Vie | Résistances | Armure | Esprit | …", "valeur": "objectif de fin de jeu, et en campagne si utile"}],
"defenses": ["chaque couche de défense et comment l'obtenir"],
"equipement": [{"emplacement": "Arme", "priorite": "stats à chercher", "unique": "objet unique utile ou vide"}],
"paliers": [{"titre": "Départ (peu de monnaie) | Milieu | Fin de jeu", "texte": "ce qu'on achète ou fabrique, et ce que ça change"}],
"mecaniques": [{"titre": "…", "texte": "d'où viennent les dégâts, les synergies, ce qu'il faut comprendre"}],
"jouer": ["rotation, combo, placement, boss"],
"alternatives": [{"titre": "…", "categorie": "une des catégories", "aptitude": "aptitude principale", "arme": "arme si elle change", "perso": "numéro du personnage lu le plus proche, ou 0", "idee": "ce qui change et pourquoi", "pour": "quand la choisir", "gemmes": [{"aptitude": "…", "soutiens": ["…"]}], "changer": ["passifs, objets, esprit à changer"]}],
"erreurs": ["…"], "questions": ["3 questions courtes que le joueur pourrait poser"]}
Règles : noms des gemmes et des passifs en anglais exactement comme dans le dossier (Tandem les traduit en français du jeu). Les niveaux de "etapes" sont des niveaux de personnage, 7 à 10 étapes du niveau 1 à la fin de jeu, serrées au début (1-4, 4-8, 8-13…) où les gemmes changent souvent. 4 à 6 "mecaniques". Si le dossier dit que personne ne joue ce choix, dis-le dans le résumé, reste prudent et appuie-toi sur les personnages les plus proches. N'invente ni chiffre, ni gemme, ni objet.`;

const str = (v, n = 300) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
const arr = (v, n = 12) => (Array.isArray(v) ? v.slice(0, n) : []);
const strs = (v, n = 12, len = 300) => arr(v, n).map((x) => str(x, len)).filter(Boolean);
const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(100, Math.round(+v)) : null);

function category(c) {
  const s = str(c, 40).toLowerCase();
  return CATEGORIES.find((x) => x.toLowerCase() === s) || CATEGORIES.find((x) => s && x.toLowerCase().startsWith(s.slice(0, 4))) || 'Autre';
}

// Le JSON renvoyé par Claude -> synthèse propre (tout est optionnel, rien d'autre ne passe).
function clean(o) {
  if (!o || typeof o !== 'object') return null;
  const s = {
    titre: str(o.titre, 90), categorie: category(o.categorie), classe: str(o.classe, 40), ascendance: str(o.ascendance, 40),
    aptitude: str(o.aptitude, 60), style: str(o.style, 60), resume: str(o.resume, 500),
    difficulte: str(o.difficulte, 20), budget: str(o.budget, 20),
    forces: strs(o.forces, 6, 200), faiblesses: strs(o.faiblesses, 6, 200),
    etapes: arr(o.etapes, 12).map((e) => e && { de: num(e.de), a: num(e.a), titre: str(e.titre, 60), texte: str(e.texte, 600),
      gemmes: arr(e.gemmes, 8).map((g) => g && { aptitude: str(g.aptitude, 60), role: str(g.role, 30), soutiens: strs(g.soutiens, 5, 60) }).filter((g) => g && g.aptitude),
      en_attendant: str(e.en_attendant, 500), notables: strs(e.notables, 20, 60), arbre: str(e.arbre, 400), objets: str(e.objets, 300) }).filter((e) => e && (e.titre || e.texte)),
    arbre_ref: num(o.arbre_ref), pace: o.pace && typeof o.pace === 'object' ? { moved: num(o.pace.moved) || 0, spent: num(o.pace.spent) || 0 } : null,
    gemmes: arr(o.gemmes, 10).map((g) => g && { aptitude: str(g.aptitude, 60), role: str(g.role, 30), soutiens: strs(g.soutiens, 6, 60), note: str(g.note, 240) }).filter((g) => g && g.aptitude),
    esprit: arr(o.esprit, 6).map((g) => g && { gemme: str(g.gemme, 60), soutiens: strs(g.soutiens, 5, 60), note: str(g.note, 240) }).filter((g) => g && g.gemme),
    ascendance_ordre: strs(o.ascendance_ordre, 8, 160), passifs: strs(o.passifs, 10, 200),
    equipement: arr(o.equipement, 12).map((e) => e && { emplacement: str(e.emplacement, 30), priorite: str(e.priorite, 240), unique: str(e.unique, 80) }).filter((e) => e && (e.emplacement || e.priorite)),
    mecaniques: arr(o.mecaniques, 8).map((m) => m && { titre: str(m.titre, 80), texte: str(m.texte, 700) }).filter((m) => m && m.texte),
    jouer: strs(o.jouer, 8, 300),
    alternatives: arr(o.alternatives, 5).map((a) => a && { titre: str(a.titre, 80), categorie: category(a.categorie), idee: str(a.idee, 400), pour: str(a.pour, 200), aptitude: str(a.aptitude, 60), arme: str(a.arme, 50),
      gemmes: arr(a.gemmes, 5).map((g) => g && { aptitude: str(g.aptitude, 60), soutiens: strs(g.soutiens, 5, 60) }).filter((g) => g && g.aptitude), changer: strs(a.changer, 6, 220), perso: num(a.perso) }).filter((a) => a && a.titre),
    erreurs: strs(o.erreurs, 6, 220), questions: strs(o.questions, 4, 120),
    arme: str(o.arme, 50), preuves: strs(o.preuves, 6, 240), defenses: strs(o.defenses, 8, 260),
    stats_cibles: arr(o.stats_cibles, 10).map((x) => x && { stat: str(x.stat, 40), valeur: str(x.valeur, 160) }).filter((x) => x && x.stat && x.valeur),
    paliers: arr(o.paliers, 4).map((x) => x && { titre: str(x.titre, 60), texte: str(x.texte, 600) }).filter((x) => x && x.texte),
  };
  return s.titre || s.gemmes.length || s.resume ? s : null;
}

function parse(text) {
  const m = /```(?:build|json)?\s*([\s\S]*?)```/.exec(text || '') || [null, text];
  const body = String(m[1] || '');
  const a = body.indexOf('{'), b = body.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return clean(JSON.parse(body.slice(a, b + 1))); } catch { return null; }
}

// Synthèse -> texte compact pour les consignes de Claude (le build suivi).
function toText(s, max = 6000) {
  if (!s) return '';
  const L = [];
  L.push(`${s.titre}${s.categorie ? ` — ${s.categorie}` : ''}${s.classe ? ` — ${[s.classe, s.ascendance].filter(Boolean).join(' / ')}` : ''}. ${s.resume}`);
  if (s.gemmes.length) L.push(`Gemmes : ${s.gemmes.map((g) => `${g.aptitude}${g.role ? ` (${g.role})` : ''}${g.soutiens.length ? ` + ${g.soutiens.join(', ')}` : ''}`).join(' ; ')}`);
  if (s.esprit.length) L.push(`Esprit : ${s.esprit.map((g) => `${g.gemme}${g.soutiens.length ? ` + ${g.soutiens.join(', ')}` : ''}`).join(' ; ')}`);
  const gl = (gs) => gs.map((g) => `${g.aptitude}${g.soutiens.length ? `+${g.soutiens.join('+')}` : ''}`).join(', ');
  if (s.etapes.length) L.push(`Étapes : ${s.etapes.map((e) => `${e.de || e.a ? `niv. ${e.de || '?'}-${e.a || '?'} ` : ''}${e.titre} : ${e.texte}${e.gemmes && e.gemmes.length ? ` [gemmes : ${gl(e.gemmes)}]` : ''}${e.en_attendant ? ` [en attendant : ${e.en_attendant}]` : ''}${e.notables && e.notables.length ? ` [notables : ${e.notables.join(', ')}]` : ''}`).join(' | ')}`);
  if (s.ascendance_ordre.length) L.push(`Ascendance : ${s.ascendance_ordre.join(' → ')}`);
  if (s.passifs.length) L.push(`Passifs : ${s.passifs.join(' ; ')}`);
  if (s.equipement.length) L.push(`Équipement : ${s.equipement.map((e) => `${e.emplacement} : ${e.priorite}${e.unique ? ` (unique : ${e.unique})` : ''}`).join(' ; ')}`);
  if (s.mecaniques.length) L.push(`Comment il marche : ${s.mecaniques.map((m) => `${m.titre} — ${m.texte}`).join(' ')}`);
  if (s.jouer.length) L.push(`Jouer : ${s.jouer.join(' ; ')}`);
  if (s.stats_cibles && s.stats_cibles.length) L.push(`Stats à viser : ${s.stats_cibles.map((x) => `${x.stat} ${x.valeur}`).join(' ; ')}`);
  if (s.defenses && s.defenses.length) L.push(`Défenses : ${s.defenses.join(' ; ')}`);
  if (s.paliers && s.paliers.length) L.push(`Équipement par budget : ${s.paliers.map((p) => `${p.titre} : ${p.texte}`).join(' | ')}`);
  if (s.faiblesses.length) L.push(`Faiblesses : ${s.faiblesses.join(' ; ')}`);
  if (s.alternatives.length) L.push(`Alternatives : ${s.alternatives.map((a) => `${a.titre} (${a.categorie}) : ${a.idee}`).join(' ; ')}`);
  return L.join('\n').slice(0, max);
}

// Noms de gemmes -> noms français du jeu (poe2db), avec le lien de leur page.
async function frenchify(s, frName) {
  if (!s || typeof frName !== 'function') return s;
  const links = {}, unknown = new Set();
  const tr = async (n) => {
    const r = await frName(n).catch(() => null);
    if (!r) { if (n) unknown.add(n); return n; }
    links[r.fr] = r.url;
    return r.fr;
  };
  for (const g of s.gemmes) { g.aptitude = await tr(g.aptitude); g.soutiens = await Promise.all(g.soutiens.map(tr)); }
  for (const g of s.esprit) { g.gemme = await tr(g.gemme); g.soutiens = await Promise.all(g.soutiens.map(tr)); }
  for (const e of s.etapes || []) for (const g of e.gemmes || []) { g.aptitude = await tr(g.aptitude); g.soutiens = await Promise.all(g.soutiens.map(tr)); }
  for (const a of s.alternatives || []) {
    if (a.aptitude) a.aptitude = await tr(a.aptitude);
    for (const g of a.gemmes || []) { g.aptitude = await tr(g.aptitude); g.soutiens = await Promise.all(g.soutiens.map(tr)); }
  }
  if (s.aptitude) s.aptitude = await tr(s.aptitude);
  s.liens = links;
  s.inconnues = [...unknown].slice(0, 12); // noms que poe2db ne connaît pas : à vérifier
  return s;
}

// Une entrée de bibliothèque à partir du build suivi (même guide ou même fiche = même entrée).
function keyOf(b) { return b.url ? `url:${b.url}` : b.ficheId ? `fiche:${b.ficheId}` : `titre:${(b.title || '').toLowerCase()}`; }

function upsert(g, b) {
  g.builds = Array.isArray(g.builds) ? g.builds : [];
  const key = keyOf(b);
  let e = g.builds.find((x) => x.key === key);
  if (!e) {
    e = { id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, key, at: Date.now(), synth: null, status: 'pending' };
    g.builds.unshift(e);
    for (const old of g.builds.splice(MAX)) if (g.build && g.build.id === old.id) delete g.build.id;
  }
  Object.assign(e, { title: b.title || e.title || 'Build', url: b.url || e.url || '', ficheId: b.ficheId || e.ficheId || null, from: b.from || e.from || '', seen: Date.now() });
  if (b.wish && !e.wish) e.wish = String(b.wish).slice(0, 200);
  b.id = e.id;
  return e;
}

// Ce que le panneau reçoit (la synthèse entière : quelques Ko par build).
function list(g) {
  return (Array.isArray(g.builds) ? g.builds : []).map((e) => ({
    id: e.id, title: (e.synth && e.synth.titre) || e.title, url: e.url, ficheId: e.ficheId, at: e.at, status: e.status, error: e.error || '',
    category: e.category || (e.synth && e.synth.categorie) || 'Autre', wish: e.wish || '', done: e.done || [], meta: e.meta || null, synth: e.synth,
    forge: e.forge || null, sources: e.sources || [], stage: e.stage || '',
    trees: (e.trees || []).map(({ code, ...t }) => ({ ...t, hasCode: !!code })), // le code (quelques Ko) se demande à part followed: !!(g.build && g.build.id === e.id),
  }));
}

module.exports = { CATEGORIES, SYNTH_PROMPT, FORGE_PROMPT, clean, parse, toText, frenchify, keyOf, upsert, list };
