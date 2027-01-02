// scripts/test-multi-source-and-nb3.mjs
// 全面验证多源站点适配器、通用 Awesome README 解析器、管道去重/增量保留，以及 public/cases.json 多源与 Nano Banana 3 覆盖率

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getAdaptor } from '../fetchers/adaptors/registry.mjs';
import { GoogleBlogAdaptor } from '../fetchers/adaptors/google-blog.mjs';
import { PromptHeroAdaptor } from '../fetchers/adaptors/prompthero.mjs';
import { BananaPromptsAdaptor } from '../fetchers/adaptors/bananaprompts.mjs';
import { extractCasesFromGitHubReadme, sanitizeEffects } from '../fetchers/case-extractor.mjs';
import { SmartDiscoveryExtractor } from '../fetchers/smart-discovery.mjs';
import { deduplicateCases, isNoiseSourceUrl, loadCuratedCases, mergePreservedCases } from './update.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

console.log('🧪 开始运行多源扩展与 Nano Banana 3 综合测试套件...\n');

// ── 1. Adaptor 路由匹配校验 ──────────────────────────────────────
console.log('1️⃣ 校验站点适配器路由匹配...');
assert(getAdaptor('https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3') instanceof GoogleBlogAdaptor);
assert(getAdaptor('https://blog.google/products-and-platforms/products/gemini/prompting-tips-nano-banana-pro/') instanceof GoogleBlogAdaptor);
assert(getAdaptor('https://prompthero.com/nano-banana-3-prompts') instanceof PromptHeroAdaptor);
assert(getAdaptor('https://bananaprompts.org/nano-banana-pro-prompts') instanceof BananaPromptsAdaptor);
console.log('  ✅ 4 类站点适配器路由全部精准匹配');

// ── 2. Google Cloud Nano Banana 3 开发者指南解析校验 ──────────────
console.log('2️⃣ 校验 GoogleBlogAdaptor 解析 Nano Banana 3 官方指南（含多轮对话链）...');
{
  const html = `
    <html><head><title>A developer's guide to Nano Banana 3</title></head><body>
      <div class="OYL9D">
        <section>prompt = "A die-cut sticker of a rocket launching"</section>
        <section><img src="https://storage.googleapis.com/gweb-cloudblog-publish/images/02-Sticker.max-2100x2100.png" /></section>
        <section>
          # Turn 1
          message = "Professional sports logo for Seattle Sasquatch basketball team with bold outlines."
          # Turn 2
          message = "Change the primary accent color to emerald green HEX #10B981 while preserving the mascot."
        </section>
        <section><img src="https://storage.googleapis.com/gweb-cloudblog-publish/images/06-Chat.max-2200x2200.png" /></section>
        <section>interactions.TextContent(text="Decompose the layers in this image.")</section>
        <section><img src="https://storage.googleapis.com/gweb-cloudblog-publish/images/08-Layers.max-2200x2200.png" /></section>
      </div>
    </body></html>`;
  const url = 'https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3';
  const cases = await getAdaptor(url).extract(html, url);
  assert.strictEqual(cases.length, 3, `应提取 3 个 NB3 官方案例，实际 ${cases.length}`);
  assert.strictEqual(cases[0].prompts[0].text, 'A die-cut sticker of a rocket launching');
  assert(cases[0].tags.includes('Nano Banana 3') && cases[0].tags.includes('透明背景'));
  assert.strictEqual(cases[1].prompts.length, 2, '多轮对话案例必须保留 2 步 Prompt Chain');
  assert(cases[2].tags.includes('图层拆解'));
  console.log('  ✅ Google Cloud Nano Banana 3 指南解析及多轮 Prompt 链通过');
}

