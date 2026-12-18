'use strict';
// Code d'import Path of Building (celui que poe.ninja affiche sur la fiche d'un personnage) :
// base64 « url » d'un XML compressé. On en tire l'arbre (nœuds pris), les objets portés et les gemmes.
const zlib = require('zlib');

function decode(code) {
  const b = Buffer.from(String(code || '').trim().replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return zlib.inflateSync(b).toString('utf8');
}

const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? m[1] : ''; };
const unxml = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Le texte d'un objet -> { rarity, name, base, mods }.
const META = /^(Unique ID|Item Level|LevelReq|Implicits|Quality|Sockets|Rune|Evasion|Armour|Energy Shield|Ward|Requires|Radius|Limited to|Prefix|Suffix|Crafted|Selected Variant|Variant|League|Catalyst|Corrupted|Spirit|Charm Slots|Talisman Tier|Has Alt Variant|Item class)\b/i;
function parseItem(text) {
  const L = unxml(text).split('\n').map((x) => x.trim()).filter(Boolean);
  const rar = /^Rarity: (\w+)/i.exec(L[0] || '');
  const rarity = rar ? rar[1].toUpperCase() : '';
  let k = rar ? 1 : 0;
  const name = L[k++] || '';
  const base = rarity === 'RARE' || rarity === 'UNIQUE' ? L[k++] || '' : '';
  const mods = [];
  for (; k < L.length; k++) {
    const l = L[k];
    if (META.test(l) || /^[A-Za-z ]+: /.test(l) && !/%|\d/.test(l.split(':')[0])) continue;
    mods.push(l.replace(/^\{[^}]*\}/g, '').replace(/\{[^}]*\}/g, '').trim());
  }
  return { rarity, name, base, mods: mods.filter(Boolean) };
}

function read(code) {
  const xml = decode(code);
  const build = /<Build [^>]*>/.exec(xml)?.[0] || '';
  const spec = /<Spec [^>]*>/.exec(xml)?.[0] || '';
  const nodes = attr(spec, 'nodes').split(',').map(Number).filter((x) => x > 0);
  const url = (/<URL>\s*([^<\s]+)\s*<\/URL>/.exec(xml) || [])[1] || '';
  const items = {};
  for (const m of xml.matchAll(/<Item id="(\d+)"[^>]*>([\s\S]*?)<\/Item>/g)) items[m[1]] = parseItem(m[2].replace(/<[^>]+>/g, ''));
  const worn = [];
  for (const m of xml.matchAll(/<Slot [^>]*>/g)) {
    const id = attr(m[0], 'itemId'), slot = attr(m[0], 'name');
    if (id && id !== '0' && items[id] && !/Swap|Set \d/.test(slot)) worn.push({ slot, ...items[id] });
  }
  const jewels = [];
  for (const m of xml.matchAll(/<Socket [^>]*>/g)) { const it = items[attr(m[0], 'itemId')]; if (it) jewels.push({ slot: 'Joyau', node: +attr(m[0], 'nodeId'), ...it }); }
  return {
    cls: attr(build, 'className'), asc: attr(build, 'ascendClassName'), lvl: +attr(build, 'level') || null,
    treeVersion: attr(spec, 'treeVersion') || '1_0', nodes, url, items: worn, jewels,
  };
}

const SLOT_FR = { 'Weapon 1': 'Arme', 'Weapon 2': 'Main gauche', Helmet: 'Casque', 'Body Armour': 'Torse', Gloves: 'Gants', Boots: 'Bottes', Amulet: 'Amulette', 'Ring 1': 'Anneau', 'Ring 2': 'Anneau 2', 'Ring 3': 'Anneau 3', Belt: 'Ceinture', 'Flask 1': 'Flacon', 'Flask 2': 'Flacon 2', 'Charm 1': 'Charme', 'Charm 2': 'Charme', 'Charm 3': 'Charme' };

// Les objets d'un personnage, en quelques lignes pour Claude (uniques par leur nom, rares par leurs lignes utiles).
function itemsText(p, { mods = 4 } = {}) {
  const pick = (it) => {
    const label = SLOT_FR[it.slot] || it.slot;
    if (it.rarity === 'UNIQUE') return `${label} : unique ${it.name}${it.base ? ` (${it.base})` : ''}`;
    if (/^Flask|^Charm/.test(it.slot)) return '';
    const m = it.mods.slice(0, mods).join(', ');
    return `${label} : ${it.rarity === 'RARE' ? `rare ${it.base}` : it.name}${m ? ` — ${m}` : ''}`;
  };
  const L = p.items.map(pick).filter(Boolean);
  const u = p.jewels.filter((j) => j.rarity === 'UNIQUE').map((j) => j.name);
  if (u.length) L.push(`joyaux uniques : ${u.join(', ')}`);
  return L.join(' ; ');
}

module.exports = { decode, read, parseItem, itemsText, SLOT_FR };
