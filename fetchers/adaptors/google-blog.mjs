// fetchers/adaptors/google-blog.mjs
// Google 官方博客 (Google Cloud Blog / Google Blog / Google Developers Blog / DeepMind) 专用适配器

import { JSDOM } from 'jsdom';
import { BaseAdaptor } from './base.mjs';
import { CASE_CATEGORIES, categorizeCase } from '../case-categorizer.mjs';
import { cleanPromptText } from '../text-utils.mjs';

/**
 * 从 Google Cloud Python SDK 代码块文本中提取所有干净的 prompt 字符串（支持多轮对话）
 * @param {string} codeText
 * @returns {string[]}
 */
function extractPythonPrompts(codeText) {
  if (!codeText || typeof codeText !== 'string') return [];
  const prompts = [];
  const seen = new Set();

  const addPrompt = (raw) => {
    const cleaned = cleanPromptText(raw.replace(/\\n/g, '\n').replace(/\\"/g, '"').trim());
    if (cleaned.length >= 12 && !seen.has(cleaned)) {
      seen.add(cleaned);
      prompts.push(cleaned);
    }
  };

  // 1. 三引号多行字符串: prompt = """...""" 或 message = """..."""
  const tripleRx = /(?:prompt|message)\s*=\s*"""([\s\S]*?)"""/g;
  let m;
  while ((m = tripleRx.exec(codeText)) !== null) {
    addPrompt(m[1]);
  }

  // 2. 双引号单行字符串: prompt = "..." 或 message = "..."
  const doubleRx = /(?:prompt|message)\s*=\s*"((?:[^"\\]|\\.)+)"/g;
  while ((m = doubleRx.exec(codeText)) !== null) {
    addPrompt(m[1]);
  }

  // 3. interactions.TextContent(text="...")
  const textContentRx = /TextContent\s*\(\s*text\s*=\s*"((?:[^"\\]|\\.)+)"/g;
  while ((m = textContentRx.exec(codeText)) !== null) {
    addPrompt(m[1]);
  }

  return prompts;
}

const DEVS_GUIDE_NB3_META = [
  {
    match: '01-Image-Gen',
    title: 'Nano Banana 3 精准胶片街拍与立体文字融合',
    effect: '使用 35mm 慢速追拍质感与精准气泡立体字排版生成高真实度街拍大片',
    category: 'artistic',
    tags: ['Nano Banana 3', '海报排版', '材质光影']
  },
  {
    match: '02-Sticker',
    title: 'Nano Banana 3 原生透明背景贴纸（RGBA Alpha）',
    effect: '直接通过 background="transparent" 生成带原生 Alpha 透明通道的模切贴纸，无需抠图',
    category: 'design',
    tags: ['Nano Banana 3', '透明背景', '产品设计']
  },
  {
    match: '03-Search',
    title: 'Nano Banana 3 实时联网搜索生图：大会活动海报',
    effect: '结合 GoogleSearch 实时检索最新活动日期与地点，并开启高阶 Thinking 渲染精准 Google Sans 排版',
    category: 'business',
    tags: ['Nano Banana 3', '实时联网', '海报排版']
  },
  {
    match: '04-Video',
    title: 'Nano Banana 3 视频帧理解转信息图（Video-to-Image）',
    effect: '直接输入 YouTube / MP4 视频内容，由模型自动解析视频中的检索词并汇总生成浅蓝白主题信息图',
    category: 'education',
    tags: ['Nano Banana 3', '视频生图', '海报排版']
  },
  {
    match: '05-Ref-Images',
    title: 'Nano Banana 3 多图参考穿搭合成与一致性控制',
    effect: '单次传入 6 张服饰与人物参考图，精准组合裤装、衬衫、风衣、靴子与手包并保持细节一致',
    category: 'clothing',
    tags: ['Nano Banana 3', '多图参考', '人物角色']
  },
  {
    match: '06-Chat',
    title: 'Nano Banana 3 多轮对话迭代设计球队 Logo',
    effect: '通过多轮上下文对话先生成西雅图大脚怪篮球队徽初稿，再定向精修局部视觉元素',
    category: 'design',
    tags: ['Nano Banana 3', '局部修图', '品牌规范']
  },
  {
    match: '07-Mask',
    title: 'Nano Banana 3 二值硬蒙版精准局部重绘（Hard Mask）',
    effect: '传入底图与二值 PNG 蒙版，严格锁定蒙版外像素零漂移，仅在指定区域添加蓝绿皮革条纹',
    category: 'design',
    tags: ['Nano Banana 3', '精准蒙版', '局部修图']
  },
  {
    match: '08-Layers',
    title: 'Nano Banana 3 智能图层拆解（Multi-Layer Decomposition）',
    effect: '单次请求将室内场景拆解为完整背景板与多个可独立编辑的透明前景栅格图层',
    category: 'scene',
    tags: ['Nano Banana 3', '图层拆解', '透明背景']
  },
  {
    match: '09-SVG',
    title: 'Nano Banana 3 可编辑分层 SVG 杂志封面设计',
    effect: '基于品牌风格指南生成自带可编辑实时文字（<text>）与命名分组图层的自包含矢量 SVG 封面',
    category: 'design',
    tags: ['Nano Banana 3', 'SVG分层', '海报排版', '品牌规范']
  },
  {
    match: '10-Upscale',
    title: 'Nano Banana 3 原生 8K 高清直出放大（Direct Upsampling）',
    effect: '通过 task="upscale" 与 image_size="8K" 直接对低分辨率原图进行无损构图超分放大并保存至云存储',
    category: 'enhancement',
    tags: ['Nano Banana 3', '8K超分'],
    fallbackPrompt: 'Upscale the uploaded low-resolution image directly to 8K resolution (task="upscale", image_size="8K") while strictly preserving original composition, fine textures, and aspect ratio.'
  }
];

