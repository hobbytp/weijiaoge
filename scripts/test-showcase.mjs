import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const { works, renders, videos } = JSON.parse(read('public/showcase.json'));
const ids = new Set();
const destinations = new Set();
const astraPages = new Set();

for (const item of [...works, ...renders, ...videos]) {
  assert.match(item.id, /^[a-z0-9-]+$/);
  assert.match(item.addedOn, /^\d{4}-\d{2}-\d{2}$/, item.id);
  assert(!ids.has(item.id), item.id);
  ids.add(item.id);
  assert(item.title && item.model && item.author && item.sourceUrl, item.id);
  if ('expertReview' in item) assert(typeof item.expertReview === 'string' && item.expertReview.trim(), item.id);
  if ('technologies' in item) {
    const tags = item.technologies;
    assert(Array.isArray(tags) && tags.length > 0, item.id);
    assert(tags.every((t) => typeof t === 'string' && t && t === t.trim()), item.id);
    assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length, item.id);
  }
  if (item.promptText) assert(item.promptUrl && item.promptText.trim(), item.id);
  if (item.licenseUrl) assert(item.codeUrl && item.codeLicense, item.id);
  if (item.astraUrl) {
    assert.match(item.astraUrl, /^https:\/\/astra-games\.ycombinator\.com\/g\/[a-z0-9-]+$/);
    assert(!astraPages.has(item.astraUrl), item.id);
    astraPages.add(item.astraUrl);
  }
  if (item.id.startsWith('astra-')) {
    assert(item.astraUrl && (item.codeUrl || item.promptUrl), item.id);
    assert(item.cover && item.description && /[\u3400-\u9fff]/.test(item.title), item.id);
  }
  for (const [key, value] of Object.entries(item)) {
    if (!key.endsWith('Url')) continue;
    const url = new URL(value);
    assert.equal(url.protocol, 'https:', item.id);
    assert(!/^(?:www\.)?(?:t\.co|beatapi\.io|carpentry-liu\.github\.io)$/.test(url.hostname), value);
    if (url.hostname === 'github.com') {
      assert(!/^\/(?:BeatAPI|dataelement|carpentry-liu|flowith-ai)\/awesome-/i.test(url.pathname), value);
    }
  }
  if (item.access === 'x-post') {
    assert.match(item.sourceUrl, /^https:\/\/x\.com\/\w+\/status\/\d+$/, item.id);
    assert.equal(new URL(item.videoUrl).hostname, 'video.twimg.com', item.id);
    assert(item.cover && !item.demoUrl && item.durationSeconds > 0, item.id);
  }
  const destination = new URL(item.demoUrl || item.videoUrl);
  assert(!destinations.has(destination.href), item.id);
  destinations.add(destination.href);
  if (item.cover?.startsWith('public/')) assert(read(item.cover).length > 0, item.id);
}

assert(works.some(w => w.expertReview), 'Missing 3D work review');
assert(renders.some(w => w.expertReview), 'Missing render review');

for (const work of works) {
  if (work.access === 'x-post') {
    assert(work.category && work.controls && !('singleHtml' in work), work.id);
    continue;
  }
  assert(work.demoUrl && work.category && typeof work.singleHtml === 'boolean', work.id);
  assert(['embedded', 'external', 'preview'].includes(work.access), work.id);
  if (work.access === 'preview') assert(work.controls && !work.singleHtml, work.id);
  if (work.access !== 'embedded') continue;
  assert(work.licenseUrl && work.codeUrl && work.codeLicense, work.id);
  const { html, license } = JSON.parse(read('public/showcase/' + work.id + '.json'));
  assert.match(html, /^<!doctype html>/i);
  assert.match(license, /copyright/i);
}

for (const video of [...renders, ...videos]) {
  assert(video.videoUrl && Number.isFinite(video.durationSeconds) && video.durationSeconds > 0, video.id);
  assert(!('singleHtml' in video) && !('demoUrl' in video), video.id);
  assert(['x-post', 'stream'].includes(video.access), video.id);
}

const gallery = read('showcase.html');
for (const key of ['works', 'renders', 'videos']) assert(gallery.includes('data-section="' + key + '"'));
for (const page of ['index.html', 'cases.html']) assert(read(page).includes('href="showcase.html"'));
console.log(`Showcase OK: ${works.length} works, ${renders.length} renders, ${videos.length} videos`);
