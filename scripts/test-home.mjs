import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { picks } from '../public/home/picks.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const { works, renders } = JSON.parse(read('public/showcase.json'));
const { cases } = JSON.parse(read('public/cases.json'));
const catalog = new Map([...works, ...renders].map(item => [item.id, item]));
const pages = ['index.html', 'cases.html', 'showcase.html', 'shoal.html', 'resources.html'];
const workflow = read('.github/workflows/fetch.yml');
const vercel = JSON.parse(read('vercel.json'));
assert.equal(vercel.framework, null, 'Vercel must not turn the local server into a function');
assert.equal(vercel.buildCommand, 'node scripts/build-site.mjs');
assert.equal(vercel.outputDirectory, '_site');
assert(workflow.includes('run: ' + vercel.buildCommand));
assert(workflow.includes('path: ' + vercel.outputDirectory));

const temporary = mkdtempSync(join(tmpdir(), 'weijiaoge-site-'));
const output = join(temporary, vercel.outputDirectory);
const published = [...pages, 'wind.html', 'app.js', 'home.js', 'cases.js', 'showcase.js', 'public', '.nojekyll'];
try {
  execFileSync(process.execPath, [fileURLToPath(new URL('build-site.mjs', import.meta.url))], { cwd: temporary });
  assert.deepEqual(readdirSync(output).sort(), published.sort());
  for (const file of [...pages, 'wind.html', 'public/style.css', 'public/showcase.json', 'public/home/picks.js']) {
    assert(readFileSync(join(output, file), 'utf8') === read(file), file);
  }
  for (const file of ['whale.html', 'yinghuo/index.html', 'yinghuo/river.js', 'yinghuo.jpg']) {
    const path = 'public/workshop/' + file;
    assert.deepEqual(readFileSync(join(output, path)), readFileSync(new URL('../' + path, import.meta.url)), path);
  }
} finally {
  rmSync(temporary, { recursive: true });
}

for (const page of pages) {
  const html = read(page);
  const nav = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = Array.from(nav.matchAll(/href="(\w+\.html)"/g), match => match[1]);
  assert.deepEqual(links.slice(-pages.length), pages, page);
  for (const [, file] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:js|css|svg))"/g)) {
    assert(file.startsWith('public/') || published.includes(file), file);
    assert(read(file).length, file);
  }
}

const workshop = read('shoal.html');
for (const path of ['public/workshop/whale.html', 'public/workshop/yinghuo/index.html']) {
  assert(workshop.includes(`href="${path}"`), path);
}
assert(!/<(?:link|script|img)\b[^>]+(?:src|href)=(?!["']data:image\/)/i.test(read('public/workshop/whale.html')), 'whale.html must work offline');

assert(read('wind.html').includes('index.html?pick=kinetic-wave'));
assert(!/<(?:link|script|img)\b[^>]+(?:src|href)=(?!["']data:image\/)/i.test(read('wind.html')), 'wind.html must work offline');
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
