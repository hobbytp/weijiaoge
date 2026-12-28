import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const catalog = JSON.parse(readFileSync(new URL('../public/showcase.json', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/^https:/, route => route.abort());
  await page.goto('http://localhost:5173/showcase.html');
  await page.locator('#astra').waitFor();
  for (const section of ['works', 'renders']) {
    await page.click(`[data-section="${section}"]`);
    const original = catalog[section];
    const list = [...original].sort((a, b) => Date.parse(b.addedOn) - Date.parse(a.addedOn));
    assert.equal(await page.locator('#order').inputValue(), 'latest');
    assert.deepEqual(await page.locator('#grid strong').allTextContents(), list.map(w => w.title));
    assert((await page.locator('.tabs [aria-pressed=true]').innerText()).endsWith(' ' + list.length));
    const reviewed = list.find(w => w.expertReview && w.codeUrl);
    const plain = list.find(w => !w.expertReview);
    assert(reviewed && plain, section);
    const cell = page.locator('#grid > div').nth(list.indexOf(reviewed));
    const title = page.getByRole('heading', { name: '3DGameExpert · AI 点评', exact: true });
    const review = page.locator('dialog').getByText(reviewed.expertReview, { exact: true });
    assert.match(await cell.locator('.tile small').innerText(), /含 AI 点评/);
    for (const entry of ['.tile', '.source']) {
      await cell.locator(entry).click();
      assert(await title.isVisible() && await review.isVisible());
      assert.equal(await page.locator('dialog a.source').getAttribute('href'), reviewed.codeUrl);
      assert(await page.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
      await page.keyboard.press('Escape');
    }
    const plainTile = page.locator('#grid .tile').nth(list.indexOf(plain));
    assert.doesNotMatch(await plainTile.innerText(), /含 AI 点评/);
    await plainTile.click();
    assert.equal(await title.count(), 0);
    assert.equal(await review.count(), 0);
    await page.keyboard.press('Escape');
    let expected = list;
    for (const filter of ['prompt', 'code', 'astra']) {
      await page.check('#' + filter);
      expected = expected.filter(w => w[filter + 'Url']);
      assert.deepEqual(await page.locator('#grid strong').allTextContents(), expected.map(w => w.title));
    }
    const first = expected[0];
    await page.locator('#grid .source').first().click();
    for (const url of [first.codeUrl, first.promptUrl]) {
      assert.equal(await page.locator(`dialog a[href="${url}"]`).count(), 1);
    }
    await page.keyboard.press('Escape');
    await page.click('#reset');
    assert.equal(await page.locator('#grid .tile').count(), list.length);
    assert.equal(await page.locator('.selectors input:checked').count(), 0);
    await page.check('#astra');
    const entries = list.filter(w => w.astraUrl);
    assert.equal(await page.locator('#astra-count').textContent(), String(entries.length));
    assert.deepEqual(await page.locator('#grid strong').allTextContents(), entries.map(w => w.title));
    await page.selectOption('#order', 'editorial');
    assert.deepEqual(await page.locator('#grid strong').allTextContents(), original.filter(w => w.astraUrl).map(w => w.title));
    await page.selectOption('#order', 'latest');
    if (section === 'works') {
      const preview = entries.find(w => w.access === 'preview');
      await page.locator('.tile').filter({ hasText: preview.title }).click();
      assert.equal(await page.locator('dialog a.cta').getAttribute('href'), preview.demoUrl);
      assert.match(await page.locator('dialog a.cta').textContent(), /演示/);
      await page.keyboard.press('Escape');
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.click('#film');
  assert(await page.locator('#astra').isHidden());
  assert.deepEqual(errors, []);
  console.log('Showcase browser OK');
} finally {
  await browser.close();
}