// ── 3. Google Uniblog 轮播卡片 & 内联图文解析校验 ─────────────────
console.log('3️⃣ 校验 GoogleBlogAdaptor 解析 blog.google 轮播图与内联图文...');
{
  const html = `
    <html><head><title>Nano Banana Pro Prompt Tips</title></head><body>
      <uni-media-carousel-slide class="uni-media-carousel__slide">
        <script>{"play_video": "Play video"}</script>
        <img src="https://storage.googleapis.com/gweb-uniblog-publish-prod/images/Astronaut.width-1200.format-webp.webp" alt="storyboard about an astronaut" />
        <div class="uni-caption">Caption: Black and white sketch. Prompt: Create a cinematic storyboard for this astronaut scene</div>
      </uni-media-carousel-slide>
      <uni-inline-image class="uni-inline-image">
        <img src="https://storage.googleapis.com/gweb-uniblog-publish-prod/images/CatVideogame.width-1200.format-webp.webp" alt="Cat pixel game" />
        <p>Prompt: Recreate this cat as a 16-bit video game character in a retro platformer level.</p>
      </uni-inline-image>
    </body></html>`;
  const url = 'https://blog.google/products-and-platforms/products/gemini/prompting-tips-nano-banana-pro/';
  const cases = await getAdaptor(url).extract(html, url);
  assert.strictEqual(cases.length, 2, `应提取 2 个 Google Blog 案例，实际 ${cases.length}`);
  assert(!cases[0].prompts[0].text.includes('play_video'), '不应混入播放器 script JSON');
  assert.strictEqual(cases[0].prompts[0].text, 'Create a cinematic storyboard for this astronaut scene');
  assert.strictEqual(cases[1].prompts[0].text, 'Recreate this cat as a 16-bit video game character in a retro platformer level.');
  console.log('  ✅ Google Blog 轮播与内联图文提取干净无噪声');
}

// ── 4. PromptHero Next.js RSC 适配器校验 ─────────────────────────
console.log('4️⃣ 校验 PromptHeroAdaptor（含 NSFW/低质过滤与 CDN WebP 转换）...');
{
  const payloadObj = {
    initialResults: {
      items: [
        {
          prompt: {
            id: '1',
            slug: 'abc123',
            canonicalSlug: 'abc123-nano-banana-3-editorial',
            title: 'Nano Banana prompt: Minimalist Jil Sander editorial portrait',
            prompt: 'A man sitting on top of a matte white cube, minimalist Jil Sander fashion editorial, cool blue and grey studio tones, crisp shadows.',
            modelUsedVersion: 'nano-banana-3',
            isNsfw: false
          },
          asset: { url: 'https://cdn.prompthero.com/v1_testkey123' }
        },
        {
          prompt: {
            id: '2',
            slug: 'nsfw999',
            prompt: 'A very long prompt that should be skipped because it is marked nsfw by platform moderation rules.',
            modelUsedVersion: 'nano-banana-3',
            isNsfw: true
          },
          asset: { url: 'https://cdn.prompthero.com/v1_nsfwkey' }
        },
        {
          prompt: {
            id: '3',
            slug: 'short000',
            prompt: 'cool dog',
            modelUsedVersion: 'nano-banana-3',
            isNsfw: false
          },
          asset: { url: 'https://cdn.prompthero.com/v1_shortkey' }
        }
      ]
    }
  };
  const rscStr = JSON.stringify(payloadObj);
  const html = `<script>self.__next_f.push([1,${JSON.stringify(rscStr)}])</script>`;
  const url = 'https://prompthero.com/nano-banana-3-prompts';
  const cases = await getAdaptor(url).extract(html, url);
  assert.strictEqual(cases.length, 1, '应过滤 NSFW 与过短 prompt，仅保留 1 条高质量案例');
  assert.strictEqual(cases[0].images[0], 'https://img.prompthero.com/v1_testkey123/1080.webp');
  assert(cases[0].tags.includes('Nano Banana 3'));
  assert.strictEqual(cases[0].sourceUrl, 'https://prompthero.com/prompt/abc123-nano-banana-3-editorial');
  console.log('  ✅ PromptHeroAdaptor RSC 解析、过滤与图片转换通过');
}

