'use strict';
// Liste des fenêtres et capture de la fenêtre du jeu (API de capture de Windows, via Electron).
// Rien n'est lu dans la mémoire du jeu : c'est une simple image de la fenêtre.
const { desktopCapturer } = require('electron');

const SELF = /^Tandem$/;

// Sans vignettes, la liste est instantanée ; avec, Windows peut attendre jusqu'à 5 s une fenêtre réduite.
async function listWindows(withThumbs = true) {
  const sources = await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: withThumbs ? { width: 320, height: 180 } : { width: 0, height: 0 }, fetchWindowIcons: true });
  return sources
    .filter((s) => s.name && !SELF.test(s.name))
    .map((s) => ({
      id: s.id,
      name: s.id.startsWith('screen:') ? (sources.filter((x) => x.id.startsWith('screen:')).length > 1 ? `Écran entier (${s.name})` : 'Écran entier') : s.name,
      screen: s.id.startsWith('screen:'),
      thumb: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : null,
      icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null,
    }))
    .sort((a, b) => (a.screen === b.screen ? 0 : a.screen ? 1 : -1));
}

const NO_THUMB = { width: 0, height: 0 };
const isScreen = (id) => String(id || '').startsWith('screen:');

// Retrouve la fenêtre du jeu (son identifiant change quand le jeu redémarre : on la retrouve par son titre).
async function findWindow(sourceId, windowName) {
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: NO_THUMB });
  const s = sources.find((x) => x.id === sourceId) || (windowName ? sources.find((x) => x.name === windowName) : null);
  return s ? { id: s.id, name: s.name } : null;
}

// L'écran d'un affichage donné (celui où se trouve l'overlay), sinon le premier.
async function findScreen(displayId, sourceId) {
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: NO_THUMB });
  const s = (sourceId && sources.find((x) => x.id === sourceId)) || sources.find((x) => String(x.display_id) === String(displayId)) || sources[0];
  if (!s) return null;
  return { id: s.id, name: sources.length > 1 ? `Écran entier (${s.name})` : 'Écran entier' };
}

// Ce que Tandem doit regarder : la fenêtre du jeu, ou l'écran où il s'affiche (le plus fiable
// avec les jeux DirectX en plein écran sans bordure).
async function resolveSource({ sourceId, windowName, prefer, displayId }) {
  if (!sourceId) return null;
  if (isScreen(sourceId)) { const s = await findScreen(displayId, sourceId); return s && { ...s, kind: 'screen' }; }
  if (prefer === 'window') { const w = await findWindow(sourceId, windowName); if (w) return { ...w, kind: 'window' }; }
  const s = await findScreen(displayId);
  return s && { ...s, kind: 'screen' };
}

// Capture ponctuelle (quand le flux en direct n'est pas disponible).
// Taille maximale conseillée pour la vision de Claude : 1568 px sur le grand côté.
async function grab(sourceId) {
  if (!sourceId) return null;
  const type = isScreen(sourceId) ? 'screen' : 'window';
  const sources = await desktopCapturer.getSources({ types: [type], thumbnailSize: { width: 1568, height: 1568 } });
  const s = sources.find((x) => x.id === sourceId);
  if (!s || !s.thumbnail || s.thumbnail.isEmpty()) return null;
  return s.thumbnail.toJPEG(85);
}

module.exports = { listWindows, grab, resolveSource, findWindow, isScreen };
