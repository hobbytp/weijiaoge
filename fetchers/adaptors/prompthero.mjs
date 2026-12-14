// fetchers/adaptors/prompthero.mjs
// PromptHero (prompthero.com) 专用适配器：支持 Nano Banana / Nano Banana Pro / Nano Banana 3 画廊页面

import { JSDOM } from 'jsdom';
import { BaseAdaptor } from './base.mjs';
import { CASE_CATEGORIES, categorizeCase } from '../case-categorizer.mjs';
import { cleanPromptText } from '../text-utils.mjs';
import { extractBalancedJson, extractNextFPayload } from './rsc-utils.mjs';

function buildPromptHeroImageUrl(asset) {
  const rawUrl = asset?.url || '';
  if (!rawUrl || !rawUrl.startsWith('http')) return '';
  // 将 cdn.prompthero.com/<id> 转为更轻量且支持 CORS/WebP 的 img.prompthero.com/<id>/1080.webp
  const cdnMatch = rawUrl.match(/^https?:\/\/cdn\.prompthero\.com\/([a-zA-Z0-9_-]+)$/);
  if (cdnMatch) {
    return `https://img.prompthero.com/${cdnMatch[1]}/1080.webp`;
  }
  return rawUrl;
}

function buildReadableTitle(rawTitle, promptText) {
  let title = (rawTitle || '')
    .replace(/^Nano Banana(?: Pro| 2| 3)?\s+prompt:\s*/i, '')
    .replace(/\.{3,}$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // 如果标题是 JSON 片段或过短，基于 prompt 首句生成可读标题
  if (!title || title.startsWith('{') || title.length < 6) {
    const cleaned = promptText
      .replace(/^\{[\s\S]*?"(?:subject|description|scene|prompt)"\s*:\s*"([^"]+)"[\s\S]*$/i, '$1')
      .replace(/[{}"[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    title = cleaned.slice(0, 60);
  }

  if (title.length > 68) {
    title = title.slice(0, 65).trimEnd() + '...';
  }
  return title || 'PromptHero 精选案例';
}

function detectModelTags(modelVersion, url) {
  const combined = `${modelVersion || ''} ${url || ''}`;
  const tags = [];
  if (/nano[\s\-_]*banana[\s\-_]*3(?:\b|[-_])/i.test(combined)) {
    tags.push('Nano Banana 3');
  } else if (/nano[\s\-_]*banana[\s\-_]*pro(?:\b|[-_])/i.test(combined)) {
    tags.push('Nano Banana Pro');
  } else if (/nano[\s\-_]*banana[\s\-_]*2(?:\b|[-_])/i.test(combined)) {
    tags.push('Nano Banana 2');
  }
  return tags;
}

export class PromptHeroAdaptor extends BaseAdaptor {
  constructor() {
    super();
    this.name = 'PromptHeroAdaptor';
    this.priority = 95;
  }

  static match(url) {
    if (!url || typeof url !== 'string') return false;
    return /(?:^https?:\/\/)?(?:www\.)?prompthero\.com\//i.test(url);
  }

  async extract(content, url, options = {}) {
    if (!content || typeof content !== 'string') return [];

    // 1. 优先从 Next.js RSC initialResults.items 提取完整 Prompt、模型版本与图片
    const rscCases = this.extractFromRsc(content, url);
    if (rscCases.length > 0) {
      return rscCases;
    }

    // 2. DOM 兜底（当页面改版不再输出 initialResults 时）
    return this.extractFromDom(content, url);
  }

  extractFromRsc(html, pageUrl) {
    const rsc = extractNextFPayload(html);
    if (!rsc) return [];

    const marker = '"initialResults":{"items":';
    const markerIdx = rsc.indexOf(marker);
    if (markerIdx === -1) return [];

    const jsonSlice = extractBalancedJson(rsc, markerIdx + marker.length);
    if (!jsonSlice) return [];

    let items;
    try {
      items = JSON.parse(jsonSlice);
    } catch {
      return [];
    }

    if (!Array.isArray(items)) return [];

    const cases = [];
    const seenPrompts = new Set();

    for (const entry of items) {
      const pObj = entry?.prompt;
      const asset = entry?.asset;
      if (!pObj || pObj.isNsfw || pObj.possibleMinorNsfw || pObj.hidden || pObj.isPrivate) continue;

      const rawPrompt = typeof pObj.prompt === 'string' ? pObj.prompt : '';
      const promptText = cleanPromptText(rawPrompt);
      const wordCount = promptText.split(/\s+/).filter(Boolean).length;
      // 过滤过短或低信息量提示词
      if (promptText.length < 45 || wordCount < 6) continue;

      const dedupeKey = promptText.toLowerCase().slice(0, 120);
      if (seenPrompts.has(dedupeKey)) continue;

      const imageUrl = buildPromptHeroImageUrl(asset);
      if (!imageUrl) continue;

      seenPrompts.add(dedupeKey);

      const title = buildReadableTitle(pObj.title, promptText);
      const modelVersion = pObj.modelUsedVersion || pObj.metadata?.model || '';
      const modelTags = detectModelTags(modelVersion, pageUrl);
      const category = categorizeCase(title, pObj.description || '', [promptText]);
      const sourceUrl = pObj.canonicalSlug
        ? `https://prompthero.com/prompt/${pObj.canonicalSlug}`
        : pageUrl;

      const modelLabel = modelTags[0] || 'Nano Banana';
      const effects = [`PromptHero 社区高赞案例（${modelLabel}）`];

      cases.push({
        id: `prompthero_${pObj.slug || pObj.id || cases.length}`,
        title,
        category,
        categoryName: CASE_CATEGORIES[category] || '其他',
        prompts: [{ text: promptText }],
        effects,
        images: [imageUrl],
        tags: modelTags.length > 0 ? modelTags : undefined,
        model: modelVersion || undefined,
        sourceUrl,
        source: 'web',
        sourceType: 'gallery',
        confidence: 0.92,
        extractor: this.name,
        extractedAt: new Date().toISOString()
      });
    }

    return cases;
  }

  extractFromDom(html, pageUrl) {
    try {
      const dom = new JSDOM(html, { url: pageUrl });
      const doc = dom.window.document;
      const imgs = Array.from(doc.querySelectorAll('img[src*="img.prompthero.com"]'));
      const cases = [];
      const seen = new Set();

      for (const img of imgs) {
        const src = img.src;
        if (!src || seen.has(src)) continue;
        const alt = (img.alt || '').replace(/^AI generated:\s*/i, '').trim();
        const promptText = cleanPromptText(alt);
        if (promptText.length < 45 || promptText.split(/\s+/).filter(Boolean).length < 6 || promptText.endsWith('...')) continue;

        seen.add(src);
        const anchor = img.closest('a');
        const href = anchor?.getAttribute('href');
        const sourceUrl = href ? new URL(href, pageUrl).toString() : pageUrl;
        const title = buildReadableTitle('', promptText);
        const modelTags = detectModelTags('', pageUrl);
        const category = categorizeCase(title, '', [promptText]);

        cases.push({
          id: `prompthero_dom_${cases.length}`,
          title,
          category,
          categoryName: CASE_CATEGORIES[category] || '其他',
          prompts: [{ text: promptText }],
          effects: [`PromptHero 社区案例（${modelTags[0] || 'Nano Banana'}）`],
          images: [src],
          tags: modelTags.length > 0 ? modelTags : undefined,
          sourceUrl,
          source: 'web',
          sourceType: 'gallery',
          confidence: 0.82,
          extractor: this.name,
          extractedAt: new Date().toISOString()
        });
      }

      return cases;
    } catch {
      return [];
    }
  }
}
