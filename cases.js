/* global window, document, fetch */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const searchInput = $('#search');
const modelSelect = $('#model');
const categorySelect = $('#category');
const pathSelect = $('#path');
const sortSelect = $('#sort');
const resetFiltersBtn = $('#reset-filters');
const stats = $('#stats');
const casesGrid = $('#cases-grid');

let casesData = { cases: [] };

const MODEL_META = {
  'nano-banana-3':   { label: 'Nano Banana 3',   order: 1, cls: 'model-nb3' },
  'gpt-image-2.5':   { label: 'GPT Image 2.5',   order: 2, cls: 'model-gpt25' },
  'gpt-image-2':     { label: 'GPT Image 2',     order: 3, cls: 'model-gpt2' },
  'flux-3.1':        { label: 'FLUX 3.1',        order: 4, cls: 'model-flux31' },
  'nano-banana-pro': { label: 'Nano Banana Pro', order: 5, cls: 'model-nbpro' },
  'nano-banana':     { label: 'Nano Banana',     order: 6, cls: 'model-nb' }
};

function detectCaseModel(caseItem) {
  const rawModel = String(caseItem.model || '').trim().toLowerCase();
  if (rawModel) {
    if (MODEL_META[rawModel]) return rawModel;
    if (/gpt[\s\-_]*image[\s\-_]*2\.5/i.test(rawModel)) return 'gpt-image-2.5';
    if (/gpt[\s\-_]*image[\s\-_]*2\b/i.test(rawModel)) return 'gpt-image-2';
    if (/flux[\s\-_]*3\.1/i.test(rawModel)) return 'flux-3.1';
    if (/nano[\s\-_]*banana[\s\-_]*3|gempix\s*3/i.test(rawModel)) return 'nano-banana-3';
    if (/nano[\s\-_]*banana[\s\-_]*pro|gemini-3-pro-image/i.test(rawModel)) return 'nano-banana-pro';
  }
  const tagsStr = Array.isArray(caseItem.tags) ? caseItem.tags.join(' ') : '';
  const sig = `${tagsStr} ${caseItem.title || ''} ${caseItem.sourceUrl || ''}`;
  if (/gpt[\s\-_]*image[\s\-_]*2\.5/i.test(tagsStr)) return 'gpt-image-2.5';
  if (/gpt[\s\-_]*image[\s\-_]*2\b/i.test(tagsStr)) return 'gpt-image-2';
  if (/flux[\s\-_]*3\.1/i.test(tagsStr)) return 'flux-3.1';
  if (/nano[\s\-_]*banana[\s\-_]*3(?![dD]\b)|gempix\s*3|devs-guide-to-nano-banana-3|\bnb3-\d+/i.test(sig)) return 'nano-banana-3';
  if (/nano[\s\-_]*banana[\s\-_]*pro/i.test(sig)) return 'nano-banana-pro';
  return 'nano-banana';
}

function getModelLabel(modelKey) {
  return (MODEL_META[modelKey] && MODEL_META[modelKey].label) || '';
}

function cleanEffectText(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.replace(/\s+/g, ' ').trim();
  if (s.length < 4 || s.length > 260) return '';
  if (/<\/?[a-z][^>]*>|-->|<!--|\\u00[0-9a-f]{2}|\\",\\"|\bclass=|\bhref=|\bsrc=|\bwidth=|\btype=|aria-|data-[a-z]+=/i.test(s)) return '';
  if (/\]\(https?:|https?:\/\/|&amp;|&quot;|&lt;|&gt;/i.test(s)) return '';
  if (/^Author:\s*\[/i.test(s) || /\|\s*\*\*Author\*\*/i.test(s)) return '';
  if (/^[\)\]\}\"'\*,;:·•\-—（(|\\]/.test(s) || /^\*\*|\*\*$/.test(s)) return '';
  if (/^[a-z]/.test(s)) return '';
  return s;
}

function getCleanEffects(caseItem) {
  if (!Array.isArray(caseItem.effects)) return [];
  return caseItem.effects.map(cleanEffectText).filter(Boolean).slice(0, 3);
}

// 解析Markdown链接格式的标题
function parseMarkdownTitle(title) {
  const safe = String(title || '').trim();
  // 匹配 [标题](链接) 格式
  const markdownLinkRegex = /^\[([^\]]+)\]\(([^)]+)\)$/;
  const match = safe.match(markdownLinkRegex);
  
  if (match) {
    return {
      text: match[1].trim(), // 提取标题文本
      url: match[2].trim()   // 提取链接URL
    };
  }
  
  // 如果不是Markdown格式，返回原标题
  return {
    text: safe,
    url: null
  };
}

function getDisplayTitle(caseItem) {
  return parseMarkdownTitle(caseItem?.title || '').text || '未命名案例';
}

// 从URL中提取作者名称
function extractAuthorFromUrl(url) {
  try {
    // 匹配 x.com/username 或 twitter.com/username 格式
    const twitterMatch = url.match(/(?:x\.com|twitter\.com)\/([^\/\?]+)/);
    if (twitterMatch) {
      return twitterMatch[1];
    }
    
    // 匹配 github.com/username 格式
    const githubMatch = url.match(/github\.com\/([^\/\?]+)/);
    if (githubMatch) {
      return githubMatch[1];
    }
    
    // 其他情况，尝试从域名后第一个路径段提取
    const urlObj = new URL(url);
    const pathSegments = urlObj.pathname.split('/').filter(segment => segment);
    if (pathSegments.length > 0) {
      return pathSegments[0];
    }
  } catch (e) {
    // URL解析失败，返回null
  }
  
  return null;
}

// 从URL中提取简化的显示文本
function getSimplifiedSourceText(url) {
  if (!url || typeof url !== 'string') {
    return '未知来源';
  }
  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname.toLowerCase();
    const segments = urlObj.pathname.split('/').filter(Boolean);

    // GitHub: 只显示仓库名
    if (host === 'github.com' || host === 'raw.githubusercontent.com') {
      if (segments.length >= 2) {
        return segments[1]; // 只返回仓库名
      }
      return segments[0] || 'GitHub';
    }

    // Google / OpenAI 官方博客与开发者文档
    if (host === 'openai.com' || host.endsWith('.openai.com')) return 'OpenAI';
    if (host === 'cloud.google.com') return 'Google Cloud Blog';
    if (host === 'blog.google') return 'Google Blog';
    if (host === 'deepmind.google') return 'Google DeepMind';
    if (host === 'varg.ai' || host.endsWith('.varg.ai')) return 'vargHQ';

    // 第三方垂直 Prompt 画廊站点
    if (host.includes('prompthero.com')) return 'PromptHero';
    if (host.includes('bananaprompts.org')) return 'BananaPrompts';

    // X/Twitter: 显示为 "@用户名"
    if (host === 'x.com' || host === 'twitter.com') {
      return segments[0] ? `@${segments[0]}` : 'X/Twitter';
    }

    // Medium相关域名: 显示为 "Medium + 文章关键词"
    if (host.includes('medium.com') || host.includes('gitconnected.com')) {
      if (segments.length > 0) {
        // 提取路径中的关键词，通常是文章标题的一部分
        const articlePath = segments[segments.length - 1];
        // 提取前几个有意义的词汇
        const MAX_KEYWORDS_COUNT = 3; // 最大关键词数量
        const keywords = articlePath.split('-').slice(0, MAX_KEYWORDS_COUNT).join('-');
        return keywords.length > 20 ? keywords.substring(0, 20) + '...' : keywords;
      }
      return 'Medium';
    }

    // 其他域名: 显示域名，但限制长度
    const simplifiedHost = host.replace('www.', '');
    return simplifiedHost.length > 20 ? simplifiedHost.substring(0, 20) + '...' : simplifiedHost;
  } catch (e) {
    const safe = String(url);
    return safe.length > 30 ? safe.substring(0, 30) + '...' : safe;
  }
}

