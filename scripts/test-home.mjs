import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { picks } from '../public/home/picks.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const { works, renders } = JSON.parse(read('public/showcase.json'));
const { cases } = JSON.parse(read('public/cases.json'));
const catalog = new Map([...works, ...renders].map(item => [item.id, item]));
const pages = ['index.html', 'cases.html', 'showcase.html', 'wind.html', 'resources.html'];
const workflow = read('.github/workflows/fetch.yml');
const published = workflow.match(/cp (index\.html .+?) _site\//)[1].split(' ');

assert(workflow.includes('cp -r public _site/'));
for (const page of pages) {
  assert(published.includes(page), page);
  const html = read(page);
  if (page === 'wind.html') {
    assert(!/<(?:link|script|img)\b[^>]+(?:src|href)=(?!["']data:image\/)/i.test(html), 'wind.html must work offline');
    assert(html.includes('index.html?pick=kinetic-wave'));
    continue;
  }
  const nav = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = Array.from(nav.matchAll(/href="(\w+\.html)"/g), match => match[1]);
  assert.deepEqual(links.slice(-pages.length), pages, page);
  for (const [, file] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:js|css|svg))"/g)) {
    assert(file.startsWith('public/') || published.includes(file), file);
    assert(read(file).length, file);
  }
}

assert.equal(new Set(picks.map(item => item.id)).size, picks.length);
assert.equal(picks[0].id, 'dragon-experiment');
assert(picks[1].shots && picks.some(item => item.id === 'kinetic-wave'));
for (const pick of picks) {
  const { id } = pick;
  assert(pick.short && pick.take && pick.exercise && pick.question, id);
  if (pick.shots) {
    const entry = cases.find(c => c.sourceUrl === pick.sourceUrl && c.images.includes(pick.cover));
    assert(entry?.prompts.some(p => p.text === pick.promptText), id);
    assert.equal(pick.shots.length, 2);
    continue;
  }
  const work = catalog.get(id);
  assert(work?.cover && work.sourceUrl, id);
  if (pick.moments) {
    assert.equal(work.access, 'x-post');
    assert.equal(Boolean(pick.earlyCover), Boolean(work.previousUrl), id);
    for (const [name, time, now, before] of pick.moments) {
      assert(name && time >= 0 && time < work.durationSeconds && now, id);
      if (work.previousUrl) assert(before, id);
    }
  }
  if (pick.experiment) {
    const { line, value, result } = pick.experiment;
    assert(work.codeUrl && line.includes(value.toFixed(2)), id);
    assert.notEqual(result(value), result(0), id);
  }
}
const dragon = JSON.parse(read('public/showcase/dragon-experiment.json'));
assert(dragon.html.includes('renderFrame(0);requestAnimationFrame(loop);'));
assert(dragon.html.includes('zoom=2.14;tx=353;ty=125;'));
console.log(`Home OK: ${picks.length} picks, ${pages.length} entry pages`);