// ── 5. BananaPrompts.org RSC 离行引用 ($42) 解析校验 ──────────────
console.log('5️⃣ 校验 BananaPromptsAdaptor（含 Next.js RSC $42 离行文本解析）...');
{
  const longPrompt = 'Ultra-realistic cinematic underground racing poster with dramatic neon lighting, triple-layer depth composition and crisp editorial typography.';
  const byteLenHex = Buffer.byteLength(longPrompt, 'utf8').toString(16);
  const rscBody = [
    `42:T${byteLenHex},${longPrompt}`,
    JSON.stringify({
      id: 'bp-1',
      title: 'Untitled',
      description: null,
      prompt: '$42',
      imageUrl: 'https://pub-example.r2.dev/images/racing-poster.webp',
      copyCount: 1500
    })
  ].join('\n');
  const html = `<script>self.__next_f.push([1,${JSON.stringify(rscBody)}])</script>`;
  const url = 'https://bananaprompts.org/nano-banana-pro-prompts';
  const cases = await getAdaptor(url).extract(html, url);
  assert.strictEqual(cases.length, 1, '应正确解析 $42 离行引用并提取 1 条案例');
  assert.strictEqual(cases[0].prompts[0].text, longPrompt);
  assert.strictEqual(cases[0].images[0], 'https://pub-example.r2.dev/images/racing-poster.webp');
  assert(!/^untitled$/i.test(cases[0].title), 'Untitled 应自动派生可读标题');
  console.log('  ✅ BananaPromptsAdaptor 离行文本解析与标题派生通过');
}

// ── 6. 通用 Awesome README 解析器校验 ────────────────────────────
console.log('6️⃣ 校验通用 Awesome README 提取器（相对路径归属、2D/2000s 标题保留、Gemini 优先、噪声过滤）...');
{
  const md = `
## Sponsors
![Ad](./assets/cyberbara-real-face-upload-banner.webp)
\`\`\`bash
pip install google-genai
\`\`\`

### NB3-001 · Luxury Watch Dial Swap Inside Binary Mask
<img src="public/images/prompts/cap-precision-mask.png" alt="Watch Mask" />
\`\`\`text
Apply precision mask editing strictly inside the uploaded binary mask covering the watch dial interior and lock 100% of pixels outside the mask.
\`\`\`

#### NB3-011 · 2D Game Sprite Sheet on Native Transparent PNG (via @fofrAI)
![Sprite](assets/previews/x-fofr-sprites.webp)
\`\`\`text
Create a horizontal 4-frame 2D side-scrolling platformer jump animation sprite sheet on a pure transparent PNG alpha background.
\`\`\`

### 1.2. 2000s Mirror Selfie (by [@tester](https://x.com/tester))
| Gemini | GPT-4o |
|---|---|
| <img src="https://cdn.example.com/gemini-selfie.png" alt="Selfie - Gemini"> | <img src="https://cdn.example.com/gpt4o-selfie.png" alt="Selfie - GPT-4o"> |
\`\`\`
Create a retro 2000s mirror selfie portrait with flash lighting and film grain aesthetic.
\`\`\`
`;
  const cases = await extractCasesFromGitHubReadme({
    title: 'nexu-io/awesome-nano-banana-3-prompts - README',
    url: 'https://github.com/nexu-io/awesome-nano-banana-3-prompts#readme',
    description: md,
    defaultBranch: 'main',
    source: 'github',
    type: 'readme'
  });
  assert.strictEqual(cases.length, 3, `应提取 3 个有效案例并跳过 Sponsors，实际 ${cases.length}`);
  assert.strictEqual(
    cases[0].images[0],
    'https://raw.githubusercontent.com/nexu-io/awesome-nano-banana-3-prompts/main/public/images/prompts/cap-precision-mask.png',
    '相对路径必须解析为当前仓库 raw 地址，绝不能错指 PicoTrex'
  );
  assert(cases[1].title.startsWith('2D Game Sprite Sheet'), `2D 前缀不得被误删，实际标题: ${cases[1].title}`);
  assert(cases[2].title.startsWith('2000s Mirror Selfie'), `2000s 前缀不得被误删，实际标题: ${cases[2].title}`);
  assert(!cases[2].title.includes('@tester'), '作者括号后缀应被清理');
  assert.strictEqual(cases[2].images[0], 'https://cdn.example.com/gemini-selfie.png', '双模型对比表应优先保留 Gemini 效果图');
  assert(cases[0].tags.includes('Nano Banana 3'));
  console.log('  ✅ 通用 Awesome README 提取器全部边界校验通过');
}

