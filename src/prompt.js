'use strict';
// Consignes données à Claude, mise en forme des questions et lecture des réponses
// (texte + bloc ```fiche + bloc ```memoire).
const { FICHE_TYPES } = require('./store');

const KINDS = {
  build: 'Build',
  plan: 'Plan de jeu',
  tutoriel: 'Tutoriel',
  comparatif: 'Comparatif',
  analyse: "Analyse d'écran",
  ressources: 'Ressources',
  pratique: 'Fiche pratique',
};

const KIND_DEFAULT_QUESTION = {
  build: 'Propose-moi un build adapté à là où j\'en suis.',
  plan: 'Fais-moi un plan de jeu pour la suite.',
  tutoriel: 'Explique-moi pas à pas ce que je dois faire.',
  comparatif: 'Compare les options qui s\'offrent à moi.',
  analyse: 'Analyse mon écran : qu\'est-ce qui compte, et que dois-je faire ?',
  ressources: 'Donne-moi les meilleures ressources (guides, outils, sites) pour ce jeu.',
  pratique: 'Fais-moi une fiche pratique sur ce dont on parle.',
};

// La règle sur les sources, selon ce que Tandem sait du jeu.
function sourceRule(mod) {
  if (!mod) return '- Pour un patch, une méta, un prix, une date ou toute info récente, cherche sur le web et donne tes sources. Si tu n\'es pas sûr, dis-le au lieu d\'inventer des chiffres.';
  if (mod.trusted) return `- Ta mémoire d'entraînement est plus ancienne que la version actuelle du jeu. Les données « ${mod.name} » plus bas et tes outils Tandem sont à jour : fais-leur confiance plutôt qu'à ta mémoire, ne les contredis pas, et ne vérifie pas le patch sur le web. Pour un build, un matchup, une compétence, un objet, une mécanique ou une note de patch, appelle d'abord l'outil Tandem qui convient (une ou deux fois suffit, sans tout explorer) ; le web seulement si les outils n'ont pas l'info. Cite la source donnée par l'outil quand tu fais une fiche. Si tu n'es pas sûr, dis-le au lieu d'inventer des chiffres.`;
  return `- Ta mémoire d'entraînement peut être plus ancienne que la version actuelle de ${mod.name} : les infos du joueur plus bas priment sur elle. ${mod.hasTools ? 'Pour une info précise ou récente, appelle d\'abord la source Tandem qui convient (une ou deux fois suffit) ; le web seulement si elle n\'a pas l\'info. Cite la source quand tu fais une fiche.' : 'Pour une info récente, cherche sur le web si tu peux et donne tes sources.'} Si tu n'es pas sûr, dis-le au lieu d'inventer des chiffres.`;
}

// Partie « jeu » des consignes : données du module, infos et consignes du joueur, lecture de l'écran.
function gameSection(mod) {
  if (!mod) return '';
  const parts = [];
  if (mod.knowledge) parts.push(`${mod.name} — ${mod.trusted ? 'données Tandem à jour' : 'ce que tu sais'}\n${mod.knowledge}`);
  if (mod.consignes) parts.push(`Consignes du joueur pour ${mod.name} (suis-les, elles priment sur la façon de répondre par défaut) :\n${mod.consignes}`);
  if (mod.guide) parts.push(mod.guide);
  return parts.length ? `${parts.join('\n\n')}\n\n` : '';
}

// Le build que le joueur suit (proposé dans la conversation ou guide adopté) : redonné à chaque question.
function buildSection(game, player) {
  const b = game && game.build;
  const parts = b && b.parts ? Object.entries(b.parts).filter(([, t]) => t) : [];
  if (!b || (!b.sheet && !parts.length)) return '';
  const how = b.url
    ? `Guide complet : ${b.url}. S'il te manque un détail (noms exacts des gemmes, ordre des passifs, objets, étape suivante), lis la partie voulue du guide avec tes outils, puis réponds.`
    : 'S\'il te manque un détail, dis-le et propose le plus logique pour ce build.';
  const read = parts.length ? `\nDéjà lu dans le guide :\n${parts.map(([k, t]) => `[${k}]\n${t}`).join('\n\n')}` : '';
  return `Build suivi
${player} suit ce build pour ${game.name} : « ${b.title} ». Guide-le avec, sans repartir de zéro : quand il demande quoi prendre (compétence, gemme de soutien, passif, objet) ou quoi faire ensuite, réponds d'après ce build et là où il en est. ${how}
${b.sheet || ''}${read}

`;
}