function extractCaptionPrompts(captionText) {
  if (!captionText) return [];
  const cleaned = captionText
    .replace(/\s+/g, ' ')
    .replace(/^Caption:\s*[\s\S]*?(?=Prompt(?:\s*\d+)?\s*:)/i, '')
    .trim();

  // 支持多步 Prompt 1: ... Prompt 2: ...
  const multiMatches = [...cleaned.matchAll(/Prompt\s*\d+\s*:\s*([\s\S]*?)(?=Prompt\s*\d+\s*:|$)/gi)];
  if (multiMatches.length > 0) {
    return multiMatches
      .map(m => cleanPromptText(m[1]))
      .filter(p => p.length >= 12);
  }

  const singleMatch = cleaned.match(/Prompt\s*:\s*([\s\S]+)$/i);
  if (singleMatch) {
    const p = cleanPromptText(singleMatch[1]);
    return p.length >= 12 ? [p] : [];
  }

  return [];
}

function buildBlogTitleFromAltOrPrompt(alt, promptText, isPro) {
  const cleanAlt = (alt || '').replace(/\s+/g, ' ').trim();
  const prefix = isPro ? 'Nano Banana Pro: ' : 'Google 官方示例: ';
  if (cleanAlt && cleanAlt.length >= 6 && cleanAlt.length <= 70 && !/^https?:\/\//i.test(cleanAlt)) {
    const capAlt = cleanAlt.charAt(0).toUpperCase() + cleanAlt.slice(1);
    return `${prefix}${capAlt}`;
  }
  const snippet = promptText.split(/[.!?\n]/)[0].trim().slice(0, 52);
  return `${prefix}${snippet}${promptText.length > 52 ? '...' : ''}`;
}

export class GoogleBlogAdaptor extends BaseAdaptor {
  constructor() {
    super();
    this.name = 'GoogleBlogAdaptor';
    this.priority = 100;
  }

  /**
   * 匹配 Google 官方博客域名
   * @param {string} url
   * @returns {boolean}
   */
  static match(url) {
    if (!url || typeof url !== 'string') return false;
    return /(?:cloud\.google\.com\/blog|blog\.google|developers\.googleblog\.com|deepmind\.google)/i.test(url);
  }

