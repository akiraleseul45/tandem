'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const f = (_e, data) => cb(data);
  ipcRenderer.on(channel, f);
  return () => ipcRenderer.removeListener(channel, f);
};
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('tandem', {
  getState: call('state:get'),
  listWindows: call('windows:list'),
  visionSource: call('vision:source'),
  selectGame: call('game:select'),
  switchGame: call('game:switch'),
  renameGame: call('game:rename'),
  ask: call('ask'),
  coach: call('coach:check'),
  cancel: call('ask:cancel'),
  clearHistory: call('history:clear'),
  saveSettings: call('settings:save'),
  setApiKey: call('apikey:set'),
  testEngine: call('engine:test'),
  updateFiche: call('fiche:update'),
  deleteFiche: call('fiche:delete'),
  addMemory: call('memory:add'),
  deleteMemory: call('memory:delete'),
  perf: call('perf:get'),
  voiceWarmup: call('voice:warmup'),
  transcribe: call('voice:transcribe'),
  setOverlay: call('overlay:set'),
  openExternal: call('open:external'),
  quit: call('app:quit'),
  refreshGame: call('games:refresh'),
  saveProfile: call('games:profile'),
  addGame: call('games:add'),
  removeGame: call('games:remove'),
  previewGame: call('games:preview'),
  testSource: call('games:testSource'),
  webVerify: call('web:verify'),
  adoptBuild: call('build:adopt'),
  removeBuild: call('build:remove'),
  followBuildEntry: call('builds:follow'),
  deleteBuildEntry: call('builds:delete'),
  resynthBuild: call('builds:resynth'),
  setBuildCategory: call('builds:category'),
  toggleBuildStep: call('builds:step'),
  exportBuild: call('builds:export'),
  importBuild: call('builds:import'),
  buildMeta: call('builds:meta'),
  forgeOptions: call('forge:options'),
  forgeBuild: call('builds:forge'),
  passiveTree: call('poe2:tree'),
  pobCode: call('builds:pobcode'),
  onNeedHuman: on('web:needHuman'),
  onNotice: on('notice'),
  onState: on('state'),
  onOverlay: on('overlay'),
  onHotkey: on('hotkey'),
  onAskEvent: on('ask:event'),
});