// ── 7. HTML 图片保留、启发式初筛与增量保留/去重校验 ──────────────
console.log('7️⃣ 校验 cleanHtmlToText 图片保留、isCandidateForLLM 与增量保留/去重...');
{
  const sd = new SmartDiscoveryExtractor();
  const cleaned = sd.cleanHtmlToText(
    '<html><body><nav>Menu</nav><article><p>Nano Banana 3 showcase</p><img src="https://cdn.example.com/demo.webp" /><img src="https://cdn.example.com/favicon.ico" /></article></body></html>'
  );
  assert(cleaned.includes('[IMAGE: https://cdn.example.com/demo.webp]'), 'cleanHtmlToText 必须保留正文图片 URL');
  assert(!cleaned.includes('favicon.ico'), 'cleanHtmlToText 必须过滤 favicon 噪声图');
  assert.strictEqual(sd.isCandidateForLLM('Nano Banana 3 native alpha transparency and layer decomposition'), true);
  assert.strictEqual(sd.isCandidateForLLM('GEMPIX 3 visual benchmark and prompt guide'), true);

  // 增量保留与去重校验
  const oldCases = [
    {
      title: 'Preserved Official Case',
      prompts: [{ text: 'A preserved official prompt with plenty of descriptive detail for verification.' }],
      images: ['https://storage.googleapis.com/example/preserved.png'],
      sourceUrl: 'https://cloud.google.com/blog/example-preserved'
    },
    {
      title: 'Noisy GitHub Issue',
      prompts: [{ text: 'Issue snippet without images' }],
      images: [],
      sourceUrl: 'https://github.com/org/repo/issues/123'
    }
  ];
  const freshCases = [
    {
      title: 'Fresh NB3 Case',
      prompts: [{ text: 'A brand new Nano Banana 3 transparent sticker prompt with crisp outlines.' }],
      images: ['https://storage.googleapis.com/example/new.png'],
      sourceUrl: 'https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3',
      confidence: 0.98
    },
    {
      title: 'Duplicate Without Image',
      prompts: [{ text: 'A brand new Nano Banana 3 transparent sticker prompt with crisp outlines.' }],
      images: [],
      sourceUrl: 'https://other.example.com/dup',
      confidence: 0.5
    }
  ];
  const merged = mergePreservedCases(freshCases, oldCases);
  const deduped = deduplicateCases(merged);
  assert.strictEqual(deduped.length, 2, '应保留未刷新的有图历史案例，同时剔除噪声 Issue 与无图重复项');
  assert(deduped.some(c => c.title === 'Preserved Official Case'));
  assert(deduped.some(c => c.title === 'Fresh NB3 Case' && c.images.length === 1));
  assert.strictEqual(isNoiseSourceUrl('https://www.google.com/goto?url=abc'), true);
  console.log('  ✅ 管道图片保留、增量保护与高质量去重校验通过');
}