// 从URL中提取路径作为分类依据
function extractUrlPath(url) {
  if (!url || typeof url !== 'string') {
    return '未知来源';
  }
  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname.toLowerCase();
    const segments = urlObj.pathname.split('/').filter(Boolean);

    // GitHub: 统一归一化为仓库名
    if (host === 'github.com' || host === 'raw.githubusercontent.com') {
      if (segments.length >= 2) {
        return segments[1]; // owner/repo -> repo
      }
      return segments[0] || host;
    }

    // Google / OpenAI 官方博客与第三方垂直画廊统一归一化来源名
    if (host === 'openai.com' || host.endsWith('.openai.com')) return 'OpenAI';
    if (host === 'cloud.google.com') return 'Google Cloud Blog';
    if (host === 'blog.google') return 'Google Blog';
    if (host === 'deepmind.google') return 'Google DeepMind';
    if (host === 'varg.ai' || host.endsWith('.varg.ai')) return 'vargHQ';
    if (host.includes('prompthero.com')) return 'PromptHero';
    if (host.includes('bananaprompts.org')) return 'BananaPrompts';

    // X/Twitter: 使用用户名
    if (host === 'x.com' || host === 'twitter.com') {
      return segments[0] || host;
    }

    // Medium相关域名: 使用简化的关键词
    if (host.includes('medium.com') || host.includes('gitconnected.com')) {
      if (segments.length > 0) {
        // 提取路径中的关键词，通常是文章标题的一部分
        const articlePath = segments[segments.length - 1];
        // 提取前几个有意义的词汇
        const keywords = articlePath.split('-').slice(0, 3).join('-');
        return keywords.length > 20 ? keywords.substring(0, 20) + '...' : keywords;
      }
      return 'Medium';
    }

    // 其他域名: 显示域名，但限制长度
    const simplifiedHost = host.replace('www.', '');
    return simplifiedHost.length > 20 ? simplifiedHost.substring(0, 20) + '...' : simplifiedHost;
  } catch (e) {
    const safe = String(url);
    return safe.length > 30 ? safe.substring(0, 30) + '...' : safe;
  }
}

// HTML 实体转义函数
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 清理 prompt 开头的空格、Prompt:、代码块标记等无关前缀
function cleanPrompt(text) {
  if (!text || typeof text !== 'string') return '';
  let cleaned = text.trim();
  
  let prev;
  do {
    prev = cleaned;
    cleaned = cleaned
      // 1. 移除开头的代码块标记，如 ```markdown\n, ```text\n, 或 ```
      .replace(/^```(?:[a-zA-Z0-9_-]+\r?\n|\s*)/, '')
      // 2. 移除开头的单反引号或多个反引号
      .replace(/^`+\s*/, '')
      // 3. 移除各种 Prompt / 提示词 前缀，支持中文或英文冒号、序号、修饰词等
      // 如: 'Prompt:', 'Prompt：', 'prompt:', 'Prompt 1:', 'Prompt1：', 'Img Prompt:', '1) 变手办 Prompt：'
      .replace(/^(?:\d+[\.\)）]\s*)?(?:[^\n：:]{0,20}?\s*)?(?:prompt\s*\d*|提示词?|咒语|输入)\s*[：:]\s*/i, '')
      // 4. 再次移除可能紧随在 Prompt: 后的代码块标记
      .replace(/^```(?:[a-zA-Z0-9_-]+\r?\n|\s*)/, '')
      .trim();
  } while (cleaned !== prev);

  // 5. 移除末尾多余的代码块标记
  cleaned = cleaned.replace(/\s*```+$/, '').trim();

  return cleaned;
}

// 自动探测或提取案例长宽比
function detectAspectRatio(caseItem) {
  if (caseItem.aspectRatio) return caseItem.aspectRatio;
  const text = `${caseItem.title || ''} ${(caseItem.prompts || []).map(p => typeof p === 'string' ? p : p.text || '').join(' ')}`.toLowerCase();
  if (text.includes('16:9') || text.includes('landscape') || text.includes('横版') || text.includes('壁纸') || text.includes('cinematic')) return '16:9';
  if (text.includes('9:16') || text.includes('portrait') || text.includes('竖版') || text.includes('海报') || text.includes('手机')) return '9:16';
  if (text.includes('4:3')) return '4:3';
  if (text.includes('3:4')) return '3:4';
  if (text.includes('21:9')) return '21:9';
  return '1:1';
}

function handleCardClick(event, idx) {
  if (event && event.target && event.target.closest('a, button')) return;
  if (typeof window !== 'undefined' && window.getSelection && window.getSelection().toString().trim()) return;
  openWorkbench(idx);
}

