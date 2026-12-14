// fetchers/adaptors/bananaprompts.mjs
// BananaPrompts.org 垂直画廊专用适配器：解析 Next.js RSC 数据与离行字符串引用 ($XX)

import { BaseAdaptor } from './base.mjs';
import { CASE_CATEGORIES, categorizeCase } from '../case-categorizer.mjs';
import { cleanPromptText } from '../text-utils.mjs';
import {
  buildRscTextRefMap,
  extractBalancedJson,
  extractNextFPayload,
  resolveRscString
} from './rsc-utils.mjs';

function stripSurroundingQuotes(text) {
  let cleaned = (text || '').trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith('“') && cleaned.endsWith('”'))) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function deriveTitle(rawTitle, promptText, imageUrl) {
  const candidate = (rawTitle || '').trim();
  if (candidate && !/^untitled$/i.test(candidate) && candidate.length >= 4) {
    return candidate.length > 68 ? candidate.slice(0, 65).trimEnd() + '...' : candidate;
  }

  // 尝试从提示词第一句提取可读标题
  const firstSentence = promptText
    .split(/[\n.!。！？]/)[0]
    .replace(/^(?:create|generate|make|a|an|the)\s+(?:photo|image|picture)\s+(?:of\s+)?/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (firstSentence.length >= 8) {
    return firstSentence.length > 62 ? firstSentence.slice(0, 59).trimEnd() + '...' : firstSentence;
  }

  // 最后回退至图片文件名可读化
  if (imageUrl) {
    const fileStem = imageUrl.split('/').pop()?.replace(/\.[a-z0-9]+$/i, '')?.replace(/[-_]+/g, ' ')?.trim();
    if (fileStem && fileStem.length >= 4) return fileStem;
  }

  return 'BananaPrompts 精选案例';
}

export class BananaPromptsAdaptor extends BaseAdaptor {
  constructor() {
    super();
    this.name = 'BananaPromptsAdaptor';
    this.priority = 95;
  }

  static match(url) {
    if (!url || typeof url !== 'string') return false;
    return /(?:^https?:\/\/)?(?:www\.)?bananaprompts\.org\b/i.test(url);
  }

  async extract(content, url, options = {}) {
    if (!content || typeof content !== 'string') return [];

    const rsc = extractNextFPayload(content);
    if (!rsc) return [];

    const refMap = buildRscTextRefMap(rsc);
    const cases = [];
    const seenImages = new Set();
    const seenPrompts = new Set();

    // 定位所有包含 `"prompt":` 与 `"imageUrl":` 的 JSON 对象
    let searchPos = 0;
    while (searchPos < rsc.length) {
      const idIdx = rsc.indexOf('{"id":', searchPos);
      if (idIdx === -1) break;

      const slice = extractBalancedJson(rsc, idIdx);
      if (!slice) {
        searchPos = idIdx + 6;
        continue;
      }

      searchPos = idIdx + slice.length;

      if (!slice.includes('"prompt":') || !slice.includes('"imageUrl":')) {
        continue;
      }

      let obj;
      try {
        obj = JSON.parse(slice);
      } catch {
        continue;
      }

      const rawPrompt = resolveRscString(obj.prompt, refMap);
      const promptText = cleanPromptText(stripSurroundingQuotes(rawPrompt));
      const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';

      if (promptText.length < 30 || !imageUrl.startsWith('http')) continue;

      const promptKey = promptText.toLowerCase().slice(0, 120);
      if (seenImages.has(imageUrl) || seenPrompts.has(promptKey)) continue;

      seenImages.add(imageUrl);
      seenPrompts.add(promptKey);

      const title = deriveTitle(obj.title, promptText, imageUrl);
      const category = categorizeCase(title, obj.description || '', [promptText]);

      const tags = [];
      if (/nano[\s\-_]*banana[\s\-_]*3/i.test(`${url} ${promptText}`)) {
        tags.push('Nano Banana 3');
      } else if (/nano[\s\-_]*banana[\s\-_]*pro/i.test(url)) {
        tags.push('Nano Banana Pro');
      }

      const copyCount = Number(obj.copyCount) || 0;
      const effects = copyCount > 100
        ? [`BananaPrompts.org 热门案例（${copyCount.toLocaleString('en-US')} 次复制）`]
        : ['BananaPrompts.org 精选提示词案例'];

      cases.push({
        id: `bananaprompts_${obj.id || cases.length}`,
        title,
        category,
        categoryName: CASE_CATEGORIES[category] || '其他',
        prompts: [{ text: promptText }],
        effects,
        images: [imageUrl],
        tags: tags.length > 0 ? tags : undefined,
        sourceUrl: url,
        source: 'web',
        sourceType: 'gallery',
        confidence: 0.9,
        extractor: this.name,
        extractedAt: new Date().toISOString()
      });
    }

    return cases;
  }
}