// ── 8. 真实 public/cases.json 多源多样性与 Nano Banana 3 覆盖率验收 ──
console.log('8️⃣ 验收真实 public/cases.json 多源多样性与 Nano Banana 3 覆盖率...');
{
  const dataset = JSON.parse(fs.readFileSync(path.join(root, 'public', 'cases.json'), 'utf8'));
  const all = dataset.cases || [];
  const illustrated = all.filter(c => Array.isArray(c.images) && c.images.length > 0);
  const illustratedDomains = new Set();
  const illustratedSources = new Set();
  let nb3Count = 0;
  let noiseCount = 0;
  let misattributedPicoTrex = 0;

  for (const c of all) {
    const url = c.sourceUrl || '';
    if (isNoiseSourceUrl(url)) noiseCount++;

    let host = '';
    try { host = new URL(url).hostname; } catch {}

    if (Array.isArray(c.images) && c.images.length > 0) {
      if (host) illustratedDomains.add(host);
      illustratedSources.add(url.split('#')[0]);
      if (!url.includes('Awesome-Nano-Banana-images') && c.images.some(img => img.includes('PicoTrex/Awesome-Nano-Banana-images'))) {
        misattributedPicoTrex++;
      }
    }

    const sig = `${c.model || ''} ${(c.tags || []).join(' ')} ${c.title || ''} ${url}`;
    if (/nano[\s\-_]*banana[\s\-_]*3(?![dD]\b)|gempix\s*3|devs-guide-to-nano-banana-3/i.test(sig)) {
      nb3Count++;
    }
  }

  console.log(`  📊 总案例数: ${all.length} | 有配图案例: ${illustrated.length}`);
  console.log(`  🌐 有配图独立域名 (${illustratedDomains.size} 个): ${[...illustratedDomains].join(', ')}`);
  console.log(`  🍌 Nano Banana 3 案例数: ${nb3Count}`);

  assert(all.length >= 500, `总案例数应显著扩充 (>= 500)，实际 ${all.length}`);
  assert(illustrated.length / all.length >= 0.95, `有配图占比应 >= 95%，实际 ${(illustrated.length / all.length * 100).toFixed(1)}%`);
  assert(illustratedDomains.size >= 5, `有配图覆盖域名应 >= 5 个，实际 ${illustratedDomains.size}`);
  assert(illustratedDomains.has('cloud.google.com'), '必须覆盖 Google Cloud 官方博客');
  assert(illustratedDomains.has('blog.google'), '必须覆盖 Google 官方博客');
  assert(illustratedDomains.has('prompthero.com'), '必须覆盖 PromptHero 垂直画廊');
  assert(illustratedDomains.has('bananaprompts.org'), '必须覆盖 BananaPrompts.org 垂直画廊');
  assert(nb3Count >= 80, `Nano Banana 3 案例数应 >= 80，实际 ${nb3Count}`);
  assert.strictEqual(noiseCount, 0, `不得残留噪声来源 URL，实际发现 ${noiseCount}`);
  assert.strictEqual(misattributedPicoTrex, 0, `非 PicoTrex 案例不得误引用 PicoTrex 相对图片路径，实际发现 ${misattributedPicoTrex}`);

  // 校验 curated-cases.json 持久化与效果清洗防线
  const curated = loadCuratedCases();
  assert(curated.length >= 30, `curated-cases.json 应包含至少 30 件精选案例，实际 ${curated.length}`);
  const curatedInCases = all.filter(c => c.curated);
  assert.strictEqual(curatedInCases.length, curated.length, `public/cases.json 中精选案例数应与 curated-cases.json 一致 (${curated.length})`);
  const sampleSanitized = sanitizeEffects([
    'torealistic broken fragment',
    'ton type="button"></div>',
    'Author: [Bot](https://example.com)',
    '精准锁定光照与透视一致性'
  ]);
  assert.deepStrictEqual(sampleSanitized, ['精准锁定光照与透视一致性'], 'sanitizeEffects 必须剔除 HTML/链接/半词截断碎片并保留有效效果描述');
  const dirtyEffectsCount = all.reduce((sum, c) => sum + (c.effects || []).filter(e => /<\/?[a-z][^>]*>|-->|\]\(https?:|^[a-z]/.test(String(e))).length, 0);
  assert.strictEqual(dirtyEffectsCount, 0, `public/cases.json 不得残留 HTML/半词污染效果描述，实际发现 ${dirtyEffectsCount}`);
  console.log(`  ✨ 编辑精选常驻案例: ${curatedInCases.length} | 污染效果残留: ${dirtyEffectsCount}`);
  console.log('  ✅ 真实数据集多源多样性与 Nano Banana 3 覆盖率验收全部达标！');
}

console.log('\n🎉 所有多源扩展与 Nano Banana 3 综合测试全部通过！');