function renderCase(caseItem, idx) {
  const promptsHtml = caseItem.prompts.map((prompt) => {
    // 处理prompt可能是字符串或对象的情况
    const rawText = typeof prompt === 'string' ? prompt : prompt.text || '';
    const promptText = cleanPrompt(rawText);
    if (!promptText) return '';
    const isLongPrompt = promptText.length > 200;
    const displayPrompt = isLongPrompt ? promptText.substring(0, 200) + '...' : promptText;
    const fullPrompt = promptText;
    
    // 注意：.prompt-text 设置了 white-space: pre-wrap; 标签与内容之间严禁出现换行和缩进空格
    return `
      <div class="prompt-container">
        <div class="prompt-text ${isLongPrompt ? 'prompt-truncated' : ''}" data-full="${escapeHtml(fullPrompt)}">${escapeHtml(displayPrompt)}</div>
        ${isLongPrompt ? `
          <button class="expand-btn" onclick="event.stopPropagation(); togglePrompt(this)">
            <span class="expand-text">展开完整prompt</span>
            <span class="collapse-text" style="display: none;">收起</span>
          </button>
        ` : ''}
      </div>
    `;
  }).filter(Boolean).join('');
  
  const totalSteps = caseItem.prompts ? caseItem.prompts.length : 1;
  const primaryPromptRaw = (caseItem.prompts && caseItem.prompts.length > 0)
    ? (typeof caseItem.prompts[0] === 'string' ? caseItem.prompts[0] : caseItem.prompts[0].text || '')
    : '';
  const primaryPrompt = cleanPrompt(primaryPromptRaw);

  // 解析标题，移除中括号并提取链接
  const titleInfo = parseMarkdownTitle(caseItem.title);
  const displayTitle = titleInfo.text;

  // 效果部分主要显示图片，文字描述作为补充
  const imagesHtml = (() => {
    const copyBtnHtml = `
      <button class="quick-copy-btn" title="一键复制主 Prompt" aria-label="一键复制主 Prompt" data-prompt="${escapeHtml(primaryPrompt)}" data-steps="${totalSteps}" onclick="event.stopPropagation(); copyMainPrompt(this);">
        <svg class="copy-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
        <span class="copy-label">复制 Prompt</span>
      </button>
    `;
    if (!caseItem.images || caseItem.images.length === 0) return '';
    // 主图是第一张
    const primary = caseItem.images[0];
    const countBadge = caseItem.images.length > 1
      ? `<span class="img-count-badge">${caseItem.images.length} 张</span>` : '';
    const aspect = detectAspectRatio(caseItem);
    const aspectBadge = aspect ? `<span class="aspect-badge">${escapeHtml(aspect)}</span>` : '';
    const curatedBadge = caseItem.curated ? `<span class="curated-badge">精选</span>` : '';
    return `
      <div class="case-image-wrap" onclick="event.stopPropagation(); openWorkbench(${typeof idx === 'number' ? idx : `'${primary.replace(/'/g, "&apos;")}'`})">
        <img src="${escapeHtml(primary)}" alt="${escapeHtml(displayTitle || '效果图')}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('loaded'); this.parentElement && this.parentElement.classList.add('img-loaded');" onerror="this.parentElement.style.display='none'">
        ${aspectBadge}
        ${curatedBadge}
        ${copyBtnHtml}
        ${countBadge}
      </div>
    `;
  })();

  const cleanEffects = getCleanEffects(caseItem);
  const effectsHtml = (() => {
    if (cleanEffects.length === 0) return '';
    if (caseItem.images && caseItem.images.length > 0) {
      const shortEffect = cleanEffects[0].length > 68
        ? cleanEffects[0].substring(0, 68) + '…'
        : cleanEffects[0];
      return `<div class="effect-text effect-summary">${escapeHtml(shortEffect)}</div>`;
    }
    return cleanEffects.map(effect =>
      `<div class="effect-text">${escapeHtml(effect)}</div>`
    ).join('');
  })();

  const modelKey = caseItem.detectedModel || detectCaseModel(caseItem);
  const modelMeta = MODEL_META[modelKey];
  const modelBadgeHtml = (modelMeta && modelKey !== 'nano-banana')
    ? `<span class="case-model-badge ${modelMeta.cls}">${escapeHtml(modelMeta.label)}</span>`
    : '';
  
  // 构建标题HTML，如果有外链则允许新窗口打开，否则文本直接随卡片点击进入工作台
  const titleHtml = titleInfo.url 
    ? `<a href="${escapeHtml(titleInfo.url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();">${escapeHtml(displayTitle)}</a>`
    : escapeHtml(displayTitle);
  
  // 来源与作者信息
  let sourceLinkHtml = '';
  const simplifiedSourceText = getSimplifiedSourceText(caseItem.sourceUrl);
  const explicitAuthor = caseItem.author ? String(caseItem.author).trim() : '';
  const urlAuthor = titleInfo.url ? extractAuthorFromUrl(titleInfo.url) : '';
  const displayAuthor = explicitAuthor || (urlAuthor ? `@${urlAuthor}` : '');
  const showAuthorSep = displayAuthor && displayAuthor.toLowerCase() !== simplifiedSourceText.toLowerCase();

  if (showAuthorSep) {
    const authorHref = titleInfo.url || caseItem.sourceUrl || '#';
    sourceLinkHtml = `
      <div class="source-link">
        <a href="${escapeHtml(authorHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();">
          ${escapeHtml(displayAuthor)}
        </a>
        <span class="separator">•</span>
        <a href="${escapeHtml(caseItem.sourceUrl || authorHref)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(caseItem.sourceUrl || '')}" onclick="event.stopPropagation();">
          ${escapeHtml(simplifiedSourceText)}
        </a>
      </div>
    `;
  } else if (caseItem.sourceUrl) {
    sourceLinkHtml = `
      <div class="source-link">
        <a href="${escapeHtml(caseItem.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(caseItem.sourceUrl)}" onclick="event.stopPropagation();">
          ${escapeHtml(simplifiedSourceText)}
        </a>
      </div>
    `;
  }
  
  return `
    <div class="case-card ${caseItem.curated ? 'is-curated' : ''}" data-steps="${totalSteps}" data-case-index="${typeof idx === 'number' ? idx : ''}" onclick="handleCardClick(event, ${typeof idx === 'number' ? idx : 'null'})">
      ${imagesHtml}
      <div class="case-body">
        <div class="case-header">
          <div class="case-title">${titleHtml}</div>
          <div class="case-badges">
            ${modelBadgeHtml}
            <div class="case-category">${escapeHtml(caseItem.categoryName || '其他')}</div>
          </div>
        </div>

        ${promptsHtml ? `
          <div class="prompt-section">
            <div class="prompt-label">Prompt</div>
            ${promptsHtml}
          </div>
        ` : ''}

        ${effectsHtml ? `
          <div class="effect-section">
            <div class="effect-label">效果</div>
            ${effectsHtml}
          </div>
        ` : ''}

        ${sourceLinkHtml}
      </div>
    </div>
  `;
}

// ── Masonry Column Balancer & Batch State ────────────────────
const BATCH_SIZE = 24;
let activeCases = [];
let renderedCount = 0;
let columnElements = [];
let columnHeights = [];
let currentColumnCount = 0;
let batchObserver = null;

// 响应式计算当前适宜的列数 (1~4列)
function getColumnCount() {
  if (typeof window === 'undefined') return 3;
  const w = window.innerWidth || 1200;
  if (w < 640) return 1;
  if (w < 1024) return 2;
  if (w < 1440) return 3;
  return 4;
}

// 初始化/重置列容器
function setupColumns(count) {
  casesGrid.innerHTML = '';
  columnElements = [];
  columnHeights = [];
  currentColumnCount = count;

  for (let i = 0; i < count; i++) {
    const col = document.createElement('div');
    col.className = 'masonry-column';
    casesGrid.appendChild(col);
    columnElements.push(col);
    columnHeights.push(0);
  }
}

// 更新滚动哨兵状态
function updateSentinel(hasMore) {
  const sentinel = document.getElementById('batch-sentinel');
  if (!sentinel) return;
  if (hasMore) {
    sentinel.classList.remove('hidden');
    sentinel.innerHTML = '<span class="sentinel-text">向下滚动加载更多…</span>';
  } else {
    sentinel.classList.add('hidden');
    sentinel.innerHTML = '';
  }
}

// 增量分批渲染 (Shortest-column-first 均衡算法)
function renderNextBatch(batchSize = BATCH_SIZE) {
  if (!activeCases || activeCases.length === 0) {
    updateSentinel(false);
    return;
  }
  if (renderedCount >= activeCases.length) {
    updateSentinel(false);
    return;
  }

  const startIdx = renderedCount;
  const nextItems = activeCases.slice(renderedCount, renderedCount + batchSize);
  nextItems.forEach((item, offset) => {
    const itemIdx = startIdx + offset;
    // 找出当前高度最短的列
    let shortestIdx = 0;
    for (let i = 1; i < currentColumnCount; i++) {
      if (columnHeights[i] < columnHeights[shortestIdx]) {
        shortestIdx = i;
      }
    }

    const wrapper = document.createElement('div');
    wrapper.innerHTML = renderCase(item, itemIdx);
    const card = wrapper.firstElementChild;
    if (card && columnElements[shortestIdx]) {
      columnElements[shortestIdx].appendChild(card);
      // 预估卡片高度（基准高 + 图片占位 + prompt高度估算）
      const approxHeight = 350 + (item.prompts ? item.prompts.length * 35 : 0);
      columnHeights[shortestIdx] += approxHeight;
    }
  });

  renderedCount += nextItems.length;
  updateSentinel(renderedCount < activeCases.length);
}

// 监听滚动哨兵触碰事件
function initBatchObserver() {
  const sentinel = document.getElementById('batch-sentinel');
  if (!sentinel || typeof IntersectionObserver === 'undefined') return;
  if (batchObserver) {
    batchObserver.disconnect();
  }
  batchObserver = new IntersectionObserver((entries) => {
    if (entries[0] && entries[0].isIntersecting) {
      renderNextBatch();
    }
  }, { rootMargin: '300px' });
  batchObserver.observe(sentinel);
}

function renderCases(cases) {
  if (cases.length === 0) {
    casesGrid.innerHTML = '<div class="empty">没有找到匹配的案例</div>';
    stats.textContent = `共 0 个案例`;
    updateSentinel(false);
    return;
  }

  // 去重：按 (标题 + 来源路径 + 首个prompt片段) 生成稳定键
  const seen = new Set();
  const deduped = [];

  for (const c of cases) {
    const path = extractUrlPath(c.sourceUrl || '');
    const title = (c.title || '').trim();
    const promptKey = (Array.isArray(c.prompts) && c.prompts.length > 0) 
      ? (typeof c.prompts[0] === 'string' ? c.prompts[0] : (c.prompts[0].text || ''))
      : '';
    const promptSnippet = promptKey.replace(/\s+/g, ' ').slice(0, 60);
    const key = `${title}|${path}|${promptSnippet}`;

    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(c);
    }
  }

  activeCases = deduped;
  renderedCount = 0;
  stats.textContent = `共 ${deduped.length} 个案例`;

  const colCount = getColumnCount();
  setupColumns(colCount);
  renderNextBatch(BATCH_SIZE);
  initBatchObserver();
}

// 窗口尺寸变化时防抖重新分列
if (typeof window !== 'undefined') {
  window.addEventListener('resize', debounce(() => {
    const newColCount = getColumnCount();
    if (newColCount !== currentColumnCount && activeCases.length > 0) {
      const countToRestore = renderedCount;
      setupColumns(newColCount);
      renderedCount = 0;
      renderNextBatch(countToRestore);
    }
  }, 250));

  window.loadCases = loadCases;
  window.renderNextBatch = renderNextBatch;
  window.deriveFeatureTags = deriveFeatureTags;
}

// ── Hybrid Feature Tag Extraction Engine ────────────────────
const FEATURE_TAG_RULES = [
  {
    tag: 'Nano Banana 3',
    test: (text, item) => /nano[\s\-_]*banana[\s\-_]*3(?![dD]\b)|gempix\s*3|devs-guide-to-nano-banana-3|\bnb3-\d+/i.test(`${text} ${item.sourceUrl || ''} ${item.model || ''}`)
  },
  {
    tag: 'GPT Image 2.5',
    test: (_text, item) => /gpt[\s\-_]*image[\s\-_]*2\.5/i.test(`${item.model || ''} ${(item.tags || []).join(' ')}`)
  },
  {
    tag: 'GPT Image 2',
    test: (_text, item) => /gpt[\s\-_]*image[\s\-_]*2(?!\.5)\b/i.test(`${item.model || ''} ${(item.tags || []).join(' ')}`)
  },
  {
    tag: 'FLUX 3.1',
    test: (_text, item) => /flux[\s\-_]*3\.1/i.test(`${item.model || ''} ${(item.tags || []).join(' ')}`)
  },
  {
    tag: '信息图',
    test: (text) => /infographic|diagram|blueprint|cutaway|map|atlas|timeline|信息图|图谱|剖面|爆炸视图|时间轴|流程图/i.test(text)
  },
  {
    tag: '透明背景',
    test: (text) => /transparent background|transparent png|alpha[\s\-]*channel|\brgba\b|die-cut|sticker|透明背景|透明通道|抠图|贴纸/i.test(text)
  },
  {
    tag: '图层拆解',
    test: (text) => /layer decomposition|decompose.*layer|multi-layer|raster layer|parallax.*layer|split.*layer|图层拆解|分层|多层/i.test(text)
  },
  {
    tag: 'SVG分层',
    test: (text) => /\bsvg\b|editable text|vector layer|可编辑文字|矢量分层/i.test(text)
  },
  {
    tag: '精准蒙版',
    test: (text) => /binary mask|hard mask|precision mask|click-select|hard-lock|pixel lock|精准蒙版|二值蒙版|硬蒙版/i.test(text)
  },
  {
    tag: '品牌规范',
    test: (text) => /hex\s*#|#[0-9a-f]{6}\b|colorway|style guide|brand(?:ing)?|品牌|色值/i.test(text)
  },
  {
    tag: '8K超分',
    test: (text) => /\b8k\b|upscal|upsampl|超分|高清放大/i.test(text)
  },
  {
    tag: '多图参考',
    test: (text, item) => (item.images && item.images.length > 1) || /多图|图一|图二|参考图|结构图|reference|using the attached|blend|fusion|合成/i.test(text)
  },
  {
    tag: '实时联网',
    test: (text) => /search for|current weather|real-time|实时|联网|天气|新闻/i.test(text)
  },
  {
    tag: '局部修图',
    test: (text) => /remove the|消除|局部|替换|修图|erase|mask|inpaint|inpainting/i.test(text)
  },
  {
    tag: '风格迁移',
    test: (text) => /recreate this photo into|style|style transfer|油画|水彩|像素|风格|film|胶片|vintage|1980s|梵高/i.test(text)
  },
  {
    tag: '海报排版',
    test: (text) => /poster|typographic|typography|海报|排版|字体|文字|text|lettering/i.test(text)
  },
  {
    tag: '人物角色',
    test: (text) => /portrait|character|model|person|man|woman|人物|角色|模特|人像|希斯莱杰|女孩|小丑/i.test(text)
  },
  {
    tag: '材质光影',
    test: (text) => /chiaroscuro|lighting|texture|material|armor|材质|光影|纹理|质感|布光|studio/i.test(text)
  },
  {
    tag: '产品设计',
    test: (text) => /product|commercial|bottle|packaging|design|产品|包装|工业设计|香水|易拉罐|手办/i.test(text)
  },
  {
    tag: '镜头视角',
    test: (text) => /gopro|action shot|angle|lens|wide angle|close-up|俯视|仰视|特写|镜头|视角/i.test(text)
  },
  {
    tag: '手绘转实景',
    test: (text) => /sketch|illustration|手绘|草图|转实景|线稿|手绘草图/i.test(text)
  }
];

function deriveFeatureTags(caseItem) {
  const tags = [];
  const seen = new Set();
  const pushTag = (t) => {
    const clean = String(t || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      tags.push(clean);
    }
  };

  // 先采纳数据中显式提供的标签（如 Nano Banana 3 / Nano Banana Pro / 专项能力标签）
  if (caseItem.tags && Array.isArray(caseItem.tags)) {
    for (const t of caseItem.tags) pushTag(t);
  }

  // 再叠加客户端混合规则推导（ADR-0002），保证带显式模型标签的案例同样获得丰富能力标签
  const text = `${caseItem.title || ''} ${(caseItem.prompts || []).map(p => typeof p === 'string' ? p : p.text || '').join(' ')} ${(caseItem.effects || []).join(' ')}`;
  for (const rule of FEATURE_TAG_RULES) {
    if (rule.test(text, caseItem)) {
      pushTag(rule.tag);
    }
  }

  return tags.length > 0 ? tags : ['通用生图'];
}

let activeCategory = '';
let activeFeatureTag = '';

function getFeaturedRank(caseItem) {
  if (caseItem.curated) return 0;
  const url = String(caseItem.sourceUrl || '').toLowerCase();
  if (url.includes('cloud.google.com') || url.includes('blog.google') || url.includes('openai.com') || url.includes('deepmind.google')) {
    return 1;
  }
  const hasImg = Array.isArray(caseItem.images) && caseItem.images.length > 0;
  const hasEffects = getCleanEffects(caseItem).length > 0;
  if (hasImg && caseItem.detectedModel && caseItem.detectedModel !== 'nano-banana' && hasEffects) {
    return 2;
  }
  if (hasImg && (caseItem.confidence || 0) >= 0.9) return 3;
  return 4;
}

function updateResetButtonState() {
  if (!resetFiltersBtn) return;
  const hasFilter = Boolean(
    (searchInput && searchInput.value.trim()) ||
    activeCategory ||
    activeFeatureTag ||
    (modelSelect && modelSelect.value) ||
    (pathSelect && pathSelect.value)
  );
  resetFiltersBtn.hidden = !hasFilter;
}

function resetFilters() {
  if (searchInput) searchInput.value = '';
  if (modelSelect) modelSelect.value = '';
  if (categorySelect) categorySelect.value = '';
  if (pathSelect) pathSelect.value = '';
  activeCategory = '';
  activeFeatureTag = '';
  populateFilters();
  filterAndSort();
}

function filterAndSort() {
  const searchTerm = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
  const selectedModel = modelSelect ? modelSelect.value : '';
  const selectedCategory = activeCategory || (categorySelect ? categorySelect.value : '');
  const selectedPath = pathSelect ? pathSelect.value : '';
  const sortBy = sortSelect ? sortSelect.value : 'featured';
  
  let filteredCases = casesData.cases.slice();
  
  // 搜索过滤 (支持标题、模型、作者、Prompt、效果与衍生标签)
  if (searchTerm) {
    filteredCases = filteredCases.filter(caseItem => {
      const promptsText = (caseItem.prompts || []).map(p => typeof p === 'string' ? p : p.text || '').join(' ');
      const tagsText = (caseItem.derivedTags || []).join(' ');
      const modelLabel = getModelLabel(caseItem.detectedModel || detectCaseModel(caseItem));
      const searchText = `${getDisplayTitle(caseItem)} ${caseItem.title || ''} ${modelLabel} ${caseItem.author || ''} ${promptsText} ${(caseItem.effects || []).join(' ')} ${tagsText}`.toLowerCase();
      return searchText.includes(searchTerm);
    });
  }

  // 模型过滤
  if (selectedModel) {
    filteredCases = filteredCases.filter(caseItem => (caseItem.detectedModel || detectCaseModel(caseItem)) === selectedModel);
  }
  
  // 一级分类过滤
  if (selectedCategory) {
    filteredCases = filteredCases.filter(caseItem => caseItem.category === selectedCategory);
  }

  // 二级特性标签过滤 (单选互斥)
  if (activeFeatureTag) {
    filteredCases = filteredCases.filter(caseItem =>
      caseItem.derivedTags && caseItem.derivedTags.includes(activeFeatureTag)
    );
  }
  
  // 路径过滤
  if (selectedPath) {
    filteredCases = filteredCases.filter(caseItem => caseItem.urlPath === selectedPath);
  }
  
  // 排序
  if (sortBy === 'featured') {
    filteredCases.sort((a, b) => {
      const rankDiff = getFeaturedRank(a) - getFeaturedRank(b);
      if (rankDiff !== 0) return rankDiff;
      return (a._initialIndex ?? 0) - (b._initialIndex ?? 0);
    });
  } else if (sortBy === 'title') {
    filteredCases.sort((a, b) => getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'zh-CN'));
  } else if (sortBy === 'category') {
    filteredCases.sort((a, b) => {
      if (a.category !== b.category) {
        return String(a.category || '').localeCompare(String(b.category || ''));
      }
      return getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'zh-CN');
    });
  } else if (sortBy === 'path') {
    filteredCases.sort((a, b) => {
      const pathA = a.urlPath || '';
      const pathB = b.urlPath || '';
      if (pathA !== pathB) {
        return pathA.localeCompare(pathB);
      }
      return getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'zh-CN');
    });
  }

  updateResetButtonState();
  renderCases(filteredCases);
}

function renderTaxonomyBar(categoryCounts, categoryNames, featureCounts) {
  const categoryChips = document.getElementById('category-chips');
  const featureChips = document.getElementById('feature-chips');
  if (!categoryChips || !featureChips) return;

  // 渲染一级分类胶囊
  const totalCount = casesData.cases.length;
  let catHtml = `
    <button class="category-chip ${activeCategory === '' ? 'active' : ''}" data-category="">
      全部案例 <span class="chip-count">${totalCount}</span>
    </button>
  `;
  Object.keys(categoryCounts).forEach(cat => {
    const isActive = activeCategory === cat;
    catHtml += `
      <button class="category-chip ${isActive ? 'active' : ''}" data-category="${escapeHtml(cat)}">
        ${escapeHtml(categoryNames[cat])} <span class="chip-count">${categoryCounts[cat]}</span>
      </button>
    `;
  });
  categoryChips.innerHTML = catHtml;

  // 渲染二级特性标签胶囊 (按频次高低排序)
  const sortedTags = Object.keys(featureCounts).sort((a, b) => featureCounts[b] - featureCounts[a]);
  let featHtml = `
    <button class="feature-chip ${activeFeatureTag === '' ? 'active' : ''}" data-tag="">
      全部特性
    </button>
  `;
  sortedTags.forEach(tag => {
    const isActive = activeFeatureTag === tag;
    featHtml += `
      <button class="feature-chip ${isActive ? 'active' : ''}" data-tag="${escapeHtml(tag)}">
        #${escapeHtml(tag)} <span class="chip-count">${featureCounts[tag]}</span>
      </button>
    `;
  });
  featureChips.innerHTML = featHtml;

  // 绑定一级分类胶囊事件
  categoryChips.querySelectorAll('.category-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-category');
      activeCategory = cat;
      if (categorySelect) categorySelect.value = cat;
      populateFilters();
      filterAndSort();
    });
  });

  // 绑定二级特性标签胶囊事件 (单选互斥与反选还原)
  featureChips.querySelectorAll('.feature-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const tag = btn.getAttribute('data-tag');
      if (activeFeatureTag === tag && tag !== '') {
        activeFeatureTag = '';
      } else {
        activeFeatureTag = tag;
      }
      populateFilters();
      filterAndSort();
    });
  });
}

function populateFilters() {
  const categoryCounts = {};
  const categoryNames = {};
  const pathCounts = {};
  const featureCounts = {};
  const modelCounts = {};

  for (const c of casesData.cases) {
    if (c.category) {
      categoryCounts[c.category] = (categoryCounts[c.category] || 0) + 1;
      if (!categoryNames[c.category]) categoryNames[c.category] = c.categoryName || c.category;
    }
    const p = c.urlPath || '';
    if (p) {
      pathCounts[p] = (pathCounts[p] || 0) + 1;
    }
    const m = c.detectedModel || detectCaseModel(c);
    if (m) {
      modelCounts[m] = (modelCounts[m] || 0) + 1;
    }
    if (c.derivedTags && Array.isArray(c.derivedTags)) {
      for (const t of c.derivedTags) {
        featureCounts[t] = (featureCounts[t] || 0) + 1;
      }
    }
  }

  // 填充模型下拉筛选（保留当前选中值）
  if (modelSelect) {
    const prevModel = modelSelect.value;
    modelSelect.innerHTML = '<option value="">全部模型</option>';
    Object.keys(modelCounts)
      .sort((a, b) => ((MODEL_META[a]?.order ?? 99) - (MODEL_META[b]?.order ?? 99)))
      .forEach(modelKey => {
        const option = document.createElement('option');
        option.value = modelKey;
        option.textContent = `${getModelLabel(modelKey) || modelKey} (${modelCounts[modelKey]})`;
        modelSelect.appendChild(option);
      });
    if (prevModel && modelCounts[prevModel]) {
      modelSelect.value = prevModel;
    }
  }

  // 填充兼容用的隐藏分类与路径选项
  if (categorySelect) {
    const prevCat = categorySelect.value;
    categorySelect.innerHTML = '<option value="">全部分类</option>';
    Object.keys(categoryCounts).forEach(category => {
      const option = document.createElement('option');
      option.value = category;
      option.textContent = `${categoryNames[category]} (${categoryCounts[category]})`;
      categorySelect.appendChild(option);
    });
    if (prevCat && categoryCounts[prevCat]) categorySelect.value = prevCat;
  }

  if (pathSelect) {
    const prevPath = pathSelect.value;
    pathSelect.innerHTML = '<option value="">全部来源</option>';
    Object.keys(pathCounts).sort().forEach(path => {
      const option = document.createElement('option');
      option.value = path;
      option.textContent = `${path} (${pathCounts[path]})`;
      pathSelect.appendChild(option);
    });
    if (prevPath && pathCounts[prevPath]) pathSelect.value = prevPath;
  }

  renderTaxonomyBar(categoryCounts, categoryNames, featureCounts);
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

async function loadCases() {
  try {
    const response = await fetch('./public/cases.json');
    casesData = await response.json();
    console.log(`加载了 ${casesData.cases.length} 个案例`);
    
    // P3 优化：加载时预先计算 urlPath、detectedModel 与 derivedTags，消除重复计算
    casesData.cases.forEach((c, idx) => {
      // 兼容旧数据中的单个 prompt，供渲染、搜索和工作台统一使用。
      if (!Array.isArray(c.prompts)) {
        c.prompts = typeof c.prompt === 'string' ? [c.prompt] : [];
      }
      c._initialIndex = idx;
      c.urlPath = extractUrlPath(c.sourceUrl);
      c.detectedModel = detectCaseModel(c);
      c.derivedTags = deriveFeatureTags(c);
    });
    
    // 填充筛选选项与胶囊标签
    populateFilters();
    
    // 初始渲染
    filterAndSort();
  } catch (error) {
    console.error('加载案例数据失败:', error);
    casesGrid.innerHTML = '<div class="empty">加载案例数据失败</div>';
    stats.textContent = '加载失败';
    updateSentinel(false);
  }
}

// 事件监听：搜索输入使用 200ms 防抖，下拉菜单保持即时响应
const debouncedCasesFilter = debounce(filterAndSort, 200);
if (searchInput) searchInput.addEventListener('input', debouncedCasesFilter);
[modelSelect, categorySelect, pathSelect, sortSelect].filter(Boolean).forEach(element => {
  element.addEventListener('change', filterAndSort);
  element.addEventListener('input', filterAndSort);
});
if (resetFiltersBtn) {
  resetFiltersBtn.addEventListener('click', resetFilters);
}

// 展开/收起prompt功能
function togglePrompt(button) {
  const promptText = button.previousElementSibling;
  const expandText = button.querySelector('.expand-text');
  const collapseText = button.querySelector('.collapse-text');
  
  if (promptText.classList.contains('prompt-expanded')) {
    // 收起
    const fullText = promptText.getAttribute('data-full');
    const truncatedText = fullText.substring(0, 200) + '...';
    promptText.textContent = truncatedText;
    promptText.classList.remove('prompt-expanded');
    expandText.style.display = 'inline';
    collapseText.style.display = 'none';
  } else {
    // 展开
    const fullText = promptText.getAttribute('data-full');
    promptText.textContent = fullText;
    promptText.classList.add('prompt-expanded');
    expandText.style.display = 'none';
    collapseText.style.display = 'inline';
  }
}

// 页面加载完成后加载数据
document.addEventListener('DOMContentLoaded', loadCases);

// ── Toast 通知系统 ─────────────────────────────────────────────
function showToast(message, duration = 2800) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = 'toast-message';
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-fading');
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 400);
  }, duration);
}

// ── 快捷复制主 Prompt ──────────────────────────────────────────
function copyMainPrompt(button, caseItem) {
  let promptText = '';
  let steps = 1;

  if (caseItem) {
    const raw = (caseItem.prompts && caseItem.prompts.length > 0)
      ? (typeof caseItem.prompts[0] === 'string' ? caseItem.prompts[0] : caseItem.prompts[0].text || '')
      : '';
    promptText = cleanPrompt(raw);
    steps = (caseItem.prompts && caseItem.prompts.length) || 1;
  } else if (button) {
    promptText = button.getAttribute('data-prompt') || '';
    if (!promptText) {
      const card = button.closest('.case-card');
      const promptEl = card ? card.querySelector('.prompt-text') : null;
      promptText = promptEl ? (promptEl.getAttribute('data-full') || promptEl.textContent || '') : '';
    }
    const stepsAttr = button.getAttribute('data-steps') || (button.closest('.case-card') ? button.closest('.case-card').getAttribute('data-steps') : '1');
    steps = parseInt(stepsAttr || '1', 10);
  }

  if (promptText && typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(promptText).catch(err => console.error('复制到剪贴板失败:', err));
  }

  if (button) {
    button.classList.add('copied');
    const label = button.querySelector('.copy-label');
    const origText = label ? label.textContent : '';
    if (label) label.textContent = '已复制';
    setTimeout(() => {
      button.classList.remove('copied');
      if (label) label.textContent = origText;
    }, 2000);
  }

  const toastMessage = steps > 1
    ? `已复制首步 Prompt（共 ${steps} 步工作流）`
    : '已复制主 Prompt 到剪贴板';
  showToast(toastMessage);
}

// ── Workbench Modal Architecture (Ticket 5 & ADR 0004) ─────
let currentWorkbenchCase = null;
let currentWorkbenchIndex = 0;
let currentWorkbenchImageIndex = 0;
let currentWorkbenchStepIndex = 0;
let isWorkbenchKeydownBound = false;

function renderPromptWithVariables(rawText) {
  const cleaned = cleanPrompt(rawText);
  if (!cleaned) return '<span style="color: var(--text-tertiary);">（无提示词）</span>';
  
  // 识别方括号内的变量令牌 [Subject] 以及 Nano Banana 3 / YouMind 模板变量 {argument name="..." default="..."}
  const parts = cleaned.split(/(\[[^\]\n\r]+\]|\{argument\s+[^}\n\r]+\})/g);
  return parts.map(part => {
    if ((part.startsWith('[') && part.endsWith(']')) || (part.startsWith('{argument') && part.endsWith('}'))) {
      const inner = part.slice(1, -1);
      return `<span class="prompt-var-token" data-var="${escapeHtml(inner)}">${escapeHtml(part)}</span>`;
    }
    return escapeHtml(part);
  }).join('');
}

function openWorkbench(target) {
  let caseItem = null;
  let caseIndex = -1;

  if (typeof target === 'number') {
    caseIndex = target;
    caseItem = (activeCases && activeCases[target]) || (casesData && casesData.cases ? casesData.cases[target] : null);
  } else if (target && typeof target === 'object' && target.nodeType === 1) {
    // DOM 节点传入
    const titleEl = target.querySelector('.case-title');
    const titleText = titleEl ? titleEl.textContent.trim() : '';
    if (activeCases) {
      caseIndex = activeCases.findIndex(c => c.title === titleText);
      if (caseIndex >= 0) caseItem = activeCases[caseIndex];
    }
  } else if (target && typeof target === 'object' && (target.title || target.prompts)) {
    // Case 对象传入
    caseItem = target;
    if (activeCases) {
      caseIndex = activeCases.indexOf(target);
    }
  } else if (typeof target === 'string') {
    // 可能是图片 URL 或标题
    if (activeCases) {
      caseIndex = activeCases.findIndex(c => (c.images && c.images.includes(target)) || c.title === target);
      if (caseIndex >= 0) {
        caseItem = activeCases[caseIndex];
      }
    }
    if (!caseItem && casesData && casesData.cases) {
      caseIndex = casesData.cases.findIndex(c => (c.images && c.images.includes(target)) || c.title === target);
      if (caseIndex >= 0) caseItem = casesData.cases[caseIndex];
    }
  }

  if (!caseItem) {
    if (activeCases && activeCases.length > 0) {
      caseItem = activeCases[0];
      caseIndex = 0;
    } else {
      return;
    }
  }

  currentWorkbenchCase = caseItem;
  currentWorkbenchIndex = caseIndex >= 0 ? caseIndex : 0;
  currentWorkbenchImageIndex = 0;
  currentWorkbenchStepIndex = 0;

  const modal = document.getElementById('workbench-modal');
  if (!modal) return;

  const mainImg = document.getElementById('workbench-main-img');
  const thumbStrip = document.getElementById('workbench-thumb-strip');
  const titleEl = document.getElementById('workbench-title');
  const modelEl = document.getElementById('workbench-model');
  const authorEl = document.getElementById('workbench-author');
  const categoryEl = document.getElementById('workbench-category');
  const tagsEl = document.getElementById('workbench-tags');
  const chainTabs = document.getElementById('workbench-chain-tabs');
  const promptContent = document.getElementById('workbench-prompt-content');
  const effectsContent = document.getElementById('workbench-effects-content');
  const effectsSection = document.getElementById('workbench-effects-section');
  const copyBtn = document.getElementById('workbench-copy-btn');
  const studioBtn = document.getElementById('workbench-studio-btn');
  const sourceLink = document.getElementById('workbench-source-link');
  const caseCounter = document.getElementById('workbench-case-counter');
  const prevBtn = document.getElementById('workbench-prev-btn');
  const nextBtn = document.getElementById('workbench-next-btn');

  // 1. 填充标题、模型、作者与分类元数据（修复原始 Markdown 链接标题直接暴露问题）
  const titleInfo = parseMarkdownTitle(caseItem.title || '');
  const displayTitle = titleInfo.text || '案例详情';
  if (titleEl) titleEl.textContent = displayTitle;
  if (modelEl) {
    const modelKey = caseItem.detectedModel || detectCaseModel(caseItem);
    const meta = MODEL_META[modelKey];
    if (meta) {
      modelEl.textContent = meta.label;
      modelEl.className = `workbench-model-badge ${meta.cls}`;
      modelEl.hidden = false;
    } else {
      modelEl.hidden = true;
    }
  }
  if (categoryEl) categoryEl.textContent = caseItem.categoryName || caseItem.category || '';
  if (authorEl) {
    const author = caseItem.author ? String(caseItem.author).trim() : (titleInfo.url ? extractAuthorFromUrl(titleInfo.url) : '');
    if (author) {
      authorEl.textContent = `作者 · ${author}`;
      authorEl.hidden = false;
    } else {
      authorEl.hidden = true;
    }
  }
  
  // 标签
  if (tagsEl) {
    const tags = caseItem.derivedTags || deriveFeatureTags(caseItem);
    tagsEl.innerHTML = tags.map(t => `<span class="workbench-tag-badge">#${escapeHtml(t)}</span>`).join('');
  }

  // 来源链接
  if (sourceLink) {
    const bestSourceUrl = titleInfo.url || caseItem.sourceUrl || '';
    sourceLink.href = bestSourceUrl || '#';
    sourceLink.style.display = bestSourceUrl ? 'inline-block' : 'none';
    if (bestSourceUrl) {
      sourceLink.textContent = `查看原始来源（${getSimplifiedSourceText(bestSourceUrl)}） ↗`;
    }
  }

  // 2. 填充主图与缩略图条
  const images = caseItem.images || [];
  if (mainImg) {
    if (images.length > 0) {
      mainImg.src = images[0];
      mainImg.alt = displayTitle;
      mainImg.style.display = 'block';
    } else {
      mainImg.src = '';
      mainImg.style.display = 'none';
    }
  }

  if (thumbStrip) {
    thumbStrip.innerHTML = '';
    if (images.length > 1) {
      thumbStrip.style.display = 'flex';
      images.forEach((url, i) => {
        const thumb = document.createElement('img');
        thumb.className = `workbench-thumb ${i === 0 ? 'active' : ''}`;
        thumb.referrerPolicy = 'no-referrer';
        thumb.src = url;
        thumb.alt = `缩略图 ${i + 1}`;
        thumb.onclick = () => {
          thumbStrip.querySelectorAll('.workbench-thumb').forEach(t => t.classList.remove('active'));
          thumb.classList.add('active');
          if (mainImg) mainImg.src = url;
          currentWorkbenchImageIndex = i;
        };
        thumbStrip.appendChild(thumb);
      });
    } else {
      thumbStrip.style.display = 'none';
    }
  }

  // 3. 填充 Prompt 结构与多步工作流 Tab
  const prompts = caseItem.prompts || [];
  if (chainTabs) {
    chainTabs.innerHTML = '';
    if (prompts.length > 1) {
      chainTabs.style.display = 'flex';
      prompts.forEach((p, idx) => {
        const tab = document.createElement('button');
        tab.className = `workbench-chain-tab ${idx === 0 ? 'active' : ''}`;
        tab.textContent = `步骤 ${idx + 1}`;
        tab.onclick = () => {
          chainTabs.querySelectorAll('.workbench-chain-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          currentWorkbenchStepIndex = idx;
          const pText = typeof p === 'string' ? p : (p ? p.text : '');
          if (promptContent) promptContent.innerHTML = renderPromptWithVariables(pText);
        };
        chainTabs.appendChild(tab);
      });
    } else {
      chainTabs.style.display = 'none';
    }
  }

  if (promptContent) {
    const firstPrompt = prompts.length > 0 ? (typeof prompts[0] === 'string' ? prompts[0] : (prompts[0].text || '')) : '';
    promptContent.innerHTML = renderPromptWithVariables(firstPrompt);
  }

  // 4. 填充效果说明（防御性清洗，避免历史残片或空区块展示）
  const effects = getCleanEffects(caseItem);
  if (effectsSection && effectsContent) {
    if (effects.length > 0) {
      effectsSection.style.display = 'flex';
      effectsContent.innerHTML = effects.map(e => `<div>${escapeHtml(e)}</div>`).join('');
    } else {
      effectsSection.style.display = 'none';
      effectsContent.innerHTML = '';
    }
  }

  // 5. 序号指示与导航
  const totalCount = (activeCases && activeCases.length) ? activeCases.length : 1;
  const displayIdx = (currentWorkbenchIndex >= 0 && currentWorkbenchIndex < totalCount) ? currentWorkbenchIndex + 1 : 1;
  if (caseCounter) {
    caseCounter.textContent = `${displayIdx} / ${totalCount}`;
  }

  // 6. 操作按钮绑定
  if (copyBtn) {
    copyBtn.onclick = () => {
      const curP = prompts[currentWorkbenchStepIndex] || prompts[0] || '';
      const raw = typeof curP === 'string' ? curP : (curP ? curP.text : '');
      const clean = cleanPrompt(raw);
      if (clean && typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(clean).catch(err => console.error(err));
      }
      const label = document.getElementById('workbench-copy-label');
      if (label) label.textContent = '已复制！';
      setTimeout(() => { if (label) label.textContent = '复制 Prompt'; }, 2000);
      showToast('已复制 Prompt 到剪贴板');
    };
  }

  if (studioBtn) {
    studioBtn.onclick = () => {
      const curP = prompts[currentWorkbenchStepIndex] || prompts[0] || '';
      const raw = typeof curP === 'string' ? curP : (curP ? curP.text : '');
      const clean = cleanPrompt(raw);
      if (clean && typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(clean).catch(err => console.error(err));
      }
      showToast('已复制 Prompt，正在前往 Google AI Studio...');
    };
  }

  // 导航按钮
  if (prevBtn) prevBtn.onclick = showPrevCase;
  if (nextBtn) nextBtn.onclick = showNextCase;

  // 关闭按钮与背景遮罩
  const closeBtn = document.getElementById('workbench-close-btn');
  const backdrop = document.getElementById('workbench-backdrop');
  if (closeBtn) closeBtn.onclick = closeWorkbench;
  if (backdrop) backdrop.onclick = closeWorkbench;

  // 键盘快捷键监听
  if (!isWorkbenchKeydownBound && typeof window !== 'undefined') {
    window.addEventListener('keydown', handleWorkbenchKeydown);
    isWorkbenchKeydownBound = true;
  }

  // 展现模态框
  modal.style.display = 'flex';
  modal.setAttribute('aria-hidden', 'false');
  modal.classList.add('open');
  if (typeof document !== 'undefined' && document.body) {
    document.body.style.overflow = 'hidden';
  }
}

