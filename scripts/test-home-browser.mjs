import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ baseURL: process.env.WJG_TEST_URL || 'http://localhost:5173/', viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/^https:/, route => route.abort());
  await page.goto('./');
  const featured = page.locator('#lead .mainpiece');
  await featured.getByRole('heading', { name: '萤火归山 · 怒涛破阵' }).waitFor();
  await page.waitForFunction(() => document.querySelector('#lead .mainpiece img')?.naturalWidth > 0);
  await featured.getByRole('link', { name: '试玩萤火归山' }).click();
  await page.waitForURL('**/public/workshop/yinghuo/index.html');

  await page.goto('./');
  await page.locator('#more').getByRole('link', { name: '碧海之上的龙', exact: true }).click();
  await page.waitForURL('**/index.html?pick=dragon-experiment');
  await page.getByRole('heading', { name: '碧海之上的龙' }).waitFor();
  await page.locator('#launch').waitFor();

  await page.goto('./');
  const workshop = page.locator('#workshop');
  await workshop.getByRole('heading', { name: '万鱼成鲸' }).waitFor();
  await page.waitForFunction(() => document.querySelector('#workshop img')?.naturalWidth > 0);
  await workshop.getByRole('link', { name: '体验万鱼成鲸' }).click();
  await page.waitForURL('**/public/workshop/whale.html');
  await page.waitForFunction(() => typeof school !== 'undefined' && school.length === 10000);
  await page.getByRole('button', { name: '玩法与创作手记' }).click();
  await page.getByRole('heading', { name: '低头回望' }).waitFor();

  await page.goto('./shoal.html');
  await page.getByRole('heading', { name: '微蕉工坊' }).waitFor();
  assert.equal(await page.getByText('微蕉原创', { exact: true }).count(), 2);
  await page.waitForFunction(() => [...document.querySelectorAll('.workshop-grid img')].every(img => img.naturalWidth > 0));
  await page.getByRole('link', { name: '体验万鱼成鲸' }).click();
  await page.waitForURL('**/public/workshop/whale.html');
  await page.goBack();
  await page.getByRole('link', { name: '试玩萤火归山' }).click();
  await page.waitForURL('**/public/workshop/yinghuo/index.html');
  await page.getByRole('button', { name: '出战' }).click();
  await page.locator('#hud:visible').waitFor();
  await page.getByRole('button', { name: '暂停' }).click();
  await page.getByRole('button', { name: '继续战斗' }).click();
  await page.locator('#hud:visible').waitFor();

  await page.goto('./');
  await page.locator('.insight:visible').first().waitFor();
  await page.uncheck('#comments');
  assert.equal(await page.locator('.insight:visible, .note:visible').count(), 0);
  await page.click('.snow-fox');
  await page.locator('#stage .missing').waitFor();
  assert.equal(await page.locator('#review').evaluate(el => el.open), false);
  await page.click('.choices button:first-child');
  await page.click('#share');
  const link = (await page.inputValue('#link')).split('\n').at(-1);
  assert.equal(new URL(link).search, '?pick=snow-fox&shot=before');
  await page.goto('about:blank');
  await page.goto(link);
  await page.locator('.choices button:first-child[aria-pressed=true]').waitFor();

  await page.goto('./index.html?pick=kinetic-wave');
  await page.fill('#factor', '0.23');
  await page.reload();
  assert.equal(await page.inputValue('#factor'), '0.23');
  await page.click('a[href="wind.html#journal"]');
  await page.click('#dismiss');
  await page.fill('#word', '风语');
  await page.click('#share');
  const gift = await page.inputValue('#link');
  assert.equal(new URL(gift).hash, '#gift=' + encodeURIComponent('风语'));
  await page.goto('about:blank');
  await page.goto(gift);
  await page.locator('#openGift').waitFor();
  assert.equal(await page.inputValue('#word'), '');
  await page.click('#openGift');
  assert.equal(await page.inputValue('#word'), '风语');
  assert.equal(new URL(page.url()).hash, '');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#source')]);
  const html = await readFile(await download.path(), 'utf8');
  assert(!html.includes('风语') && !html.includes(encodeURIComponent('风语')));
  assert.deepEqual(errors, []);
  console.log('Home browser OK');
} finally {
  await browser.close();
}