  /**
   * 提取 Google 博客中的案例
   * @param {string} content - HTML 或文本内容
   * @param {string} url - 来源 URL
   * @param {object} options - 附加选项
   * @returns {Promise<Array>}
   */
  async extract(content, url, options = {}) {
    if (!content || typeof content !== 'string') return [];

    try {
      const dom = new JSDOM(content);
      const doc = dom.window.document;

      // 1. Google Cloud 《Ultimate prompting guide for Nano Banana》
      if (url.includes('ultimate-prompting-guide') || doc.title?.includes('ultimate Nano Banana prompting guide')) {
        return this.extractUltimatePromptingGuideCases(doc, url, options);
      }

      // 2. Google Cloud 《Developer's guide to Nano Banana 3》
      if (url.includes('devs-guide-to-nano-banana-3') || /developer'?s guide to nano banana 3/i.test(doc.title || '')) {
        return this.extractDevsGuideNB3Cases(doc, url, options);
      }

      // 3. Google Blog (blog.google) 轮播卡片 / 图文 Figure 格式（如 Nano Banana Pro Prompt Tips、10 Examples）
      if (/blog\.google/i.test(url)) {
        const uniblogCases = this.extractGoogleUniblogCases(doc, url, options);
        if (uniblogCases.length > 0) {
          return uniblogCases;
        }
      }

      // 4. 针对通用 Google 博客文章的 DOM 解析兜底
      return this.extractGenericGoogleBlogCases(doc, url, options);
    } catch (err) {
      console.error('[GoogleBlogAdaptor] 解析出错:', err.message);
      return [];
    }
  }

  /**
   * 针对 Google Cloud 官方《Developer's guide to Nano Banana 3》的结构化提取
   * 从 .OYL9D 交替的代码区块与 2200px 官方效果图中精准配对提取 10 个核心 Nano Banana 3 案例
   */
  extractDevsGuideNB3Cases(doc, url, options = {}) {
    const cases = [];
    const container = doc.querySelector('.OYL9D') || doc.querySelector('article') || doc.body;
    const children = Array.from(container.children);
    const usedImages = new Set();

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const imgs = Array.from(child.querySelectorAll('img'))
        .map(img => img.src || img.getAttribute('src'))
        .filter(src => src && src.startsWith('https://storage.googleapis.com/'));
      const uniqueImgs = [...new Set(imgs)].filter(src => !usedImages.has(src));

      if (uniqueImgs.length === 0) continue;

      const primaryImg = uniqueImgs[0];
      const meta = DEVS_GUIDE_NB3_META.find(m => primaryImg.includes(m.match));
      if (!meta) continue;

      // 向前扫描最多 3 个兄弟区块，提取 Python SDK 代码中的 prompt / message / TextContent
      let extractedPrompts = [];
      for (let back = 1; back <= 3 && i - back >= 0; back++) {
        const prevText = children[i - back]?.textContent || '';
        const found = extractPythonPrompts(prevText);
        if (found.length > 0) {
          extractedPrompts = found;
          break;
        }
      }

      if (extractedPrompts.length === 0 && meta.fallbackPrompt) {
        extractedPrompts = [meta.fallbackPrompt];
      }

      if (extractedPrompts.length === 0) continue;

      usedImages.add(primaryImg);

      cases.push({
        id: `google_nb3_${meta.match.toLowerCase()}`,
        title: meta.title,
        category: meta.category,
        categoryName: CASE_CATEGORIES[meta.category] || '设计相关',
        prompts: extractedPrompts.map(text => ({ text })),
        effects: [meta.effect],
        images: uniqueImgs,
        tags: meta.tags,
        model: 'nano-banana-3',
        sourceUrl: url,
        source: 'web',
        sourceType: 'article',
        confidence: 0.98,
        extractor: this.name,
        extractedAt: new Date().toISOString()
      });
    }

