import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const rows = readFileSync(new URL('../docs/astra-games.tsv', import.meta.url), 'utf8').trimEnd().split(/\r?\n/);
const catalog = JSON.parse(readFileSync(new URL('../public/showcase.json', import.meta.url)));
const works = new Map([...catalog.works, ...catalog.renders, ...catalog.videos].map(w => [w.id, w]));
const reviewed = new Set();
const games = rows.slice(1).map(line => {
  const [id, slug, flag, play, post, key, note] = line.split('\t');
  const page_url = 'https://astra-games.ycombinator.com/g/' + slug;
  assert(/^[1-9]\d*$/.test(id) && !reviewed.has(id) && note && /^[01]$/.test(flag), id);
  reviewed.add(id);
  if (key !== '-') {
    const work = works.get(key);
    assert.equal(work?.astraUrl, page_url);
    if (key.startsWith('astra-')) assert.equal(key, 'astra-' + id);
    if (flag === '1' && work.promptUrl) assert.equal(work.promptUrl, page_url + '#prompt');
    works.delete(key);
  }
  return { id: Number(id), slug, has_prompt: flag === '1', play_url: play || null, x_post_url: post || null, page_url };
});
assert(![...works.values()].some(w => w.astraUrl));

const cwd = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'astra-'));
const original = globalThis.fetch;
try {
  process.chdir(dir);
  const removed = games.pop();
  const changed = games.pop();
  changed.has_prompt = !changed.has_prompt;
  const added = {
    id: Math.max(...reviewed) + 1,
    slug: 'new-submission',
    has_prompt: false,
    page_url: 'https://astra-games.ycombinator.com/g/new-submission',
  };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://astra-games.ycombinator.com/mcp/public');
    const { name, arguments: args } = JSON.parse(options.body).params;
    if (name === 'list_games') {
      const page = args.cursor ? { games: [changed, added] } : { games, next_cursor: 'second' };
      return Response.json({ result: { structuredContent: page } });
    }
    assert.equal(name, 'get_game');
    const detail = [changed, added].find(g => String(g.id) === args.game);
    return Response.json({ result: { content: [{ text: JSON.stringify(detail) }] } });
  };
  process.stdout.write('Mock pagination and review changes — ');
  await import('./collect-astra.mjs');
  const { candidates, missing } = JSON.parse(readFileSync('scratch/astra-games.json'));
  assert.deepEqual(candidates, [{ change: 'updated', ...changed }, { change: 'new', ...added }]);
  assert.deepEqual(missing, [removed.id]);
  console.log('Astra Games OK');
} finally {
  globalThis.fetch = original;
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
}