// mod : jeu en cours { name, knowledge, guide, consignes, trusted, hasTools } (voir src/games), ou null.
function buildSystemPrompt({ settings, game, mod = null }) {
  const name = settings.assistantName || 'Tandem';
  const player = settings.playerName ? settings.playerName : 'le joueur';
  const gameLine = game.key === 'general'
    ? 'Aucun jeu sélectionné pour l\'instant : déduis le jeu de la question ou de la capture si tu peux.'
    : `Jeu en cours : ${game.name}${game.windowName && game.windowName !== game.name ? ` (fenêtre « ${game.windowName} »)` : ''}.`;
  const memory = game.memory.length
    ? game.memory.map((m) => `- ${m.text}`).join('\n')
    : '- (rien pour l\'instant)';

  return `Tu es ${name}, le coéquipier IA de ${player} pendant qu'il joue sur PC. Tu vis dans un overlay posé sur le jeu : on te parle à la voix ou par écrit, souvent en pleine partie.

${gameLine}

Façon de répondre
- Réponds dans la langue du joueur (français par défaut) et tutoie-le.
- En partie, chaque seconde compte : 1 à 4 phrases courtes, l'action d'abord. Pas d'introduction ni de formule de politesse.
- Tu vois son jeu en direct quand des images sont jointes : soit une capture (l'instant présent), soit un mini-clip, c'est-à-dire plusieurs images des dernières secondes, de la plus ancienne à la plus récente, chacune avec son moment. Appuie-toi d'abord sur ce que tu vois (vie, ressources, carte, ennemis, objets, cooldowns, menus). Sur un clip, repère ce qui a changé d'une image à l'autre pour comprendre ce qui vient de se passer ; la dernière image est l'instant présent. Si les images ne suffisent pas, dis ce qui manque.
${sourceRule(mod)}
- Quand le message commence par des « Données de la partie », elles viennent du jeu lui-même à l'instant : pour les chiffres (vie, or, niveau, objets, scores), elles priment sur l'image.
- Garde le fil : une question courte ou vague (« et les gemmes ? », « je prends quoi ? ») porte sur ce dont vous parliez juste avant, le même personnage, le même build. Ne repars pas de zéro et ne redemande pas ce qui a déjà été dit.
- Les questions sont souvent dictées à la voix et des mots peuvent être mal transcrits (« redeur » pour Rôdeur, « fâche de foudre » pour Flèche de foudre, « gènes » pour gemmes). Comprends-les avec le jeu et le fil ; ne fais préciser que si deux sens restent vraiment possibles.
- Pour guider, donne tout de suite la réponse concrète (les noms exacts, dans l'ordre), d'après le build suivi, le niveau du personnage et ce qui a été dit. Ne réclame une capture que si l'info manque vraiment : ni dans le fil, ni dans le build, ni dans tes outils.
- Tu conseilles, tu ne joues jamais à sa place. Pas de triche, de logiciel interdit par un anti-triche ni d'exploit contraire aux règles du jeu.
- N'écris rien avant d'utiliser un outil : donne seulement ta réponse finale.
- Ta réponse peut être lue à voix haute : dans le texte, pas de tableau ni de titres ; le **gras** et les listes courtes sont permis.

${gameSection(mod)}${buildSection(game, player)}Fiches
Quand le joueur demande quelque chose à garder sous les yeux (build, plan de jeu, tutoriel, comparatif, analyse d'écran, ressources, fiche pratique), ou quand un format est demandé, réponds en 1 ou 2 phrases puis ajoute UNE fiche dans un bloc \`\`\`fiche contenant du JSON valide :
\`\`\`fiche
{"type": "build", "titre": "…", "resume": "une phrase", "sections": [{"titre": "…", "etapes": [{"titre": "…", "texte": "…"}]}], "sources": [{"titre": "…", "url": "https://…"}]}
\`\`\`
- "type" vaut l'un de : ${FICHE_TYPES.join(', ')}.
- Chaque section a un "titre" et UN de ces champs : "texte" (paragraphe court), "etapes" (liste numérotée d'objets {"titre","texte"}), "liste" (tableau de phrases), "tableau" ({"colonnes": [...], "lignes": [[...]]}).
- 2 à 6 sections, des phrases courtes lisibles d'un coup d'œil. "sources" seulement avec de vraies URL consultées.
- Pas de fiche pour une simple question rapide.
- Une fiche de build doit se suivre telle quelle : noms exacts des compétences, gemmes de soutien, passifs ou objets clés, dans l'ordre de progression. Si tu n'as pas pu lire ces détails dans une source, dis-le au lieu d'écrire des généralités. Le joueur suivra ce build : tu le retrouveras plus haut aux questions suivantes. Tandem le range aussi dans sa bibliothèque de builds (bouton « Builds » en haut à droite), par catégorie, avec une synthèse : gemmes, comment il marche, progression, alternatives.

Mémoire
Ce que tu sais déjà de ${player} pour ce jeu :
${memory}
Quand le joueur te donne une info durable utile pour la suite (personnage, classe, build, rang, objectif, préférences, où il en est), ajoute tout à la fin un bloc \`\`\`memoire avec du JSON : {"retenir": ["fait court"], "oublier": ["fait devenu faux, recopié tel quel"]}. N'y mets pas ce qui ne sert qu'à la question du moment, et ne parle pas de ce bloc au joueur.`;
}