    return cases;
  }

  /**
   * 针对 Google 官方博客 (blog.google) 轮播图 (<uni-media-carousel-slide>) 与图文 (<figure>) 的通用提取
   */
  extractGoogleUniblogCases(doc, url, options = {}) {
    // 清理内联 script/style，防止视频播放器配置 JSON 混入 caption 文本
    doc.querySelectorAll('script, style, noscript').forEach(el => el.remove());

    const cases = [];
    const seenImages = new Set();
    const isPro = /nano-banana-pro/i.test(url) || /nano banana pro/i.test(doc.title || '');
    const isNB3 = /nano-banana-3/i.test(url) || /nano banana 3/i.test(doc.title || '');
    const modelTag = isNB3 ? 'Nano Banana 3' : (isPro ? 'Nano Banana Pro' : '');

    const addFromContainer = (container) => {
      const img = container.querySelector('img[src*="gweb-uniblog-publish-prod"]');
      if (!img) return;
      const src = img.src || img.getAttribute('src') || '';
      if (!src || seenImages.has(src) || src.includes('width-200') || src.includes('fill-300x300')) return;

      const captionEl = container.querySelector('[class*="caption"], figcaption') || container;
      const prompts = extractCaptionPrompts(captionEl.textContent || '');
      if (prompts.length === 0) return;

      seenImages.add(src);
      const title = buildBlogTitleFromAltOrPrompt(img.alt, prompts[0], isPro);
      const category = categorizeCase(title, img.alt || '', prompts);
      const effects = [
        img.alt && img.alt.length >= 8
          ? `Google 官方示例效果：${img.alt.trim()}`
          : 'Google 官方博客精选生图与编辑案例'
      ];

      cases.push({
        id: `google_uniblog_${cases.length + 1}`,
        title,
        category,
        categoryName: CASE_CATEGORIES[category] || '其他',
        prompts: prompts.map(text => ({ text })),
        effects,
        images: [src],
        tags: modelTag ? [modelTag] : undefined,
        model: isNB3 ? 'nano-banana-3' : (isPro ? 'nano-banana-pro' : undefined),
        sourceUrl: url,
        source: 'web',
        sourceType: 'article',
        confidence: 0.94,
        extractor: this.name,
        extractedAt: new Date().toISOString()
      });
    };

    // 模式 A：Google Blog 轮播卡片 (如 prompting-tips-nano-banana-pro)
    const slides = Array.from(doc.querySelectorAll('uni-media-carousel-slide, .uni-media-carousel__slide'));
    for (const slide of slides) {
      addFromContainer(slide);
    }

    // 模式 B：Google Blog 独立图文容器 (如 gemini-nano-banana-examples 的 <uni-inline-image>)
    const figures = Array.from(doc.querySelectorAll('uni-inline-image, .uni-inline-image, figure, .uni-article-image'));
    for (const fig of figures) {
      addFromContainer(fig);
    }

    return cases;
  }

  /**
   * 针对 2026 年新版《Ultimate prompting guide for Nano Banana》（Nano Banana 3 终极指南）的动态结构化提取
   * 逐个配对 .OYL9D 内的 2200px 官方效果图与紧邻的前置段落提示词
   */
  extractUltimateGuideNB3Edition(children, url) {
    const cases = [];
    const usedImages = new Set();

    const extractQuotedPrompt = (paragraphText) => {
      if (!paragraphText) return '';
      // 优先提取 Prompt: "..." 或 Label: "..." 中的最外层引号提示词（支持内部带短双引号如 "MOTION"）
      const colonQuoteIdx = paragraphText.search(/(?:Prompt|[:：—-])\s*"/);
      if (colonQuoteIdx !== -1) {
        const firstQuote = paragraphText.indexOf('"', colonQuoteIdx);
        const lastQuote = paragraphText.lastIndexOf('"');
        if (firstQuote !== -1 && lastQuote > firstQuote + 25) {
          return cleanPromptText(paragraphText.slice(firstQuote + 1, lastQuote));
        }
      }
      // 其次检查整段引号
      const firstQ = paragraphText.indexOf('"');
      const lastQ = paragraphText.lastIndexOf('"');
      if (firstQ !== -1 && lastQ > firstQ + 30) {
        return cleanPromptText(paragraphText.slice(firstQ + 1, lastQ));
      }
      return '';
    };

    const filenameToTitle = (imgUrl) => {
      const stem = (imgUrl.split('/').pop() || '')
        .replace(/\.max-\d+x\d+.*$/i, '')
        .replace(/^[0-9]+[a-z]?_-_/i, '')
        .replace(/_[A-Za-z0-9]{3,8}$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      return stem ? `Nano Banana 3: ${stem}` : 'Nano Banana 3 官方终极指南案例';
    };

    for (let i = 1; i < children.length; i++) {
      const child = children[i];
      const imgs = Array.from(child.querySelectorAll('img'))
        .map(img => img.src || img.getAttribute('src'))
        .filter(src => src && src.startsWith('https://storage.googleapis.com/gweb-cloudblog-publish/images/') && !src.includes('0_hero'));
      const uniqueImgs = [...new Set(imgs)].filter(src => !usedImages.has(src));
      if (uniqueImgs.length === 0) continue;

      const primaryImg = uniqueImgs[0];
      // 跳过纯首图或无独立提示词段落的纯展示插图
      if (/01_-_Hero|17a_-_|17b_-_/.test(primaryImg)) continue;

      const prevSection = children[i - 1];
      if (!prevSection) continue;

      const paragraphs = Array.from(prevSection.querySelectorAll('p, li'))
        .map(p => p.textContent.replace(/\s+/g, ' ').trim())
        .filter(t => t.length >= 30);

      if (paragraphs.length === 0) continue;

      // 从后向前查找最具体的提示词段落（跳过通用 "Video or PDF" 等下一节过渡项，优先匹配当前图片主题）
      let bestPrompt = '';
      let bestLabel = '';
      let bestEffect = '';

      // 优先选择带引号 prompt 且与图片主题匹配的段落
      for (let idx = paragraphs.length - 1; idx >= 0; idx--) {
        const p = paragraphs[idx];
        // 如果是 14_-_Grounded_infographic，优先选包含 Search-grounded infographic 的段落
        if (primaryImg.includes('Grounded_infographic') && /Video or PDF:/i.test(p) && idx > 0) {
          continue;
        }
        const quoted = extractQuotedPrompt(p);
        if (quoted.length >= 25) {
          bestPrompt = quoted;
          const labelMatch = p.match(/^([^:：]{3,75})[:：]/);
          bestLabel = labelMatch ? labelMatch[1].trim() : '';
          bestEffect = p.slice(0, 140);
          break;
        }
      }

      // 若为多轮工作流 / 品牌延伸 / 8K 超分等工作流说明段（无双引号包裹），取最后一段工作流指令
      if (!bestPrompt) {
        const lastP = paragraphs[paragraphs.length - 1];
        if (/(?:Chained design session|Spark to brand|Upscaling to 8K|wireframe-to-photo)/i.test(lastP)) {
          const colonIdx = lastP.indexOf(':');
          bestLabel = colonIdx > 0 && colonIdx < 80 ? lastP.slice(0, colonIdx).trim() : '';
          bestPrompt = cleanPromptText(colonIdx > 0 && colonIdx < 80 ? lastP.slice(colonIdx + 1) : lastP);
          bestEffect = bestLabel || lastP.slice(0, 120);
        }
      }

      if (!bestPrompt || bestPrompt.length < 25) continue;

      usedImages.add(primaryImg);

      const title = bestLabel
        ? `Nano Banana 3: ${bestLabel.replace(/^Step\s*\d+\s*\(([^)]+)\)$/i, '$1')}`
        : filenameToTitle(primaryImg);
      const category = categorizeCase(title, primaryImg, [bestPrompt]);

      cases.push({
        id: `google_ultimate_nb3_${cases.length + 1}`,
        title,
        category,
        categoryName: CASE_CATEGORIES[category] || '设计相关',
        prompts: [{ text: bestPrompt }],
        effects: [bestEffect || 'Google Cloud 官方 Nano Banana 3 终极提示词指南实操案例'],
        images: uniqueImgs,
        tags: ['Nano Banana 3'],
        model: 'nano-banana-3',
        sourceUrl: url,
        source: 'web',
        sourceType: 'article',
        confidence: 0.96,
        extractor: this.name,
        extractedAt: new Date().toISOString()
      });
    }

    return cases;
  }

  /**
   * 针对《Ultimate prompting guide for Nano Banana》文章的结构化案例提取
   * 同时兼容 2025 初代版（12 组案例）与 2026 年升级后的 Nano Banana 3 终极指南（动态解析全部官方 NB3 图文案例）
   */
  extractUltimatePromptingGuideCases(doc, url, options = {}) {
    const container = doc.querySelector('.OYL9D') || doc.querySelector('article') || doc.body;
    const children = Array.from(container.children);
    const containerText = container.textContent || '';

    // 判断是否为 2026 升级版 Nano Banana 3 终极指南
    const isNB3Edition = /What's new in Nano Banana 3|Layer_decomposition|Transparent_cutouts_for_ecommerce/i.test(container.innerHTML || containerText);
    if (isNB3Edition) {
      return this.extractUltimateGuideNB3Edition(children, url);
    }

    const cases = [];

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const imgs = Array.from(child.querySelectorAll('img'))
        .map(img => img.src || img.getAttribute('src'))
        .filter(src => src && src.startsWith('http'));
      const uniqueImgs = [...new Set(imgs)];

      // 命中图片区块且前面存在关联文本区块
      if (uniqueImgs.length > 0 && i > 0) {
        const textChild = children[i - 1];
        const text = textChild.textContent.trim();

        let title = '';
        let prompt = '';
        let effect = '';
        let category = 'design';

        if (text.includes('Text-to-image generation without references') || text.includes('striking fashion model')) {
          title = '纯文本直接生图：时尚杂志模特大片';
          prompt = '[Subject] A striking fashion model wearing a tailored brown dress, sleek boots, and holding a structured handbag. [Action] Posing with a confident, statuesque stance, slightly turned. [Location/context] A seamless, deep cherry red studio backdrop. [Composition] Medium-full shot, center-framed. [Style] Fashion magazine style editorial, shot on medium-format analog film, pronounced grain, high saturation, cinematic lighting effect.';
          effect = '无需参考图，通过结构化公式（主体+动作+场景+构图+风格）精准生成杂志级时尚大片';
          category = 'design';
        } else if (text.includes('Multimodal generation') || text.includes('napkin sketch')) {
          title = '多图参考生成：手绘草图+布料材质转 3D 扶手椅';
          prompt = 'Using the attached napkin sketch as the structure and the attached fabric sample as the texture [References], transform this into a high-fidelity 3D armchair render [Relationship]. Place it in a sun-drenched, minimalist living room [New Scenario].';
          effect = '同时结合餐巾纸草图结构与面料样本材质，将创意转化为极简客厅环境中的高精度 3D 渲染图';
          category = 'design';
        } else if (text.includes('Remove the man') || text.includes('Semantic masking')) {
          title = '对话式局部修图：语义遮罩消除画面人物';
          prompt = 'Remove the man from the photo';
          effect = '无需手动涂抹蒙版，直接通过自然语言语义遮罩在保持画面主体背景不变的前提下无痕消除指定人物';
          category = 'scene';
        } else if (text.includes('Adding elements') || text.includes('Upload a base image and an object image')) {
          title = '图像合成：多图融合与添加元素';
          prompt = 'Upload a base image and an object image, and tell the model to combine them naturally into a cohesive scene.';
          effect = '上传底图与独立物体图，由模型智能计算光影与遮挡关系，完成自然无痕的图像合成';
          category = 'scene';
        } else if (text.includes('Style transfer') && !text.includes('Adding elements')) {
          title = '艺术风格迁移：现代街景转梵高印象派油画';
          prompt = 'Recreate this photo of a modern city street into a Van Gogh-style painting, preserving its exact composition while transforming the artistic brushstrokes and textures.';
          effect = '忠实还原现代城市街道的原始空间透视与几何结构，赋予梵高画派浓郁笔触与色彩韵味';
          category = 'style';
        } else if (text.includes('Real-time information') || text.includes('San Francisco')) {
          title = '实时网络搜索生图：旧金山天气微缩杯中城';
          prompt = '[Search for current weather and date in San Francisco] + [Analytically, use this data to modify the scene (e.g., if raining, make it look grey and rainy)] + [Visualize this in a miniature city-in-a-cup concept embedded within a realistic, modern smartphone UI.';
          effect = '联网实时抓取旧金山即时天气与日期信息，将天气状态具象化渲染为手机界面中的微缩杯中城';
          category = 'scene';
        } else if (text.includes('A high-end, glossy commercial beauty shot') || text.includes('Text rendering & localization')) {
          title = '精准文字排版与多语言本地化：美妆产品商用大片';
          prompt = 'A high-end, glossy commercial beauty shot of a sleek, minimalist nude-colored face moisturizer jar resting on a warm studio background. The lighting is soft and radiant. Next to the product, render three lines of text with the following exact styling: For the top line, the word "GLOW" in a flowing, elegant Brush Script font. For the middle line, the text "10% OFF" in a heavy, blocky Impact font. For the bottom line, the text "Your First Order" in a thin, minimalist Century Gothic font. Then translate the text into Korean and Arabic.';
          effect = '实现高精度多字体排版（手写字体、厚重粗体、极简无衬线），并支持同步韩文与阿拉伯文多语言本地化';
          category = 'business';
        } else if (text.includes('typographic poster') && text.includes('New York')) {
          title = '镂空文字窗口海报设计：纽约天际线剪影';
          prompt = 'A typographic poster with a solid black background, bold letters spell "New York", filling the center of the frame. The text acts as a cut-out window. A photograph of New York skyline is visible ONLY inside the letterforms.';
          effect = '纯黑背景海报中将居中粗体字形作为镂空视窗，使纽约天际线仅在字母形态内部穿透显现';
          category = 'design';
        } else if (text.includes('Design your lighting') || text.includes('Chiaroscuro')) {
          title = '创意总监级布光：柔光箱与明暗对照法 (Chiaroscuro)';
          prompt = 'Chiaroscuro lighting with harsh, high contrast, studio three-point softbox setup, and golden hour backlighting creating long dramatic shadows.';
          effect = '运用摄影专业三点柔光箱与明暗对照法，精准掌控被摄主体的高反差戏剧性光影与边缘金色轮廓光';
          category = 'artistic';
        } else if (text.includes('camera, lens, and focus') || text.includes('GoPro')) {
          title = '相机硬件与镜头透视：GoPro 视角与大光圈浅景深';
          prompt = 'Action shot taken on a GoPro for an immersive, distorted action feel, low-angle shot with a shallow depth of field (f/1.8).';
          effect = '指定特定摄影器材型号与参数，精确控制 GoPro 动态鱼眼透视、极端低角度视角与 f/1.8 焦外虚化';
          category = 'artistic';
        } else if (text.includes('color grading and film stock') || text.includes('1980s color film')) {
          title = '电影级色彩分级与胶片质感：1980s 复古胶片色调';
          prompt = 'Render the image as if on 1980s color film, slightly grainy, with cinematic color grading and muted teal tones.';
          effect = '模拟 1980 年代彩色胶片的温润细颗粒与特有的青冷色调（Teal & Orange）电影感色彩分级';
          category = 'style';
        } else if (text.includes('materiality and texture') || text.includes('elven plate armor')) {
          title = '物理材质与细腻纹理定义：精灵银叶板甲与粗花呢';
          prompt = 'Ornate elven plate armor, etched with silver leaf patterns, high fidelity physical materiality and texture, alongside navy blue tweed.';
          effect = '微观级材质定义，清晰呈现银叶雕花金属板甲的反光质感与高级粗花呢织物的细腻纹理';
          category = 'design';
        }

        if (title && prompt) {
          const cleanedPrompt = cleanPromptText(prompt);
          cases.push({
            id: `google_blog_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            title,
            category,
            categoryName: CASE_CATEGORIES[category] || '设计相关',
            prompt: cleanedPrompt,
            prompts: [{ text: cleanedPrompt }],
            effects: [effect],
            images: uniqueImgs,
            sourceUrl: url,
            source: 'web',
            sourceType: 'article',
            confidence: 0.95,
            extractor: this.name,
            extractedAt: new Date().toISOString()
          });
        }
      }
    }

    return cases;
  }

  /**
   * 通用 Google 博客文章提取兜底
   */
  extractGenericGoogleBlogCases(doc, url, options = {}) {
    doc.querySelectorAll('script, style, noscript').forEach(el => el.remove());

    const cases = [];
    const article = doc.querySelector('article') || doc.body;
    const headings = Array.from(article.querySelectorAll('h2, h3'));

    for (const heading of headings) {
      const headingText = heading.textContent.trim();
      let next = heading.nextElementSibling;
      let promptText = '';
      const sectionImages = [];

      let step = 0;
      while (next && !['H1', 'H2', 'H3'].includes(next.tagName) && step < 8) {
        const text = next.textContent.trim();
        const promptMatch = text.match(/(?:Prompt|prompt|提示词|咒语)[：:]\s*(["“']?)([^\n"”']{15,})\1/i);
        if (promptMatch && !promptText) {
          promptText = cleanPromptText(promptMatch[2]);
        }

        const imgs = Array.from(next.querySelectorAll('img'))
          .map(i => i.src || i.getAttribute('src'))
          .filter(src => src && src.startsWith('http'));
        sectionImages.push(...imgs);

        next = next.nextElementSibling;
        step++;
      }

      if (promptText && sectionImages.length > 0) {
        const uniqueImages = [...new Set(sectionImages)];
        const category = categorizeCase(headingText, '', [promptText]);
        cases.push({
          id: `google_blog_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          title: headingText,
          category,
          categoryName: CASE_CATEGORIES[category] || '设计相关',
          prompt: promptText,
          prompts: [{ text: promptText }],
          effects: ['使用 Google Nano Banana 模型生图'],
          images: uniqueImages,
          sourceUrl: url,
          source: 'web',
          sourceType: 'article',
          confidence: 0.9,
          extractor: this.name,
          extractedAt: new Date().toISOString()
        });
      }
    }

    return cases;
  }
}
