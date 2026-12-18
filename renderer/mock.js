// Démo hors Electron : si la page est ouverte dans un simple navigateur, on simule l'appli
// avec des réponses préparées (aucun appel à Claude, aucun micro).
(() => {
  if (window.tandem) return;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('mock'));
  const listeners = { state: [], overlay: [], hotkey: [], ask: [] };
  const now = Date.now();

  // Démo PoE2 : deux builds synthétisés (un suivi), un en cours de synthèse.
  const synthLA = {
    titre: 'Flèche de foudre Deadeye', categorie: 'Leveling', classe: 'Rôdeuse', ascendance: 'Deadeye', aptitude: 'Flèche de foudre', style: 'arc, foudre, à distance',
    resume: 'Tu tires des Flèches de foudre qui rebondissent sur les groupes, et des Flèches paratonnerres posent des cibles qui renvoient la foudre. Facile à monter avec des arcs trouvés au sol.',
    difficulte: 'facile', budget: 'faible', forces: ['Nettoie vite les zones', 'Très sûr à distance'], faiblesses: ['Cible unique moyenne avant le niveau 30', 'Fragile au corps à corps'],
    etapes: [{ de: 1, a: 12, titre: 'Acte 1', texte: 'Flèche de foudre dès qu\'elle tombe ; Ricochet I dessus. Prends les nœuds de dégâts de projectile.' }, { de: 13, a: 30, titre: 'Actes 2 et 3', texte: 'Ajoute Flèche paratonnerre pour les boss. Première épreuve des Sekhemas pour Deadeye.' }, { de: 31, a: 60, titre: 'Actes 4 à 6', texte: 'Cherche un arc à dégâts de foudre ajoutés et la vitesse de déplacement aux bottes.' }],
    gemmes: [{ aptitude: 'Flèche de foudre', role: 'principale', soutiens: ['Ricochet I', 'Innervation', 'Armement élémentaire I'], note: 'Ton aptitude pour nettoyer.' }, { aptitude: 'Flèche paratonnerre', role: 'boss', soutiens: ['Durée prolongée I'], note: 'Pose 3 ou 4 tiges sur le boss puis tire dessus.' }],
    esprit: [{ gemme: 'Héraut de foudre', soutiens: [], note: 'Dès que tu as 30 d\'esprit.' }],
    ascendance_ordre: ['Projectiles éloignés — plus de dégâts à distance', 'Marque du tireur — cible unique'], passifs: ['Dégâts de projectile', 'Vitesse d\'attaque à l\'arc', 'Évasion et vie'],
    equipement: [{ emplacement: 'Arme', priorite: 'Dégâts de foudre ajoutés, vitesse d\'attaque', unique: '' }, { emplacement: 'Bottes', priorite: 'Vitesse de déplacement, résistances', unique: '' }],
    mecaniques: [{ titre: 'D\'où viennent les dégâts', texte: 'La flèche convertit les dégâts physiques de l\'arc en foudre : les bonus de foudre et d\'arc comptent tous les deux.' }, { titre: 'Le Choc', texte: 'Les gros coups de foudre choquent : la cible subit 20 % de dégâts en plus pendant 8 s.' }, { titre: 'Les paratonnerres', texte: 'Chaque Flèche de foudre qui touche une tige libère un éclair en plus : contre un boss, c\'est l\'essentiel des dégâts.' }],
    jouer: ['Reste à distance, tire en reculant', 'Contre un boss : 3 paratonnerres, puis Flèche de foudre'], alternatives: [{ titre: 'Version Pathfinder', categorie: 'Défensif', idee: 'Plus de flacons et de poison, plus solide', pour: 'si tu meurs souvent' }, { titre: 'Version sans unique', categorie: 'Budget', idee: 'Arc rare et Héraut, rien de cher', pour: 'en début de ligue' }],
    erreurs: ['Oublier de monter ses gemmes', 'Laisser ses résistances basses après l\'acte 3'], questions: ['Je mets quoi en esprit ?', 'Quand passer Deadeye ?'],
    liens: { 'Flèche de foudre': 'https://poe2db.tw/fr/Lightning_Arrow', 'Flèche paratonnerre': 'https://poe2db.tw/fr/Lightning_Rod', 'Ricochet I': 'https://poe2db.tw/fr/Chain_I', Innervation: 'https://poe2db.tw/fr/Innervate' },
  };
  const poeBuilds = [
    { id: 'b1', title: synthLA.titre, url: 'https://mobalytics.gg/poe-2/builds/lightning-arrow-deadeye', ficheId: null, at: now - 3600e3, status: 'ok', category: 'Leveling', synth: synthLA, followed: true },
    { id: 'b2', title: 'Tempête de givre Stormweaver', url: '', ficheId: null, at: now - 7200e3, status: 'ok', category: 'Fin de jeu', synth: { ...synthLA, titre: 'Tempête de givre Stormweaver', categorie: 'Fin de jeu', classe: 'Ensorceleuse', ascendance: 'Stormweaver', aptitude: 'Bombe de givre', style: 'sorts, froid', resume: 'Des sorts de froid qui gèlent les groupes ; très fort en cartes.', liens: {} }, followed: false },
    { id: 'b4', title: 'Amazone Lance de foudre', url: '', ficheId: null, at: now - 1800e3, status: 'ok', category: 'Fin de jeu', followed: false,
      forge: { classe: 'Huntress', arme: 'Spear / Buckler', objectif: 'Fin de jeu', budget: 'moyen', mode: 'softcore' },
      sources: [{ titre: 'poe.ninja — Amazon · Lance + targe', url: 'https://poe.ninja/poe2/builds/conquerorsofwraeclast?class=Amazon' }],
      trees: [{ perso: 1, label: 'Amazon niv. 69 — Lightning Spear', url: 'https://poe.ninja/poe2/builds/conquerorsofwraeclast/character/Gajna-0961/Noli_bleeding', cls: 'Huntress', asc: 'Amazon', version: '1_0', hasCode: true, treeUrl: 'https://www.pathofexile.com/passive-skill-tree/',
        nodes: [55, 528, 1773, 4238, 4313, 4378, 5227, 5704, 6330, 6789, 8510, 9227, 9240, 9275, 9294, 10265, 10576, 11774, 11882, 13030, 13783, 13895, 14418, 15207, 16602, 17316, 17854, 17955, 18910, 18923, 19337, 19767, 19808, 20952, 21225, 21349, 22817, 22962, 24525, 24786, 24922, 26308, 27017, 28050, 28268, 28992, 30657, 30695, 33838, 34201, 35223, 35234, 35901, 36298, 36630, 36677, 37220, 38369, 38463, 40244, 40918, 41008, 41736, 42460, 42714, 43263, 46071, 46182, 46402, 46688, 46882, 50342, 50459, 51213, 55680, 55724, 56270, 56651, 56729, 57517, 58513, 58644, 58848, 60034, 60173, 60505, 60735, 61104, 61112, 61976, 62166, 62464, 62986, 63086, 63888, 64492, 64747, 65059] }],
      synth: { ...synthLA, titre: 'Amazone Lance de foudre', categorie: 'Fin de jeu', classe: 'Chasseresse', ascendance: 'Amazon', aptitude: 'Lance de foudre', arme: 'Lance + targe', style: 'lance, foudre, distance', liens: {}, arbre_ref: 1,
        resume: 'Tu lances des lances de foudre qui rebondissent sur les groupes. L\'Amazone ajoute des coups critiques et de la pénétration.',
        etapes: [
          { de: 1, a: 4, titre: 'Début de l\'acte 1', texte: 'Tu n\'as pas encore Lance de foudre : tu joues avec ce que donne la lance.', gemmes: [{ aptitude: 'Lancer de lance', soutiens: [] }, { aptitude: 'Parade', soutiens: [] }], en_attendant: 'Lancer de lance remplace Lance de foudre (palier 3, vers le niveau 6). Garde la première gemme brute de niveau 3 pour elle.', notables: [], arbre: 'Petits passifs de dégâts de projectile vers la droite du départ.', objets: 'Une lance avec des dégâts physiques, n\'importe laquelle.' },
          { de: 4, a: 8, titre: 'Fin de l\'acte 1', texte: 'Premiers soutiens.', gemmes: [{ aptitude: 'Lancer de lance', soutiens: ['Brutalité I'] }, { aptitude: 'Râtissage', soutiens: [] }], en_attendant: 'Râtissage (palier 3) pour les boss jusqu\'à Lance de foudre.', notables: ['Focused Thrust', 'Precise Point'], arbre: 'Va chercher les deux premiers notables de lance.', objets: 'Bottes avec vitesse de déplacement.' },
          { de: 8, a: 20, titre: 'Acte 2', texte: 'Lance de foudre devient l\'aptitude principale.', gemmes: [{ aptitude: 'Lance de foudre', soutiens: ['Infusion de foudre I', 'Brutalité I'] }, { aptitude: 'Parade', soutiens: [] }], en_attendant: 'Brutalité I en attendant un soutien de rang 2.', notables: ['Versatile Arms', 'Javelin'], arbre: 'Remonte vers les notables de javelot.', objets: 'Résistances au feu pour les boss de l\'acte 2.' },
          { de: 20, a: 40, titre: 'Actes 3 et 4', texte: 'Défense et vitesse.', gemmes: [{ aptitude: 'Lance de foudre', soutiens: ['Infusion de foudre I', 'Coups rapides I', 'Brutalité II'] }], en_attendant: '', notables: ['Escape Strategy', 'Escape Velocity', 'Careful Consideration'], arbre: 'Évasion et vitesse au centre.', objets: 'Targe avec évasion et vie.' },
          { de: 40, a: 65, titre: 'Interlude et fin de campagne', texte: 'Le build prend forme.', gemmes: [{ aptitude: 'Lance de foudre', soutiens: ['Infusion de foudre II', 'Coups rapides II', 'Brutalité II'] }], notables: ['Precision Salvo', 'Honed Instincts', 'Practised Hunter', 'Strike Fast', 'Roll and Strike'], arbre: 'Les notables de précision.', objets: '' },
          { de: 65, a: 100, titre: 'Fin de jeu', texte: 'Ailments et dégâts dans la durée.', gemmes: [{ aptitude: 'Lance de foudre', soutiens: ['Infusion de foudre II', 'Coups rapides II', 'Brutalité II', 'Envenimement'] }], notables: ['Barbed Head', 'Vile Wounds', 'Wasting', 'Fast Acting Toxins', 'Intense Dose', 'Staggering Wounds', 'Non Lethal', 'The Spring Hare', 'The Quick Fox', 'Thrill of the Hunt'], arbre: 'Tout le reste de l\'arbre du modèle.', objets: 'Lance à haute valeur physique.' }],
        alternatives: [{ titre: 'Frappes primitives pour les boss', categorie: 'Boss', aptitude: 'Frappes primitives', perso: 0, idee: 'Plus de dégâts sur une cible.', pour: 'les boss', gemmes: [], changer: [] }] } },
    { id: 'b3', title: 'Lancier Amazone (en cours)', url: '', ficheId: null, at: now - 60e3, status: 'running', category: 'Boss', synth: null, followed: false },
  ];
  const buildFiche = {
    id: 'f1', type: 'build', titre: 'Jinx bot · contre Caitlyn + Lux', resume: 'Survivre à la phase de lane puis scaler pour les combats d\'équipe.', game: 'League of Legends', gameKey: 'league-of-legends', createdAt: now - 3600e3, pinned: true, pos: { x: 24, y: 90 },
    sections: [
      { titre: 'Objets', etapes: [{ titre: 'Lame de Doran + potion', texte: 'Tu encaisses le poke de Caitlyn.' }, { titre: 'Kraken Slayer', texte: 'Premier objet, idéal en 1 contre 1.' }, { titre: 'Bottes de vitesse', texte: 'Pour esquiver les entraves de Lux.' }] },
      { titre: 'En lane', liste: ['Reste derrière tes sbires face aux pièges.', 'Frappe Caitlyn quand son tir chargé est en recharge.', 'Garde **Mégadégâts** pour finir, pas pour engager.'] },
    ],
    sources: [{ titre: 'Patch notes', url: 'https://www.leagueoflegends.com/fr-fr/news/tags/patch-notes/' }],
  };
  const tutoFiche = {
    id: 'f2', type: 'plan', titre: 'Plan des 15 premières minutes', resume: 'Les objectifs à prendre et quand rentrer à la base.', game: 'League of Legends', gameKey: 'league-of-legends', createdAt: now - 7200e3, pinned: false, pos: null,
    sections: [{ titre: 'Étapes', etapes: [{ titre: '0-3 min', texte: 'Farme, évite les échanges longs.' }, { titre: 'Premier dragon', texte: 'Pousse ta lane avant qu\'il apparaisse.' }, { titre: '10-15 min', texte: 'Rentre avec 1 300 PO pour le Kraken.' }] }],
    sources: [],
  };
  let state = {
    settings: {
      engine: 'cli', model: 'claude-opus-5-5', effort: 'medium', webSearch: true, assistantName: 'Tandem', playerName: '',
      hotkeys: { overlay: 'Alt+G', talk: 'Alt+B', stop: 'Alt+X', look: 'Alt+N', coach: '' }, speak: 'voice', ttsVoice: '', ttsRate: 1.08,
      visionDefault: true, voiceVision: true, vision: { live: true, mode: 'clip', seconds: 5, source: 'screen' },
      coach: { on: false, every: 60, model: 'claude-haiku-5-5', maxPerDay: 120, speak: true }, whisperExe: 'C:\\tools\\whisper\\Release\\whisper-server.exe', whisperModel: 'small',
      hideFromCapture: true, showBubble: true, ui: { panel: null, perfHud: true, perfPos: null, bubbleCorner: 'br' }, hasApiKey: false,
    },
    game: {
      key: 'league-of-legends', name: 'League of Legends', sourceId: 'window:1', windowName: 'League of Legends (TM) Client',
      memory: [{ text: 'Joue Jinx en bot, rang Or 2', ts: now }, { text: 'Veut monter Platine cette saison', ts: now }],
      history: [
        { role: 'user', text: 'Je suis Jinx contre Caitlyn + Lux, je build quoi ?', ts: now - 3600e3 },
        { role: 'assistant', text: 'Commence **Doran + potion** pour tenir face au poke, puis rush **Kraken Slayer**. Je t\'ai mis la fiche complète.', ficheId: 'f1', ficheTitle: buildFiche.titre, ts: now - 3590e3, followBuild: true },
      ],
      build: { id: 'b1', url: '', title: synthLA.titre, sheet: synthLA.resume, ficheId: 'f1', at: now - 3590e3, from: 'conversation' },
      builds: poeBuilds,
    },
    games: [{ key: 'general', name: 'Général', hasWindow: false }, { key: 'league-of-legends', name: 'League of Legends', hasWindow: true }, { key: 'path-of-exile-2', name: 'Path of Exile 2', hasWindow: true }],
    fiches: [buildFiche, tutoFiche],
    coachStats: { day: '', checks: 14, alerts: 2, repeats: 1, tokens: 25200 },
    mod: { id: /poe/.test(location.search) ? 'poe2' : 'lol', name: 'League of Legends', short: 'LoL', coachEdge: 640, status: { patch: 'patch 26.24 (16.24 chez Riot)', live: 'en partie : Jinx tireur contre Jhin, 14:32', perso: { nom: 'Demo', classe: 'Rôdeuse', niveau: 18, zone: 'Vastiri' }, session: { debut: Date.now() - 82 * 60e3, fin: Date.now(), minutes: 82, active: true, niveaux: 5, de: 13, a: 18, parHeure: 3.7, morts: 3, mortsZones: [{ zone: 'Grelwood', n: 2 }, { zone: 'Vastiri', n: 1 }], zones: [{ zone: 'Vastiri', minutes: 35 }, { zone: 'Grelwood', minutes: 30 }] } } },
    modules: [
      { id: 'lol', name: 'League of Legends', short: 'LoL', custom: false, active: true, running: true,
        settings: { on: true, live: true, lang: 'fr', web: 'auto', consignes: '', notes: '', guide: '', coachHint: '', sources: [], off: [] },
        defaults: { guide: 'Lire l\'écran de League of Legends : la barre de sorts est en bas au centre (Q, W, E, R, puis les deux sorts d\'invocateur), avec ta vie et ta ressource juste en dessous. La mini-carte est en bas à droite.', coachHint: 'Surveille : vie basse, jungler ennemi absent de la carte, objectif qui réapparaît.' },
        builtinTools: ['lol_build', 'lol_matchup', 'lol_contres', 'lol_champion', 'lol_objet', 'lol_notes_patch', 'lol_wiki', 'lol_partie'].map((n) => ({ name: n, description: 'Outil intégré du module League of Legends.', on: true })),
        sources: ['Data Dragon de Riot : patch, champions, objets', 'op.gg : builds, runes, matchups', 'wiki LoL : mécaniques', 'API de partie de Riot (sur ton PC)'], status: { patch: 'patch 26.24 (16.24 chez Riot)', live: 'en partie : Jinx tireur contre Jhin, 14:32' } },
      { id: 'poe2', name: 'Path of Exile 2', short: 'PoE 2', custom: false, active: false, running: false,
        settings: { on: true, live: true, logPath: '', guidesFr: true, web: 'auto', consignes: '', notes: '', guide: '', coachHint: '', sources: [], off: [] },
        defaults: { guide: 'Lire l\'écran de Path of Exile 2 : le globe rouge en bas à gauche est la vie, le bleu à droite le mana.', coachHint: 'Surveille : globe de vie bas, flacons vides, monstre rare.' },
        builtinTools: ['poe2_builds', 'poe2_build', 'poe2_notes_patch', 'poe2_wiki', 'poe2_personnage'].map((n) => ({ name: n, description: 'Outil intégré du module Path of Exile 2.', on: true })),
        sources: ['wiki PoE2 (poe2wiki.net) : version, notes de patch, mécaniques', 'journal du jeu (Client.txt) : niveau, classe, zone, morts', 'Mobalytics : builds'], status: { patch: 'version 1.0.0 (Conquerors of Wraeclast)', live: 'journal trouvé, en attente d\'une partie', logPath: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt' } },
      { id: 'g1a2b3c', name: 'Elden Ring', short: 'ER', custom: true, active: false, running: false,
        settings: { on: true, web: 'off', name: 'Elden Ring', keywords: ['elden ring', 'eldenring'], consignes: 'Je débute. Explique simplement, sans spoiler l\'histoire.', notes: 'Version 1.16, DLC terminé. Mon perso : force, niveau 120.', guide: '', coachHint: '',
          sources: [{ nom: 'Wiki Fextralife', url: 'https://eldenring.wiki.fextralife.com/{recherche}', usage: 'armes, boss, sorts', navigateur: false }] },
        defaults: { guide: '', coachHint: '' }, builtinTools: [], sources: ['Wiki Fextralife (eldenring.wiki.fextralife.com)'], status: { patch: '', live: '' } },
    ],
    voice: { ok: true, reason: '' }, claudeCli: 'C:\\Users\\moi\\.local\\bin\\claude.exe', hotkeyErrors: [], display: { width: 1920, height: 1080 }, overlayOpen: true,
  };
  const clone = () => JSON.parse(JSON.stringify(state));
  const emit = (k, d) => listeners[k].forEach((f) => f(d));
  let cancelled = null;
  const thumb = (a, b) => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 320, 180); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 320, 180); return c.toDataURL(); };

  window.tandem = {
    isDemo: true,
    getState: async () => clone(),
    visionSource: async () => null,
    coach: async () => ({ stats: state.coachStats }),
    listWindows: async () => { await new Promise((r) => setTimeout(r, 400)); return [
      { id: 'window:1', name: 'League of Legends (TM) Client', thumb: thumb('#0b3d4f', '#1b1530') },
      { id: 'window:2', name: 'Path of Exile 2', thumb: thumb('#3a1d0e', '#120a08') },
      { id: 'window:3', name: 'Discord', thumb: thumb('#2b2f5a', '#1a1c33') },
      { id: 'screen:0', name: 'Écran entier', screen: true, thumb: thumb('#222', '#111') }]; },
    selectGame: async (w) => { if (w) { state.game.sourceId = w.id; state.game.windowName = w.name; } return clone(); },
    switchGame: async () => clone(),
    renameGame: async (n) => { state.game.name = n; return clone(); },
    ask: async ({ text, kind }) => {
      const id = String(Date.now());
      cancelled = null;
      state.game.history.push({ role: 'user', text: text || 'Fiche demandée', kind, ts: Date.now() });
      setTimeout(() => emit('state', clone()), 10);
      const answer = kind
        ? 'Voilà de quoi garder le cap pendant la partie.'
        : 'Recule derrière ta vague : Lux a son **Entrave lumineuse** disponible. Reviens quand elle l\'a utilisée, puis punis avec tes roquettes.';
      const full = kind ? `${answer}\n\`\`\`fiche\n{}\n\`\`\`` : answer;
      const steps = [{ type: 'status', text: 'Je regarde ton jeu…' }];
      for (let i = 0; i < full.length; i += 6) steps.push({ type: 'delta', text: full.slice(i, i + 6) });
      let t = 500;
      for (const s of steps) { setTimeout(() => { if (cancelled !== id) emit('ask', { id, ...s }); }, t); t += s.type === 'status' ? 700 : 35; }
      setTimeout(() => {
        if (cancelled === id) return;
        let fiche = null;
        if (kind) { fiche = { ...tutoFiche, id: `f${Date.now()}`, type: kind, titre: `Nouvelle fiche · ${kind}`, createdAt: Date.now(), pinned: false }; state.fiches.unshift(fiche); }
        state.game.history.push({ role: 'assistant', text: answer, ficheId: fiche && fiche.id, ts: Date.now() });
        emit('ask', { id, type: 'done', answer, fiche, state: clone() });
      }, t + 200);
      return { id };
    },
    cancel: async () => { cancelled = 'all'; return true; },
    clearHistory: async () => { state.game.history = []; return clone(); },
    refreshGame: async () => { await new Promise((r) => setTimeout(r, 500)); return { state: clone() }; },
    saveProfile: async (id, patch) => { const m = state.modules.find((x) => x.id === id); if (m) { Object.assign(m.settings, patch); if (patch.name) m.name = patch.name; if (patch.off) m.builtinTools.forEach((t) => { t.on = !patch.off.includes(t.name); }); } return { state: clone() }; },
    addGame: async (n) => { const id = `g${Math.random().toString(16).slice(2, 8)}`; state.modules.push({ id, name: n, short: n.slice(0, 8), custom: true, active: false, running: false, settings: { on: true, web: 'auto', name: n, keywords: [n], consignes: '', notes: '', guide: '', coachHint: '', sources: [] }, defaults: { guide: '', coachHint: '' }, builtinTools: [], sources: [], status: {} }); return { id, state: clone() }; },
    removeGame: async (id) => { state.modules = state.modules.filter((x) => x.id !== id); return { state: clone() }; },
    previewGame: async (id) => { const m = state.modules.find((x) => x.id === id); const c = m.settings; const system = `Tu es Tandem, le coéquipier IA du joueur…\n\n${m.name} — ${m.custom ? 'ce que tu sais' : 'données Tandem à jour'}\n${m.status.patch || ''}\n${c.notes || ''}\n\nConsignes du joueur pour ${m.name} :\n${c.consignes || '(aucune)'}\n\n${c.guide || m.defaults.guide}`; const tools = [...m.builtinTools.filter((t) => t.on), ...c.sources.map((s) => ({ name: `${id}_${s.nom.toLowerCase().replace(/\W+/g, '_')}`, description: `${m.name} : ${s.nom}, source choisie par le joueur. À utiliser pour : ${s.usage}.` }))]; return { system, tools, live: m.status.live || '', web: c.web !== 'off', chars: system.length, tokens: Math.round((system.length + 2600) / 3.6), sameGame: m.active }; },
    testSource: async () => { await new Promise((r) => setTimeout(r, 600)); return { ok: true, ms: 640, title: 'Moonveil | Elden Ring Wiki', len: 4980 }; },
    webVerify: async () => ({ ok: true }),
    adoptBuild: async () => ({ error: 'Démo : pas de lecture de guide ici.' }),
    removeBuild: async () => { delete state.game.build; state.game.builds.forEach((b) => { b.followed = false; }); return clone(); },
    followBuildEntry: async (id) => { const e = state.game.builds.find((b) => b.id === id); state.game.builds.forEach((b) => { b.followed = b.id === id; }); state.game.build = { id, url: e.url, title: e.title, at: Date.now() }; return { state: clone() }; },
    deleteBuildEntry: async (id) => { state.game.builds = state.game.builds.filter((b) => b.id !== id); if (state.game.build && state.game.build.id === id) delete state.game.build; return { state: clone() }; },
    resynthBuild: async (id) => { const e = state.game.builds.find((b) => b.id === id); e.status = 'running'; return { state: clone() }; },
    buildMeta: async (id) => { const e = state.game.builds.find((b) => b.id === id); e.meta = { ligue: 'Conquerors of Wraeclast', joueurs: 1572, partLigue: 1.3, skill: 'Lightning Arrow', asc: 'Deadeye', partAsc: 78, top: { cls: 'Deadeye', skill: 'Lightning Arrow', n: 74, lvl: 81, ehp: 6100, dps: 24000 }, url: 'https://poe.ninja/poe2/builds/conquerorsofwraeclast?skills=Lightning+Arrow', at: Date.now() }; return { state: clone() }; },
    exportBuild: async (id) => ({ code: 'TANDEM-BUILD:' + btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, synth: state.game.builds.find((b) => b.id === id).synth })))) }),
    importBuild: async () => ({ error: 'Démo : import non simulé.' }),
    forgeOptions: async (c) => {
      await new Promise((r) => setTimeout(r, 400));
      const classes = [['Warrior', 'Guerrier', [['Titan', 2], ['Warbringer', 0.9], ['Smith of Kitava', 1]]], ['Ranger', 'Rôdeur', [['Deadeye', 5], ['Pathfinder', 2]]], ['Huntress', 'Chasseresse', [['Amazon', 0.8], ['Ritualist', 0.4], ['Spirit Walker', 2]]], ['Duelist', 'Duelliste', [['Knight', 6], ['Master at Arms', 16]]]]
        .map(([en, fr, asc]) => ({ en, fr, pct: asc.reduce((a, x) => a + x[1], 0), asc: asc.map(([name, pct]) => ({ name, pct })) }));
      const o = { ligue: 'Conquerors of Wraeclast', classes, autresArmes: [{ name: 'Two Handed Mace', fr: 'Masse à deux mains' }, { name: 'Bow / Quiver', fr: 'Arc + carquois' }, { name: 'Spear / Buckler', fr: 'Lance + targe' }, { name: 'Crossbow', fr: 'Arbalète' }] };
      if (c.classe) {
        o.ascendance = c.ascendance || 'Titan'; o.trouves = '2,481';
        o.armes = [{ name: 'Two Handed Mace', fr: 'Masse à deux mains', pct: 58 }, { name: 'Mace / Shield', fr: 'Masse + bouclier', pct: 21 }, { name: 'Dual Mace', fr: 'Deux masses', pct: 8 }];
        o.competences = [{ name: 'Sunder', fr: 'Fracas', pct: 34 }, { name: 'Rolling Slam', fr: 'Fracas roulant', pct: 22 }, { name: 'Boneshatter', fr: 'Brise-os', pct: 12 }];
        if (c.arme) o.trouvesArme = '1,412';
      }
      return { options: o };
    },
    passiveTree: async () => ({ tree: await (await fetch('demo-tree.json')).json() }),
    pobCode: async () => ({ code: 'eNrtPWtz27ayn6tfwfGdc79UiQnwneucM_IrdmLHruQkJ (démo)' }),
    forgeBuild: async (c) => {
      const id = `b${Math.random().toString(16).slice(2, 7)}`;
      const e = { id, title: `Atelier · ${c.ascendance || c.classe}`, url: '', at: Date.now(), status: 'running', stage: 'Lecture des vrais joueurs sur poe.ninja…', category: c.objectif || 'Fin de jeu', synth: null, forge: c, sources: [], followed: false };
      state.game.builds.unshift(e);
      setTimeout(() => { e.stage = 'Sonnet écrit le build complet (1,412 personnages trouvés)…'; emit('state', clone()); }, 1200);
      setTimeout(() => {
        Object.assign(e, { status: 'ok', stage: '', title: 'Titan Fracas à la masse', sources: [{ titre: 'poe.ninja — Titan · Masse à deux mains', url: 'https://poe.ninja/poe2/builds/conquerorsofwraeclast?class=Titan&weaponmode=Two+Handed+Mace' }, { titre: 'Titan niv. 94 — Sunder', url: 'https://poe.ninja/poe2/builds/conquerorsofwraeclast' }],
          synth: { ...synthLA, titre: 'Titan Fracas à la masse', categorie: 'Fin de jeu', classe: 'Guerrier', ascendance: 'Titan', aptitude: 'Fracas', arme: 'Masse à deux mains', style: 'mêlée, masse, armure', liens: {},
            resume: 'Tu frappes le sol avec Fracas : chaque coup crée des ondes de choc qui écrasent les groupes. Le Titan rend tes coups plus lourds et ton armure énorme.',
            preuves: ['58 % des Titans jouent la masse à deux mains', '7 des 10 premiers mettent Secousse II sur Fracas', 'EHP médian du top : 14 k'],
            stats_cibles: [{ stat: 'Vie', valeur: '4 500+ en fin de jeu' }, { stat: 'Résistances', valeur: '75 % feu, froid, foudre' }, { stat: 'Armure', valeur: '20 000+' }, { stat: 'Esprit', valeur: '100 pour 2 hérauts' }],
            defenses: ['Armure très haute grâce au Titan', 'Vie : nœuds de vie et Sang de géant', 'Charmes contre le gel et l\'étourdissement'],
            paliers: [{ titre: 'Départ (peu de monnaie)', texte: 'Masse rare avec dégâts physiques, armure et vie partout.' }, { titre: 'Fin de jeu', texte: 'Masse à haute valeur physique, joyaux de vie.' }],
            alternatives: [{ titre: 'Brise-os à la masse et bouclier', categorie: 'Défensif', aptitude: 'Brise-os', arme: 'Masse + bouclier', idee: 'Un bouclier pour bloquer, au prix de dégâts.', pour: 'en hardcore', gemmes: [{ aptitude: 'Brise-os', soutiens: ['Brutalité I', 'Rage I'] }], changer: ['Prends les nœuds de blocage', 'Garde ton armure'] }] } });
        emit('state', clone());
      }, 3000);
      return { state: clone(), id };
    },
    toggleBuildStep: async (id, i) => { const e = state.game.builds.find((b) => b.id === id); const d = new Set(e.done || []); if (d.has(i)) d.delete(i); else d.add(i); e.done = [...d]; return { state: clone() }; },
    setBuildCategory: async (id, c) => { const e = state.game.builds.find((b) => b.id === id); e.category = c; return { state: clone() }; },
    onNeedHuman: () => {},
    saveSettings: async (p) => { if (p.games) for (const [id, v] of Object.entries(p.games)) { const m = state.modules.find((x) => x.id === id); if (m) Object.assign(m.settings, v); } state.settings = { ...state.settings, ...p, ui: { ...state.settings.ui, ...(p.ui || {}) }, hotkeys: { ...state.settings.hotkeys, ...(p.hotkeys || {}) }, vision: { ...state.settings.vision, ...(p.vision || {}) }, coach: { ...state.settings.coach, ...(p.coach || {}) } }; return clone(); },
    setApiKey: async () => { state.settings.hasApiKey = true; return clone(); },
    testEngine: async () => { await new Promise((r) => setTimeout(r, 900)); return { ok: true, text: 'OK', ms: 3400 }; },
    updateFiche: async (id, patch) => { const f = state.fiches.find((x) => x.id === id); Object.assign(f, patch); return { ok: true, state: clone() }; },
    deleteFiche: async (id) => { state.fiches = state.fiches.filter((x) => x.id !== id); return clone(); },
    addMemory: async (t) => { state.game.memory.push({ text: t, ts: Date.now() }); return clone(); },
    deleteMemory: async (i) => { state.game.memory.splice(i, 1); return clone(); },
    perf: async () => ({ cpu: 30 + Math.round(Math.random() * 20), cpuName: '13th Gen Intel(R) Core(TM) i7-13650HX', ram: { used: 13.4, total: 32 }, gpu: { name: 'NVIDIA GeForce RTX 5070 Laptop GPU', util: 88 + Math.round(Math.random() * 10), memUsed: 6900, memTotal: 8151, temp: 74, power: 96, clock: 2610, pcieGen: 4, pcieMax: 5, pcieHost: 5 }, ts: Date.now() }),
    voiceWarmup: async () => true,
    transcribe: async () => ({ text: 'Je fais quoi contre Lux ?' }),
    setOverlay: async (o) => o,
    openExternal: async (u) => window.open(u, '_blank'),
    quit: async () => {},
    onState: (f) => listeners.state.push(f),
    onNotice: (f) => (listeners.notice = listeners.notice || []).push(f),
    onOverlay: (f) => listeners.overlay.push(f),
    onHotkey: (f) => listeners.hotkey.push(f),
    onAskEvent: (f) => listeners.ask.push(f),
  };
  window.__demo = { hotkey: (k) => emit('hotkey', k), overlay: (v) => emit('overlay', v), notice: (m) => emit('notice', m) };
})();
