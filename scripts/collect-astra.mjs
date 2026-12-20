import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const endpoint = 'https://astra-games.ycombinator.com/mcp/public';
async function call(name, args) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error(`Astra Games HTTP ${response.status}`);
  const { result, error } = await response.json();
  if (error || result.isError) throw Error(error?.message || result.content[0].text);
  return result.structuredContent ?? JSON.parse(result.content[0].text);
}

// Keep rejected entries too, so an unchanged submission is only reviewed once.
const rows = readFileSync(new URL('../docs/astra-games.tsv', import.meta.url), 'utf8').trimEnd().split(/\r?\n/);
const reviewed = new Map(rows.slice(1).map((line) => {
  const [id, slug, prompt, play, post] = line.split('\t');
  return [Number(id), [slug, prompt, play, post].join('\t')];
}));
const games = new Map();
const cursors = new Set();
let cursor;
do {
  if (cursors.has(cursor)) throw Error('Astra Games returned a repeated cursor');
  cursors.add(cursor);
  if (cursor) await wait(1100);
  const page = await call('list_games', { sort: 'new', cursor });
  for (const game of page.games) {
    if (!Number.isSafeInteger(game.id) || game.id < 1 || typeof game.has_prompt !== 'boolean' ||
        !/^[a-z0-9-]+$/.test(game.slug) ||
        game.page_url !== 'https://astra-games.ycombinator.com/g/' + game.slug) {
      throw Error('Unexpected Astra Games entry');
    }
    games.set(game.id, game);
  }
  cursor = page.next_cursor;
} while (cursor);
if (!games.size) throw Error('Empty Astra Games list');

const candidates = [];
for (const game of games.values()) {
  const { id, slug, has_prompt, play_url, x_post_url } = game;
  const previous = reviewed.get(id);
  reviewed.delete(id);
  if (previous === [slug, Number(has_prompt), play_url, x_post_url].join('\t')) continue;
  await wait(1100);
  const detail = await call('get_game', { game: String(id) });
  if (detail.id !== id) throw Error('Astra Games detail ID mismatch');
  candidates.push({ ...detail, change: previous ? 'updated' : 'new' });
}
const missing = [...reviewed.keys()];
mkdirSync('scratch', { recursive: true });
writeFileSync('scratch/astra-games.json', JSON.stringify({ candidates, missing }, null, 2) + '\n');
console.log(`Astra Games: ${games.size} listed, ${candidates.length} to review, ${missing.length} missing`);