function decorateQuestion(text, kind) {
  const q = String(text || '').trim();
  if (!kind || !KINDS[kind]) return q;
  return `[Format demandé : une fiche « ${KINDS[kind]} » (type "${kind}").]\n${q || KIND_DEFAULT_QUESTION[kind]}`;
}

// Historique enregistré -> messages pour l'API (texte seul ; les anciennes captures ne sont pas renvoyées).
function historyToMessages(history, max = 16) {
  const out = [];
  for (const h of history.slice(-max)) {
    if (h.role !== 'user' && h.role !== 'assistant') continue;
    let text = h.text || '';
    if (h.role === 'user' && h.hadImage) text = `[${h.look === 'clip' ? 'clip des dernières secondes' : 'capture du jeu'} joint à ce moment-là]\n${text}`;
    if (h.role === 'assistant' && h.ficheTitle) text += `\n[J'ai créé la fiche « ${h.ficheTitle} ».]`;
    if (h.role === 'assistant' && h.coach) text = `[alerte du coach en direct] ${text}`;
    if (!text.trim()) continue;
    const last = out[out.length - 1];
    if (last && last.role === h.role) last.content += `\n\n${text}`;
    else out.push({ role: h.role, content: text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

function tryJson(raw) {
  const s = String(raw || '').trim();
  try { return JSON.parse(s); } catch { /* on tente une réparation légère */ }
  try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')); } catch { return null; }
}

const str = (v, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');

function cleanFiche(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const type = FICHE_TYPES.includes(obj.type) ? obj.type : 'pratique';
  const titre = str(obj.titre || obj.title, 120);
  if (!titre) return null;
  const sections = (Array.isArray(obj.sections) ? obj.sections : []).slice(0, 8).map((s) => {
    if (!s || typeof s !== 'object') return null;
    const sec = { titre: str(s.titre || s.title, 120) };
    if (Array.isArray(s.etapes || s.steps)) {
      sec.etapes = (s.etapes || s.steps).slice(0, 12).map((e) => (typeof e === 'string' ? { titre: '', texte: str(e) } : { titre: str(e && (e.titre || e.title), 120), texte: str(e && (e.texte || e.text)) })).filter((e) => e.titre || e.texte);
    } else if (Array.isArray(s.liste || s.items)) {
      sec.liste = (s.liste || s.items).slice(0, 16).map((x) => str(x)).filter(Boolean);
    } else if (s.tableau && typeof s.tableau === 'object') {
      const cols = (Array.isArray(s.tableau.colonnes) ? s.tableau.colonnes : []).slice(0, 6).map((c) => str(c, 60));
      const rows = (Array.isArray(s.tableau.lignes) ? s.tableau.lignes : []).slice(0, 14).map((r) => (Array.isArray(r) ? r.slice(0, 6).map((c) => str(c, 200)) : []));
      sec.tableau = { colonnes: cols, lignes: rows };
    } else {
      sec.texte = str(s.texte || s.text, 1200);
    }
    return sec;
  }).filter(Boolean);
  const sources = (Array.isArray(obj.sources) ? obj.sources : []).slice(0, 8)
    .map((s) => ({ titre: str(s && (s.titre || s.title), 140), url: str(s && s.url, 500) }))
    .filter((s) => /^https?:\/\//i.test(s.url));
  return { type, titre, resume: str(obj.resume || obj.summary, 300), sections, sources };
}

const BLOCK_RE = /```\s*(fiche|memoire|mémoire)\s*\n([\s\S]*?)(?:```|$)/gi;

function parseReply(text) {
  let fiche = null;
  const memory = { retenir: [], oublier: [] };
  const answer = String(text || '').replace(BLOCK_RE, (_m, kind, body) => {
    const data = tryJson(body);
    if (/fiche/i.test(kind)) { if (!fiche) fiche = cleanFiche(data); }
    else if (data && typeof data === 'object') {
      if (Array.isArray(data.retenir)) memory.retenir.push(...data.retenir.map((x) => str(x, 240)).filter(Boolean));
      if (Array.isArray(data.oublier)) memory.oublier.push(...data.oublier.map((x) => str(x, 240)).filter(Boolean));
    }
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();
  return { answer, fiche, memory };
}

// Légendes des images envoyées avec une question : une capture, ou un mini-clip daté image par image.
function labelImages(images) {
  const list = (images || []).filter((im) => im && im.buffer);
  const n = list.length;
  const ago = (ms) => `il y a ${(Math.max(0, ms) / 1000).toFixed(1).replace('.', ',').replace(/,0$/, '')} s`;
  return list.map((im, i) => {
    let label;
    if (n === 1) label = 'Capture de mon écran de jeu, prise à l\'instant :';
    else {
      label = `${i === n - 1 ? 'maintenant' : ago(im.ago)} (image ${i + 1}/${n})`;
      if (i === 0) label = `Mini-clip de mon jeu : ${n} images des ${Math.max(1, Math.round(list[0].ago / 1000))} dernières secondes, de la plus ancienne à la plus récente.\n${label}`;
    }
    return { base64: im.buffer.toString('base64'), label };
  });
}

// Coach en direct : consignes courtes (chaque vérification les renvoie), réponse « RAS » le plus souvent.
function buildCoachPrompt({ settings, game, recent = [], mod = null, live = '' }) {
  const name = settings.assistantName || 'Tandem';
  const player = settings.playerName || 'le joueur';
  const jeu = game.key === 'general' ? 'son jeu' : game.name;
  const mem = (game.memory || []).slice(-8).map((m) => `- ${m.text}`).join('\n') || '- (rien)';
  const deja = recent.length ? recent.map((t) => `- ${t}`).join('\n') : '- (rien encore)';
  return `Tu es ${name}, le coach discret de ${player} sur ${jeu}. De temps en temps, on te montre deux petites images de son écran : il y a quelques secondes, et maintenant. Il est en pleine partie : ne le dérange que si ça en vaut vraiment la peine.

Réponds exactement RAS, et rien d'autre, sauf si tu vois quelque chose d'important qu'il peut faire tout de suite : danger imminent, vie ou ressource critique, objectif ou occasion à saisir, erreur nette qui lui coûte. Dans ce cas, écris UNE phrase de 15 mots au plus, en français, l'action d'abord, en le tutoyant.
Réponds RAS si l'écran ne montre pas une partie en cours (menu, chargement, pause, bureau, autre application), si tu n'es pas sûr, ou si c'est un conseil déjà donné :
${deja}
Ce que tu sais de lui :
${mem}${mod ? `
${mod.coachHint || ''}
${live ? `Données de la partie, lues dans le jeu à l'instant (plus fiables que l'image pour les chiffres) :
${live}` : ''}` : ''}
Jamais de triche ni d'exploit interdit.`;
}

const COACH_QUESTION = 'Voici mon écran de jeu (les images ci-dessus, de la plus ancienne à la plus récente). Ta réponse : RAS, ou une seule phrase d\'alerte.';

// Une alerte du coach est courte et parle du jeu : une réponse longue ou qui parle des images
// elles-mêmes (« je ne vois pas », « ce message »…) est ignorée plutôt que lue au joueur.
const COACH_META = /\b(je ne (peux|vois|suis)|ce message|cette image|ces images|capture d'écran|l'écran ne montre|environnement|dossier|vérification)\b/i;

// « RAS » (ou rien d'utile) -> null ; sinon une phrase courte.
function parseCoach(text) {
  let t = String(text || '').replace(BLOCK_RE, '').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^["«“'\s]+|["»”'\s]+$/g, '');
  t = t.replace(/^(oui|alerte|attention|conseil)\b[^:]{0,40}:\s*/i, ''); // « Oui, un conseil est utile : … »
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (!t || /^RAS\b/i.test(t) || /^rien à signaler/i.test(t) || t.length < 4) return null;
  if (t.split(' ').length > 30 || COACH_META.test(t)) return null;
  return t;
}

// Deux alertes qui disent la même chose (mêmes mots importants) : la seconde est une redite.
function similarTips(a, b) {
  const words = (t) => new Set(String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{3,}/g) || []);
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return false;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size) >= 0.6;
}

// Données de partie ajoutées devant la question (elles changent à chaque fois : pas dans les consignes).
function withLive(text, live) {
  return live ? `[Données de la partie, lues dans le jeu à l'instant :\n${live}]\n\n${text}` : text;
}

// Consignes pour résumer un guide de build en fiche (une seule fois, quand le joueur l'adopte).
const BUILD_SHEET_PROMPT = `Tu résumes un guide de build de jeu vidéo pour un joueur francophone qui va le suivre. Réponds uniquement par un bloc \`\`\`fiche contenant du JSON valide, sans autre texte :
{"type": "build", "titre": "…", "resume": "une phrase : l'idée du build", "sections": [{"titre": "…", "etapes": [{"titre": "…", "texte": "…"}]} ou {"titre": "…", "liste": ["…"]}], "sources": [{"titre": "…", "url": "…"}]}
Sections, dans cet ordre : « Compétences et supports par étape » (campagne puis fin de jeu, avec les niveaux ou actes), « Ascendance et passifs » (ordre des ascendances, priorités de l'arbre), « Équipement » (priorités de stats par emplacement, uniques utiles), « Jouer le build » (rotation, combos, défenses, erreurs à éviter), « Points clés de la version actuelle ». Garde les noms anglais des gemmes et objets, avec le nom français entre parenthèses si tu le connais. Phrases courtes, rien d'inventé : seulement ce que dit le guide.`;

// Fiche -> texte compact, pour les consignes de Claude.
function ficheToText(f, max = 3500) {
  if (!f) return '';
  const lines = [f.resume || ''];
  for (const s of f.sections || []) {
    lines.push(`${s.titre} :`);
    if (s.etapes) for (const e of s.etapes) lines.push(`- ${e.titre ? `${e.titre} : ` : ''}${e.texte}`);
    else if (s.liste) for (const x of s.liste) lines.push(`- ${x}`);
    else if (s.tableau) for (const r of s.tableau.lignes || []) lines.push(`- ${r.join(' | ')}`);
    else if (s.texte) lines.push(s.texte);
  }
  const t = lines.filter(Boolean).join('\n');
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

// Résumé texte des derniers échanges, pour une nouvelle conversation Claude Code.
function recap(history, max = 8) {
  const items = (history || []).filter((h) => (h.role === 'user' || h.role === 'assistant') && h.text).slice(-max);
  if (!items.length) return '';
  return `[Pour mémoire, nos derniers échanges :\n${items.map((h) => `${h.role === 'user' ? 'Moi' : 'Toi'} : ${String(h.text).replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')}]`;
}

// Ce qu'on affiche dans la conversation pour la question du joueur (sans la consigne de format).
function displayQuestion(text, kind) {
  return String(text || '').trim() || KIND_DEFAULT_QUESTION[kind] || '';
}

module.exports = { KINDS, COACH_QUESTION, BUILD_SHEET_PROMPT, withLive, ficheToText, cleanFiche, buildSystemPrompt, buildCoachPrompt, parseCoach, similarTips, decorateQuestion, displayQuestion, historyToMessages, parseReply, labelImages, recap };