function closeWorkbench() {
  const modal = document.getElementById('workbench-modal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  if (typeof document !== 'undefined' && document.body) {
    document.body.style.overflow = '';
  }
}

function showPrevCase() {
  if (!activeCases || activeCases.length === 0) return;
  const nextIdx = (currentWorkbenchIndex - 1 + activeCases.length) % activeCases.length;
  openWorkbench(nextIdx);
}

function showNextCase() {
  if (!activeCases || activeCases.length === 0) return;
  const nextIdx = (currentWorkbenchIndex + 1) % activeCases.length;
  openWorkbench(nextIdx);
}

function handleWorkbenchKeydown(e) {
  const modal = document.getElementById('workbench-modal');
  if (!modal || (modal.style.display === 'none' && !modal.classList.contains('open'))) return;

  if (e.key === 'Escape') {
    if (e.preventDefault) e.preventDefault();
    closeWorkbench();
  } else if (e.key === 'ArrowLeft') {
    if (e.preventDefault) e.preventDefault();
    showPrevCase();
  } else if (e.key === 'ArrowRight') {
    if (e.preventDefault) e.preventDefault();
    showNextCase();
  }
}

// 导出全局对象，方便浏览器与测试脚本访问
if (typeof window !== 'undefined') {
  window.deriveFeatureTags = deriveFeatureTags;
  window.cleanPrompt = cleanPrompt;
  window.filterAndSort = filterAndSort;
  window.resetFilters = resetFilters;
  window.handleCardClick = handleCardClick;
  window.showToast = showToast;
  window.copyMainPrompt = copyMainPrompt;
  window.loadCases = loadCases;
  window.openWorkbench = openWorkbench;
  window.closeWorkbench = closeWorkbench;
  window.openLightbox = openWorkbench;
}
