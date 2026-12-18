'use strict';
// Moteur « clé API » : appelle Claude via le SDK officiel @anthropic-ai/sdk, en streaming,
// avec la vision (capture ou clip des dernières secondes), la recherche web côté serveur et les outils
// de jeu de Tandem (exécutés ici, sur le PC).
const { Anthropic } = require('@anthropic-ai/sdk');
const { historyToMessages } = require('./prompt');

function makeClient(apiKey) {
  // Sans clé : le SDK cherche ANTHROPIC_API_KEY ou un profil `ant auth login`.
  return apiKey ? new Anthropic({ apiKey, maxRetries: 1 }) : new Anthropic({ maxRetries: 1 });
}

function friendlyError(err) {
  if (err instanceof Anthropic.APIUserAbortError) return { cancelled: true, message: 'Annulé.' };
  if (err instanceof Anthropic.AuthenticationError) return { message: 'Clé API refusée : vérifie-la dans Réglages.' };
  if (err instanceof Anthropic.PermissionDeniedError) return { message: 'Cette clé API n\'a pas accès à ce modèle.' };
  if (err instanceof Anthropic.RateLimitError) return { message: 'Trop de demandes pour ta clé API : réessaie dans un instant.' };
  if (err instanceof Anthropic.BadRequestError) return { message: `Requête refusée par l'API : ${err.message}` };
  if (err instanceof Anthropic.APIConnectionError) return { message: 'Impossible de joindre l\'API Anthropic (connexion internet ?).' };
  if (err instanceof Anthropic.APIError) return { message: `Erreur de l'API (${err.status ?? '?'}) : ${err.message}` };
  if (err && /api.?key|auth/i.test(err.message || '')) return { message: 'Aucune clé API : ajoute-la dans Réglages, ou passe sur le moteur « abonnement Claude ».' };
  return { message: (err && err.message) || String(err) };
}

// Le repli automatique côté serveur n'existe que pour ces modèles (pas pour Haiku).
const FALLBACK_OK = /^claude-(opus-5|fable-5|sonnet-5-5)/;

// tools : outils de jeu [{ name, description, schema }] ; runTool(name, input) -> { text, isError }.
async function run({ system, history, text, images = [], settings, apiKey, signal, onEvent, maxTokens = 32000, tools: gameTools = [], runTool = null }) {
  const client = makeClient(apiKey);
  const messages = historyToMessages(history);
  const content = [];
  for (const im of images) { // capture, ou mini-clip daté image par image
    if (im.label) content.push({ type: 'text', text: im.label });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im.base64 } });
  }
  content.push({ type: 'text', text });
  messages.push({ role: 'user', content });

  const tools = settings.webSearch ? [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }] : [];
  if (runTool) for (const t of gameTools) tools.push({ name: t.name, description: t.description, input_schema: t.schema, eager_input_streaming: true });
  let finalText = '';
  let tokens = 0;
  let streamed = false, afterTool = false;
  const sources = new Map();

  for (let round = 0; round < 8; round++) {
    // Après un outil de jeu, la réponse repart de zéro (le texte d'avant n'était qu'un préambule).
    // Après une pause de la recherche web, le texte continue.
    if (afterTool) { if (streamed) onEvent({ type: 'reset' }); streamed = false; finalText = ''; afterTool = false; }
    const stream = client.beta.messages.stream({
      model: settings.model,
      max_tokens: maxTokens,
      system,
      messages,
      ...(tools.length ? { tools } : {}),
      output_config: { effort: settings.effort || 'medium' },
      cache_control: { type: 'ephemeral' },
      // Si un filtre de sécurité refuse, l'API relance la même demande sur un autre modèle.
      ...(FALLBACK_OK.test(settings.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    }, { signal });

    for await (const ev of stream) {
      if (ev.type === 'content_block_start') {
        const b = ev.content_block;
        if (b.type === 'server_tool_use' && b.name === 'web_search') onEvent({ type: 'status', text: 'Je cherche sur le web…' });
        else if (b.type === 'server_tool_use' && b.name === 'web_fetch') onEvent({ type: 'status', text: 'Je lis une page…' });
        else if (b.type === 'tool_use') onEvent({ type: 'status', text: 'Je consulte les sources du jeu…' });
      } else if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
        streamed = true;
        onEvent({ type: 'delta', text: ev.delta.text });
      }
    }

    const msg = await stream.finalMessage();
    const u = msg.usage || {};
    tokens += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0);
    for (const b of msg.content) {
      if (b.type === 'text') {
        finalText += b.text;
        for (const c of b.citations || []) if (c.url && !sources.has(c.url)) sources.set(c.url, { titre: c.title || c.url, url: c.url });
      }
    }
    if (msg.stop_reason === 'pause_turn') { // le serveur a mis la recherche en pause : on relance
      messages.push({ role: 'assistant', content: msg.content });
      continue;
    }
    if (msg.stop_reason === 'tool_use' && runTool) { // outils de jeu : exécutés ici, résultats renvoyés
      messages.push({ role: 'assistant', content: msg.content });
      const results = [];
      for (const b of msg.content) {
        if (b.type !== 'tool_use') continue;
        let r;
        if (!b.input || typeof b.input !== 'object' || Array.isArray(b.input)) r = { text: 'Paramètres illisibles : réessaie.', isError: true };
        else { try { r = await runTool(b.name, b.input); } catch (err) { r = { text: `Échec : ${err.message}`, isError: true }; } }
        results.push({ type: 'tool_result', tool_use_id: b.id, content: String(r.text || ''), ...(r.isError ? { is_error: true } : {}) });
      }
      messages.push({ role: 'user', content: results });
      afterTool = true;
      continue;
    }
    if (msg.stop_reason === 'refusal' && !finalText.trim()) finalText = 'Je ne peux pas t\'aider sur ce point.';
    break;
  }
  return { text: finalText, sources: [...sources.values()].slice(0, 6), tokens };
}

module.exports = { run, friendlyError };
