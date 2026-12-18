import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const { works, renders, videos } = JSON.parse(read('public/showcase.json'));
const ids = new Set();
const destinations = new Set();

for (const item of [...works, ...renders, ...videos]) {
  assert.match(item.id, /^[a-z0-9-]+$/);
  assert(!ids.has(item.id), item.id);
  ids.add(item.id);
  assert(item.title && item.model && item.author && item.sourceUrl, item.id);
  if ('technologies' in item) {
    const tags = item.technologies;
    assert(Array.isArray(tags) && tags.length > 0, item.id);
    assert(tags.every((t) => typeof t === 'string' && t && t === t.trim()), item.id);
    assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length, item.id);
  }
  if (item.promptText) assert(item.promptUrl && item.promptText.trim(), item.id);
  for (const [key, value] of Object.entries(item)) {
    if (!key.endsWith('Url')) continue;
    const url = new URL(value);
    assert.equal(url.protocol, 'https:', item.id);
    assert(!/^(?:www\.)?(?:t\.co|beatapi\.io|carpentry-liu\.github\.io)$/.test(url.hostname), value);
    if (url.hostname === 'github.com') {
      assert(!/^\/(?:BeatAPI|dataelement|carpentry-liu|flowith-ai)\/awesome-/i.test(url.pathname), value);
    }
  }
  const destination = new URL(item.demoUrl || item.videoUrl);
  assert(!destinations.has(destination.href), item.id);
  destinations.add(destination.href);
  if (item.cover?.startsWith('public/')) assert(read(item.cover).length > 0, item.id);
}

for (const work of works) {
  assert(work.demoUrl && work.category && typeof work.singleHtml === 'boolean', work.id);
  assert(['embedded', 'external'].includes(work.access), work.id);
  if (work.access !== 'embedded') continue;
  assert(work.licenseUrl && work.codeUrl && work.codeLicense, work.id);
  const { html, license } = JSON.parse(read('public/showcase/' + work.id + '.json'));
  assert.match(html, /^<!doctype html>/i);
  assert.match(license, /copyright/i);
}

for (const video of [...renders, ...videos]) {
  assert(video.videoUrl && Number.isFinite(video.durationSeconds) && video.durationSeconds > 0, video.id);
  assert(!('singleHtml' in video) && !('demoUrl' in video), video.id);
  if (video.access === 'x-post') {
    assert.match(video.sourceUrl, /^https:\/\/x\.com\/\w+\/status\/\d+$/, video.id);
    assert.equal(new URL(video.videoUrl).hostname, 'video.twimg.com', video.id);
    assert(video.cover, video.id);
  } else assert.equal(video.access, 'stream', video.id);
}

const gallery = read('showcase.html');
for (const key of ['works', 'renders', 'videos']) assert(gallery.includes('data-section="' + key + '"'));
for (const page of ['index.html', 'cases.html']) assert(read(page).includes('href="showcase.html"'));
console.log(`Showcase OK: ${works.length} works, ${renders.length} renders, ${videos.length} videos`);
