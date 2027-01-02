// fetchers/case-extractor.mjs
// 从网页内容中提取Nano Banana使用案例

import { cleanPromptText, normalizePromptSimple } from './text-utils.mjs';

// 智能Prompt提取函数 - 多层级策略
function extractPromptsIntelligently(content) {
  const prompts = [];
  const seenPrompts = new Set(); // 用于去重
  
  // 使用共享的文本标准化函数
  
  // 策略1: 严格的Prompt模式匹配 - 优先使用这个策略
  const strictPatterns = [
    /Prompt[：:]\s*```\s*([^`]+?)\s*```/gis,
    /\d+\)[^：:]*Prompt[：:]\s*```\s*([^`]+?)\s*```/gis
  ];
  
  for (const pattern of strictPatterns) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const promptText = cleanPromptText(match[1]);
      const normalizedPrompt = normalizePromptSimple(promptText);
      if (promptText.length > 20 && !seenPrompts.has(normalizedPrompt)) {
        prompts.push(promptText);
        seenPrompts.add(normalizedPrompt);
      }
    }
  }
  
  // 如果严格模式没有找到，才使用宽松模式
  if (prompts.length === 0) {
    // 策略2: 宽松的代码块匹配 - 查找所有```代码块
    const codeBlocks = content.match(/```([^`]+?)```/gs);
    if (codeBlocks) {
      for (const block of codeBlocks) {
        const codeContent = cleanPromptText(block);
        const normalizedPrompt = normalizePromptSimple(codeContent);
        // 过滤掉明显不是prompt的内容
        if (codeContent.length > 20 && 
            !codeContent.includes('http') && 
            !codeContent.includes('github.com') &&
            !codeContent.includes('```') &&
            !codeContent.includes('<!---') &&
            !codeContent.includes('---') &&
            !seenPrompts.has(normalizedPrompt)) {
          prompts.push(codeContent);
          seenPrompts.add(normalizedPrompt);
        }
      }
    }
  }
  
  // 如果还是没有找到，使用基于关键词的智能分割
  if (prompts.length === 0) {
    const promptSections = content.split(/(?:Prompt[：:]|prompt[：:]|输入[：:]|提示词[：:])/gi);
    for (let i = 1; i < promptSections.length; i++) {
      const section = promptSections[i];
      // 提取第一个代码块或长文本
      const codeMatch = section.match(/```([^`]+?)```/s);
      if (codeMatch) {
        const promptText = cleanPromptText(codeMatch[1]);
        const normalizedPrompt = normalizePromptSimple(promptText);
        if (promptText.length > 20 && !seenPrompts.has(normalizedPrompt)) {
          prompts.push(promptText);
          seenPrompts.add(normalizedPrompt);
        }
      } else {
        // 如果没有代码块，提取前几行文本
        const lines = cleanPromptText(section.split('\n').slice(0, 5).join('\n'));
        const normalizedPrompt = normalizePromptSimple(lines);
        if (lines.length > 20 && !seenPrompts.has(normalizedPrompt)) {
          prompts.push(lines);
          seenPrompts.add(normalizedPrompt);
        }
      }
    }
  }
  
  // 最后回退：基于内容结构的智能提取
  if (prompts.length === 0) {
    const paragraphs = content.split(/\n\s*\n/);
    for (const paragraph of paragraphs) {
      if (paragraph.length > 50 && 
          (paragraph.includes('turn') || 
           paragraph.includes('create') || 
           paragraph.includes('generate') ||
           paragraph.includes('transform') ||
           paragraph.includes('make') ||
           paragraph.includes('convert'))) {
        const cleanText = cleanPromptText(paragraph);
        const normalizedPrompt = normalizePromptSimple(cleanText);
        if (cleanText.length > 20 && !seenPrompts.has(normalizedPrompt)) {
          prompts.push(cleanText);
          seenPrompts.add(normalizedPrompt);
        }
      }
    }
  }
  
  return prompts;
}

// 导入共享的分类函数
import { CASE_CATEGORIES, categorizeCase } from './case-categorizer.mjs';
// 导入LangExtract
import { extractWithLangExtract } from './langextract-extractor.mjs';

// 重新导出以保持向后兼容
export { CASE_CATEGORIES };

export function normalizeCaseItems(cases, sourceInfo = {}) {
  if (!Array.isArray(cases)) return [];
  return cases.map(caseItem => {
    const prompts = Array.isArray(caseItem.prompts)
      ? caseItem.prompts.map(prompt => {
          const raw = typeof prompt === 'string' ? prompt : prompt.text || '';
          const cleaned = cleanPromptText(raw);
          return typeof prompt === 'string' ? { text: cleaned } : { ...prompt, text: cleaned };
        }).filter(p => p.text)
      : (caseItem.prompt ? [{ text: cleanPromptText(caseItem.prompt) }].filter(p => p.text) : []);

    const titleFromPrompt = prompts[0]?.text ? `${prompts[0].text.substring(0, 50)}...` : '';
    const title = caseItem.title || titleFromPrompt || sourceInfo.title || '未命名案例';
    const effects = sanitizeEffects(Array.isArray(caseItem.effects) ? caseItem.effects : []);
    const images = Array.isArray(caseItem.images) ? caseItem.images : [];
    const sourceUrl = caseItem.sourceUrl || caseItem.url || sourceInfo.url || sourceInfo.id || '';
    const category = caseItem.category || sourceInfo.category || sourceInfo.categories?.[0];

    return {
      ...caseItem,
      prompts,
      effects,
      images,
      title,
      sourceUrl,
      category
    };
  });
}

// 提取prompt的正则表达式模式 - 更精确的匹配
const PROMPT_PATTERNS = [
  // 明确的prompt标记
  /prompt[:\s]*["']([^"']{20,})["']/gi,
  /输入[:\s]*["']([^"']{20,})["']/gi,
  /提示词[:\s]*["']([^"']{20,})["']/gi,
  /输入文本[:\s]*["']([^"']{20,})["']/gi,
  
  // 引号包围的完整描述性prompt
  /"([^"]{30,}(?:create|make|turn|transform|generate|edit|change|convert)[^"]{20,})"/gi,
  /"([^"]{30,}(?:figurine|character|scene|style|clothing|outfit)[^"]{20,})"/gi,
  
  // 代码块中的prompt
  /```[^`]*["']([^"']{30,})["'][^`]*```/gi,
  
  // 示例中的prompt
  /example[:\s]*["']([^"']{30,})["']/gi,
  /示例[:\s]*["']([^"']{30,})["']/gi,
  
  // 文章中的详细prompt（以**Prompt:**开头）
  /\*\*Prompt:\*\*\s*([^*]+?)(?=\*\*Output:\*\*|\*\*[A-Z]|\n\n|$)/gis,
  
  // 文章中的详细prompt（以Prompt:开头）
  /Prompt:\s*([^\n]+(?:\n(?!\n)[^\n]+)*?)(?=Output:|[A-Z][a-z]+:|$)/gis,
  
  // 长段落中的详细描述（包含具体操作指令）
  /(Create a [^.!?]*(?:full-length|portrait|image|photo)[^.!?]*(?:1970s|retro|vintage|Bollywood)[^.!?]*\.)/gi,
  /(Craft a [^.!?]*(?:moody|studio|portrait|image)[^.!?]*(?:golden|warm|lighting)[^.!?]*\.)/gi,
  /(Transform [^.!?]*(?:photo|image|person)[^.!?]*(?:into|as)[^.!?]*\.)/gi
];

// 排除的假prompt模式
const EXCLUDE_PATTERNS = [
  /^generateContent$/i,
  /^generateText$/i,
  /^model$/i,
  /^function$/i,
  /^api$/i,
  /^code$/i,
  /^example$/i,
  /^test$/i,
  /^demo$/i,
  /^sample$/i,
  /^[a-z_]+\(/i,  // 函数调用
  /^[A-Z][a-z]+[A-Z]/  // 驼峰命名
];

// 提取效果描述的模式 - 严格边界版（防止跨 HTML/JSON 或词中截断产生乱码片段）
const EFFECT_PATTERNS = [
  // 中文显式效果描述
  /效果\s*[：:]\s*([^。！？\n]{5,180})/gi,
  /结果\s*[：:]\s*([^。！？\n]{5,180})/gi,
  /适用场景\s*[：:]\s*([^。！？\n]{5,180})/gi,
  /(?:将|把)[^。！？\n<>]{8,80}(?:转换|变成|生成|替换|合成)[^。！？\n<>]{2,60}/gi,

  // 英文显式效果描述（必须有词边界和冒号，避免命中 Photorealistic/Automatic/Turnaround/Makeup 等词中子串）
  /\b(?:result|effect|output|summary|description)\s*:\s*([^.!?\n<>]{8,180})/gi
];

/**
 * 清洗并过滤效果描述中的 HTML/JSON 碎片、Markdown 链接残留及历史词中截断乱码
 * @param {Array} effects
 * @returns {Array<string>}
 */
export function sanitizeEffects(effects) {
  if (!Array.isArray(effects)) return [];
  const cleaned = [];
  const seen = new Set();

  for (const raw of effects) {
    if (typeof raw !== 'string') continue;
    const s = raw.replace(/\s+/g, ' ').trim();
    if (s.length < 4 || s.length > 260) continue;

    // 过滤 HTML 标签、HTML 注释、转义 JSON、属性碎片与 URL/Markdown 链接残留
    if (/<\/?[a-z][^>]*>|-->|<!--|\\u00[0-9a-f]{2}|\\",\\"|\bclass=|\bhref=|\bsrc=|\bwidth=|\bheight=|\btype=|aria-|data-[a-z]+=/i.test(s)) continue;
    if (/\]\(https?:|https?:\/\/|&amp;|&quot;|&lt;|&gt;/i.test(s)) continue;
    if (/^Author:\s*\[/i.test(s) || /\|\s*\*\*Author\*\*/i.test(s)) continue;

    // 过滤前导残缺标点、星号标记或明显截断的半句碎片
    if (/^[\)\]\}\"'\*,;:·•\-—（(|\\]/.test(s)) continue;
    if (/^\*\*|\*\*$/.test(s)) continue;
    if (s.includes('](') || s.includes('"]') || (/\]$/.test(s) && !s.includes('['))) continue;

    // 过滤历史无词边界正则产生的半词截断（英文完整效果句应以大写字母、数字或中文开头）
    if (/^[a-z]/.test(s)) continue;

    const key = s.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(s);
    }
    if (cleaned.length >= 3) break;
  }

  return cleaned;
}

// 提取图片URL的模式
const IMAGE_PATTERNS = [
  /<img[^>]+src=["']([^"']+)["'][^>]*>/gi,
  /!\[[^\]]*\]\(([^)]+)\)/gi,
  /https?:\/\/[^\s]+\.(jpg|jpeg|png|gif|webp)/gi
];

function extractPrompts(text) {
  const prompts = [];
  for (const pattern of PROMPT_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const prompt = match[1].trim();
      
      // 检查长度和排除假prompt
      if (prompt.length >= 20 && prompt.length <= 500) {
        // 检查是否应该排除
        const shouldExclude = EXCLUDE_PATTERNS.some(excludePattern => 
          excludePattern.test(prompt)
        );
        
        if (!shouldExclude) {
          // 检查是否包含有意义的词汇
          const hasMeaningfulWords = /(create|make|turn|transform|generate|edit|change|convert|figurine|character|scene|style|clothing|outfit|person|image|photo|picture)/i.test(prompt);
          
          // 排除技术描述和代码片段
          const isTechnicalDescription = /(built on|using|technology|model|api|function|code|typescript|react|javascript)/i.test(prompt);
          const isCodeSnippet = /(gemini-3|generate-002|imagen|flash|preview)/i.test(prompt);
          
          if (hasMeaningfulWords && !isTechnicalDescription && !isCodeSnippet) {
            prompts.push(prompt);
          }
        }
      }
    }
  }
  return [...new Set(prompts)]; // 去重
}

function extractEffects(text) {
  const effects = [];
  // 先剔除 script/style/HTML 标签再做文本匹配，避免 HTML 属性混入效果描述
  const plainText = String(text || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  
  // 使用模式匹配提取效果描述
  for (const pattern of EFFECT_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(plainText)) !== null) {
      const effect = (match[1] || match[0] || '').trim();
      if (effect.length > 5 && effect.length < 200) {
        effects.push(effect);
      }
    }
  }
  
  const cleaned = sanitizeEffects(effects);
  
  // 如果没有找到明确的效果描述，从标题和内容中推断
  if (cleaned.length === 0) {
    return sanitizeEffects(inferEffectsFromContent(plainText));
  }
  
  return cleaned;
}

// 清理标题，移除无意义的前缀和图片信息
function cleanTitle(title) {
  if (!title) return title;
  
  // 移除数字emoji前缀 (如 ⑥、1️⃣、2️⃣、3️⃣7️⃣等) 以及孤立编号前缀 (如 "1. ", "2) "), 保留 2D/3D/4K/8K/2000s 等有意义数字词
  let cleaned = title
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩\uFE0F\u20E3#\s*️⃣]+/g, '')
    .replace(/^(?:[0-9]\uFE0F?\u20E3\s*)+/g, '')
    .replace(/^\d+(?:[\.\)）、]\s*|\s+)(?![dDkKsS]\b)/, '');
  
  // 移除常见的无意义前缀
  cleaned = cleaned.replace(/^(?:例\s*\d+[:：]\s*|Case\s*\d+[:：]\s*|案例\s*\d+[:：]\s*)/i, '');
  
  // 移除末尾图片相关序号后缀（如 图片 1、image 2）
  cleaned = cleaned.replace(/\s*(?:image|图片)\s*[\d\(\)（）\-_]*$/i, '');
  cleaned = cleaned.replace(/\s*艺术相关.*$/i, '');
  
  // 移除HTML标签（包括不完整的标签）
  cleaned = cleaned.replace(/<[^>]*$/g, '');
  cleaned = cleaned.replace(/<[^>]*>/g, '');
  
  // 移除尾部无用的URL遗留 (如 "https") 或冒号
  cleaned = cleaned.replace(/https?$/i, '');
  cleaned = cleaned.replace(/[:：\s]+$/g, '');
  
  // 移除多余的空格
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  
  return cleaned;
}

// 从内容中推断效果描述
function inferEffectsFromContent(text) {
  const effects = [];
  const lowerText = text.toLowerCase();
  
  // 基于关键词推断效果
  const effectMappings = {
    'figurine': '将照片转换为精美的3D手办模型',
    '手办': '将照片转换为精美的3D手办模型',
    '3d': '转换为3D模型效果',
    'character': '角色编辑和特征保持',
    '角色': '角色编辑和特征保持',
    'clothing': '服装替换，保持人物特征不变',
    '服装': '服装替换，保持人物特征不变',
    'outfit': '服装替换，保持人物特征不变',
    'scene': '将人物放置到新的场景环境中',
    '场景': '将人物放置到新的场景环境中',
    'background': '背景替换和场景合成',
    '背景': '背景替换和场景合成',
    'style': '风格转换和艺术效果',
    '风格': '风格转换和艺术效果',
    'artistic': '艺术风格转换',
    'enhance': '图像增强和画质提升',
    '增强': '图像增强和画质提升',
    'high-definition': '高清画质提升',
    '高清': '高清画质提升',
    'realistic': '超写实照片级生成',
    '写实': '超写实照片级生成',
    'portrait': '专业肖像摄影效果',
    '肖像': '专业肖像摄影效果',
    'studio': '专业摄影棚效果',
    '摄影': '专业摄影效果',
    'design': '设计相关效果',
    '设计': '设计相关效果',
    'product': '产品设计效果',
    '产品': '产品设计效果',
    'packaging': '包装设计效果',
    '包装': '包装设计效果'
  };
  
  // 检查文本中的关键词并推断效果
  for (const [keyword, effect] of Object.entries(effectMappings)) {
    if (lowerText.includes(keyword)) {
      effects.push(effect);
    }
  }
  
  // 如果没有找到特定效果，提供通用描述
  if (effects.length === 0) {
    if (lowerText.includes('prompt') || lowerText.includes('提示')) {
      effects.push('基于提示词生成的效果');
    } else if (lowerText.includes('image') || lowerText.includes('图片')) {
      effects.push('图像处理和转换效果');
    } else {
      effects.push('AI生成的效果展示');
    }
  }
  
  return effects;
}

// 从 GitHub 仓库 URL 解析 owner / repo / defaultBranch
function parseGitHubRepoInfo(url, defaultBranch = 'main') {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/github\.com\/([^\/#\?]+)\/([^\/#\?]+)/i);
  if (!match) return null;
  return {
    owner: match[1],
    repo: match[2].replace(/\.git$/i, ''),
    branch: defaultBranch || 'main'
  };
}

// 过滤徽章、favicon、赞助广告等非案例配图
function isNoiseImageUrl(url) {
  if (!url || typeof url !== 'string') return true;
  return /(?:img\.shields\.io|shields\.io\/badge|star-history\.com|api\.star-history|favicon|badge\.svg|cyberbara|sponsor|avatar\.githubusercontent\.com|contrib\.rocks|visitor-badge|komarev\.com)/i.test(url);
}

// 将仓库 README 中的相对图片路径准确解析为对应仓库的 raw.githubusercontent.com 地址
function resolveRepoImageUrl(src, repoInfo) {
  if (!src || typeof src !== 'string') return '';
  let trimmed = src.trim().replace(/^<|>$/g, '');
  if (!trimmed || trimmed.startsWith('data:')) return '';

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    // 将 github.com/owner/repo/blob/branch/... 转为 raw.githubusercontent.com
    const blobMatch = trimmed.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/blob\/([^\/]+)\/(.+)$/i);
    if (blobMatch) {
      return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}/${blobMatch[4]}`;
    }
    return trimmed;
  }

  // 清理前导 ./ 或 /
  const relPath = trimmed.replace(/^\.?\//, '');
  if (!relPath) return '';

  if (repoInfo && repoInfo.owner && repoInfo.repo) {
    return `https://raw.githubusercontent.com/${repoInfo.owner}/${repoInfo.repo}/${repoInfo.branch || 'main'}/${relPath}`;
  }
  return '';
}

// 智能图片提取函数 - 针对不同布局优化
function extractImages(text, title = '', description = '', repoInfo = null) {
  const images = [];
  
  // 基础图片提取
  for (const pattern of IMAGE_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const imageUrl = resolveRepoImageUrl(match[1], repoInfo);
      if (imageUrl && !isNoiseImageUrl(imageUrl)) {
        images.push(imageUrl);
      }
    }
  }
  
  // 针对"效果图在前，prompt在后"布局的优化
  // 查找在prompt之前出现的图片
  const beforePromptPatterns = [
    // 查找prompt标记前的图片
    /<img[^>]+src=["']([^"']+)["'][^>]*>(?=[^<]*(?:prompt|输入|提示词|Prompt|Input))/gi,
    /!\[[^\]]*\]\(([^)]+)\)(?=[^<]*(?:prompt|输入|提示词|Prompt|Input))/gi,
    // 查找在"输入:"或"提示词:"之前的图片
    /<img[^>]+src=["']([^"']+)["'][^>]*>(?=[^<]*(?:输入:|提示词:|Prompt:|Input:))/gi,
    /!\[[^\]]*\]\(([^)]+)\)(?=[^<]*(?:输入:|提示词:|Prompt:|Input:))/gi
  ];
  
  for (const pattern of beforePromptPatterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const imageUrl = resolveRepoImageUrl(match[1], repoInfo);
      if (imageUrl && !isNoiseImageUrl(imageUrl)) {
        images.push(imageUrl);
      }
    }
  }
  
  // 针对"效果图在后，prompt在前"布局的优化
  // 查找在prompt之后出现的图片
  const afterPromptPatterns = [
    // 查找prompt标记后的图片
    /(?:prompt|输入|提示词|Prompt|Input)[^<]*<img[^>]+src=["']([^"']+)["'][^>]*>/gi,
    /(?:prompt|输入|提示词|Prompt|Input)[^<]*!\[[^\]]*\]\(([^)]+)\)/gi,
    // 查找在"输出:"或"结果:"之后的图片
    /(?:输出:|结果:|Output:|Result:)[^<]*<img[^>]+src=["']([^"']+)["'][^>]*>/gi,
    /(?:输出:|结果:|Output:|Result:)[^<]*!\[[^\]]*\]\(([^)]+)\)/gi
  ];
  
  for (const pattern of afterPromptPatterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const imageUrl = resolveRepoImageUrl(match[1], repoInfo);
      if (imageUrl && !isNoiseImageUrl(imageUrl)) {
        images.push(imageUrl);
      }
    }
  }
  
  // 查找高质量的效果图片（通常包含特定关键词）
  const effectImagePatterns = [
    // 查找包含"效果"、"结果"、"输出"等关键词的图片
    /<img[^>]+src=["']([^"']+)["'][^>]*(?:alt=["'][^"']*(?:效果|结果|输出|展示|示例)[^"']*["']|title=["'][^"']*(?:效果|结果|输出|展示|示例)[^"']*["'])[^>]*>/gi,
    /!\[(?:效果|结果|输出|展示|示例)[^\]]*\]\(([^)]+)\)/gi,
    // 查找在特定区域内的图片
    /(?:效果图|结果图|输出图|展示图)[^<]*<img[^>]+src=["']([^"']+)["'][^>]*>/gi,
    /(?:效果图|结果图|输出图|展示图)[^<]*!\[[^\]]*\]\(([^)]+)\)/gi
  ];
  
  for (const pattern of effectImagePatterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const imageUrl = resolveRepoImageUrl(match[1], repoInfo);
      if (imageUrl && !isNoiseImageUrl(imageUrl)) {
        images.push(imageUrl);
      }
    }
  }
  
  // 去重并返回
  return [...new Set(images)];
}

// 使用共享的分类函数

export function extractCaseFromContent(item) {
  const { title, description, url } = item;
  const fullText = `${title} ${description}`;
  
  const prompts = extractPrompts(fullText);
  const effects = extractEffects(fullText);
  const images = extractImages(fullText, title, description);
  
  // 如果没有找到明确的prompt，尝试从描述中推断
  if (prompts.length === 0 && description) {
    // 查找包含动作的描述
    const actionPatterns = [
      /create[^.]*figurine[^.]*/gi,
      /turn[^.]*into[^.]*/gi,
      /make[^.]*look[^.]*/gi,
      /transform[^.]*/gi,
      /generate[^.]*/gi
    ];
    
    for (const pattern of actionPatterns) {
      const match = pattern.exec(description);
      if (match) {
        prompts.push(match[0].trim());
      }
    }
  }
  
  // 如果没有找到效果描述，从标题和描述中推断
  if (effects.length === 0) {
    if (title.includes('figurine') || title.includes('手办')) {
      effects.push('将普通照片转换为精美的3D手办模型');
    }
    if (title.includes('clothing') || title.includes('outfit')) {
      effects.push('替换人物服装，保持人物特征不变');
    }
    if (title.includes('scene') || title.includes('场景')) {
      effects.push('将人物放置到新的场景环境中');
    }
  }
  
  const category = categorizeCase(title, description, prompts);
  
  return {
    id: `case:${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    title: cleanTitle(title),
    category: category,
    categoryName: CASE_CATEGORIES[category],
    prompts: prompts,
    effects: effects,
    images: images,
    sourceUrl: url,
    source: item.source || 'web',
    extractedAt: new Date().toISOString(),
    originalItem: item
  };
}

// 专门处理GitHub README的函数
export async function extractCasesFromGitHubReadme(item) {
  const { description } = item;
  const fullText = description || '';
  if (!fullText) return [];

  // 1. PicoTrex 仓库格式：使用 "### 例 X:"
  if (item.url?.includes('Awesome-Nano-Banana-images') || /###\s*例\s*\d+\s*[:：]/.test(fullText)) {
    return normalizeCaseItems(extractPicoTrexFormat(fullText, item), item);
  }

  // 2. Super-Maker-AI 仓库格式：使用 "Case X:" + ```yaml 代码块
  if (item.url?.includes('Super-Maker-AI') || (/Case \d+:/.test(fullText) && /```yaml\b/i.test(fullText))) {
    return normalizeCaseItems(extractSuperMakerFormat(fullText, item), item);
  }

  // 3. ZHO 仓库格式：使用数字 emoji（排除同时有标准 ### NB3 / ### No. 结构的其他仓库）
  if (item.url?.includes('ZHO-nano-banana-Creation') || ((fullText.includes('1️⃣') || fullText.includes('2️⃣')) && !/^###\s*(?:NB3-|No\.\s*\d+|Case\s+\d+)/m.test(fullText))) {
    return normalizeCaseItems(await extractZHOFormat(fullText, item), item);
  }

  // 4. 通用结构化 Awesome README 解析器（适配 Nano Banana 3 / Pro 及动态发现的开源提示词仓库）
  return normalizeCaseItems(extractGenericAwesomeReadme(fullText, item), item);
}

// 通用结构化 Awesome-Nano-Banana README 提取器
// 支持格式：### NB3-001 · Title / ### 1. Title / ### No. 1: Title / ### 1.1. Title / ### Case 100: Title 等
function extractGenericAwesomeReadme(fullText, item) {
  const cases = [];
  const repoInfo = parseGitHubRepoInfo(item.url || '', item.defaultBranch || 'main');
  const repoSignature = `${item.title || ''} ${item.url || ''} ${item.model || ''}`;
  const isNB3Repo = /nano[\s\-_]*banana[\s\-_]*3(?![dD]\b)|gempix\s*3|\bnb3\b/i.test(repoSignature);
  const isProRepo = !isNB3Repo && /nano[\s\-_]*banana[\s\-_]*pro/i.test(repoSignature);
  const repoModelTag = isNB3Repo ? 'Nano Banana 3' : (isProRepo ? 'Nano Banana Pro' : '');
  const repoModel = isNB3Repo ? 'nano-banana-3' : (isProRepo ? 'nano-banana-pro' : undefined);

  // 优先按 ### 标题以及显式编号的 #### 案例标题切分（保留 YouMind 等仓库内部的 #### Prompt / #### Generated Images 子块）
  let sections = fullText
    .split(/(?=^###\s+|^####\s+(?:NB3-\d+|Case\s+\d+|No\.\s*\d+|\d+(?:\.\d+)*\.?\s+))/m)
    .filter(s => /^#{3,4}\s+/.test(s));
  if (sections.length < 3) {
    sections = fullText.split(/(?=^##\s+)/m).filter(s => /^##\s+/.test(s));
  }

  const NON_CASE_HEADING_RX = /^(?:sponsor|table of contents|contents|what is|what's new|quick start|how to|getting started|installation|setup|contributing|license|credits|acknowledg|resources|star history|benchmark|open-source ecosystem|browse by|visual showcase|statistics|raycast|faq|changelog|更新日志|目录|关于|赞赏|交流群|tools introduction|related)/i;
  const NON_PROMPT_CODE_RX = /^(?:\s*(?:pip install|npm |npx |yarn |pnpm |brew |curl |git clone|docker |export |import |from\s+\S+\s+import|const\s+\w+\s*=|let\s+\w+\s*=|def\s+\w+|class\s+\w+|<\?xml|<!DOCTYPE|https?:\/\/))/i;

  const seenPrompts = new Set();

  for (const section of sections) {
    const firstNewline = section.indexOf('\n');
    if (firstNewline === -1) continue;

    const headingLine = section.slice(0, firstNewline).trim();
    const sectionContent = section.slice(firstNewline + 1).trim();
    const rawHeading = headingLine.replace(/^#{2,4}\s+/, '').trim();

    if (!rawHeading || rawHeading.length < 3) continue;
    // 移除常见前缀 emoji 进行非案例章节过滤
    const headingNoEmoji = rawHeading.replace(/^[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\s]+/u, '').trim();
    if (NON_CASE_HEADING_RX.test(headingNoEmoji)) continue;

    // 清理标题前缀（如 "NB3-001 · ", "No. 1: ", "1.1. ", "Case 100: ", "(via @xxx)", "(by [@xxx](...))"）
    let cleanedTitle = headingNoEmoji
      .replace(/^(?:NB3-\d+\s*[·•:\-—]\s*|No\.\s*\d+\s*[:：]\s*|Case\s*\d+\s*[:：]\s*|\d+(?:\.\d+)*\.?\s+)/i, '')
      .replace(/\s*[\(（]\s*(?:by|via)\s+(?:\[[^\]]+\]\([^)]+\)|[^\)）]+)[\)）]\s*$/i, '')
      .trim();
    cleanedTitle = cleanTitle(cleanedTitle);
    if (!cleanedTitle || cleanedTitle.length < 2) continue;

    // 1. 提取当前章节内的所有有效图片（相对路径自动绑定当前仓库）
    const rawImages = [];
    const imgTagRx = /<img\b[^>]*>/gi;
    let m;
    while ((m = imgTagRx.exec(sectionContent)) !== null) {
      const tag = m[0];
      const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i);
      const altMatch = tag.match(/\balt=["']([^"']*)["']/i);
      if (srcMatch) {
        rawImages.push({ src: srcMatch[1], alt: altMatch ? altMatch[1] : '' });
      }
    }
    const mdImgRx = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    while ((m = mdImgRx.exec(sectionContent)) !== null) {
      rawImages.push({ src: m[2], alt: m[1] || '' });
    }

    const geminiPreferred = [];
    const outputPreferred = [];
    const normalImages = [];
    const seenUrls = new Set();

    for (const imgObj of rawImages) {
      const resolved = resolveRepoImageUrl(imgObj.src, repoInfo);
      if (!resolved || !resolved.startsWith('http') || isNoiseImageUrl(resolved) || seenUrls.has(resolved)) continue;
      seenUrls.add(resolved);

      const metaStr = `${imgObj.src} ${imgObj.alt}`;
      if (/gemini/i.test(metaStr) && !/gpt-?4o/i.test(imgObj.alt)) {
        geminiPreferred.push(resolved);
      } else if (/output|result|after|preview|生成|输出/i.test(metaStr)) {
        outputPreferred.push(resolved);
      } else if (!/gpt-?4o|awesome-gpt4o-images/i.test(metaStr)) {
        normalImages.push(resolved);
      }
    }

    const images = [...geminiPreferred, ...outputPreferred, ...normalImages].slice(0, 4);
    if (images.length === 0) continue;

    // 2. 提取当前章节内的有效 Prompt 代码块
    const prompts = [];
    const localSeen = new Set();
    const codeBlockRx = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
    while ((m = codeBlockRx.exec(sectionContent)) !== null) {
      const lang = (m[1] || '').toLowerCase();
      if (['bash', 'sh', 'shell', 'python', 'py', 'js', 'javascript', 'ts', 'typescript', 'html', 'css', 'sql', 'diff'].includes(lang)) {
        continue;
      }
      const promptText = cleanPromptText(m[2]);
      if (promptText.length < 25 || NON_PROMPT_CODE_RX.test(promptText)) continue;
      const norm = normalizePromptSimple(promptText);
      if (!localSeen.has(norm)) {
        localSeen.add(norm);
        prompts.push(promptText);
      }
    }

    // 兜底：若无代码块，尝试匹配 **Prompt:** 后的引用块或段落
    if (prompts.length === 0) {
      const labelMatch = sectionContent.match(/\*\*(?:Prompt|提示词)[^*]*\*\*\s*[:：]?\s*(?:\r?\n)+\s*(?:>\s*)?([^\n`]{30,})/i);
      if (labelMatch) {
        const promptText = cleanPromptText(labelMatch[1]);
        if (promptText.length >= 25 && !NON_PROMPT_CODE_RX.test(promptText)) {
          prompts.push(promptText);
        }
      }
    }

    if (prompts.length === 0) continue;

    const primaryNorm = normalizePromptSimple(prompts[0]);
    if (seenPrompts.has(primaryNorm)) continue;
    seenPrompts.add(primaryNorm);

    // 3. 提取简短描述作为效果说明
    const descMatch = sectionContent.match(/####\s*[^\n]*Description[^\n]*\r?\n+([^\n#<`]{15,240})/i)
      || sectionContent.match(/^\*([^\n*]{15,200})\*/m);
    const effects = descMatch
      ? [descMatch[1].replace(/\s+/g, ' ').trim()]
      : extractEffects(`${cleanedTitle}\n${sectionContent.slice(0, 500)}`).slice(0, 2);

    const category = categorizeCase(cleanedTitle, effects.join(' '), prompts);
    const tags = repoModelTag ? [repoModelTag] : undefined;

    cases.push({
      id: `case:gh_${repoInfo?.repo || 'awesome'}_${cases.length + 1}`,
      title: cleanedTitle,
      category,
      categoryName: CASE_CATEGORIES[category] || '其他',
      prompts: prompts.slice(0, 3),
      effects,
      images,
      tags,
      model: repoModel,
      sourceUrl: item.url,
      source: item.source || 'github',
      extractedAt: new Date().toISOString(),
      originalItem: item
    });
  }

  return cases;
}

// 处理ZHO仓库格式
async function extractZHOFormat(fullText, item) {
  const cases = [];
  
  // 1. 定位“（3）原创玩法 + 提示词”主体部分，排除前置的目录（1）和软件三件套（2），彻底避免目录列表与顶部的合集封面大图干扰各个案例
  const sec3Match = fullText.match(/#+\s*(?:（[0-9]+）|\d+[\.、\)]\s*)?(?:原创玩法|玩法\s*\+\s*提示词|提示词)/i);
  const bodyText = sec3Match ? fullText.substring(sec3Match.index) : fullText;
  
  // 2. 按 Markdown 二级/三级标题分割章节
  let sections = bodyText.split(/(?=^#{2,3}\s+)/m);
  if (!sections || sections.length <= 1) {
    sections = bodyText.split(/(?=^[①②③④⑤⑥⑦⑧⑨⑩0-9\uFE0F\u20E3#\s*️⃣]+[\.、\s])/m);
  }
  
  for (const section of sections) {
    if (!section.trim()) continue;
    
    // 严格按首行拆分标题与正文（绝不能用带有 /s 的跨行贪婪匹配，否则会吞掉标题下方的 <img src="https: 导致标签破损、无法识别图片）
    const firstNewlineIdx = section.indexOf('\n');
    const headingLine = firstNewlineIdx !== -1 ? section.substring(0, firstNewlineIdx).trim() : section.trim();
    const sectionContent = firstNewlineIdx !== -1 ? section.substring(firstNewlineIdx + 1).trim() : '';
    
    const rawTitle = headingLine.replace(/^#+\s*/, '').trim();
    
    // 过滤非案例的标题（如更新日志、Stars、关于我、Credits、或纯数字emoji占位符）
    if (/^(?:更新日志|Stars|关于我|About|Credits|赞赏|交流群)/i.test(rawTitle)) continue;
    if (/^[0-9\uFE0F\u20E3\s*️⃣]+$/i.test(rawTitle)) continue;
    if (rawTitle.length < 2) continue;
    
    const sectionTitle = cleanTitle(rawTitle);
    if (!sectionTitle) continue;
    
    // 3. 严格从当前章节内容提取图片（绝不跨章节或跨全文回退，杜绝把顶部大合集封面图赋给具体案例）
    const images = extractSectionImages(sectionContent);
    
    // 4. 提取当前章节的 Prompts
    let prompts = [];
    const seenPrompts = new Set();
    
    // 策略A：匹配带标签的代码块 Prompt (支持 1）变手办 Prompt: ```...``` 或 Img Prompt: ```...``` 或 提示词: ```...```)
    const codeBlockPromptRegex = /(?:(?:\d+[\)）]\s*)?(?:[^\n：:]{0,25}?\s*)?(?:Prompt|prompt|提示词|咒语|输入)\s*[：:])\s*```(?:[a-zA-Z0-9_-]*\r?\n)?([\s\S]*?)```/gi;
    let m;
    while ((m = codeBlockPromptRegex.exec(sectionContent)) !== null) {
      const pText = cleanPromptText(m[1]);
      const normalized = normalizePromptSimple(pText);
      if (pText.length >= 5 && !seenPrompts.has(normalized)) {
        prompts.push(pText);
        seenPrompts.add(normalized);
      }
    }
    
    // 策略B：如果没有显式标签的代码块，提取章节内所有规范代码块 (排除包含 github 链接的非 prompt 块)
    if (prompts.length === 0) {
      const genericCodeRegex = /```(?:[a-zA-Z0-9_-]*\r?\n)?([\s\S]*?)```/gi;
      while ((m = genericCodeRegex.exec(sectionContent)) !== null) {
        const pText = cleanPromptText(m[1]);
        const normalized = normalizePromptSimple(pText);
        if (pText.length >= 5 && !pText.includes('github.com') && !seenPrompts.has(normalized)) {
          prompts.push(pText);
          seenPrompts.add(normalized);
        }
      }
    }
    
    // 策略C：若仍无代码块，提取 Prompt 标签后的紧随文本行
    if (prompts.length === 0) {
      const looseRegex = /(?:(?:\d+[\)）]\s*)?(?:[^\n：:]{0,25}?\s*)?(?:Prompt|prompt|提示词|咒语|输入)\s*[：:])\s*([^\n]+(?:\n(?!\n|^#{1,6}|\n[0-9\uFE0F\u20E3]+)[^\n]+){0,4})/gi;
      while ((m = looseRegex.exec(sectionContent)) !== null) {
        const pText = cleanPromptText(m[1].replace(/```/g, ''));
        const normalized = normalizePromptSimple(pText);
        if (pText.length >= 5 && !seenPrompts.has(normalized)) {
          prompts.push(pText);
          seenPrompts.add(normalized);
        }
      }
    }
    
    // 策略D：回退至 extractPromptsIntelligently
    if (prompts.length === 0) {
      prompts = extractPromptsIntelligently(sectionContent);
    }

    // 策略E：回退至 extractFallbackPrompt
    if (prompts.length === 0) {
      const fallback = extractFallbackPrompt(sectionContent, sectionTitle);
      if (fallback) {
        prompts = [fallback];
      }
    }
    
    // 5. 提取效果
    const effects = extractEffects(sectionContent);
    
    // 6. 构建案例对象
    if (prompts.length > 0) {
      const category = categorizeCase(sectionTitle, sectionContent, prompts);
      cases.push({
        id: `case:${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        title: sectionTitle,
        category: category,
        categoryName: CASE_CATEGORIES[category],
        prompts: prompts.slice(0, 3), // 最多3个prompt
        effects: effects.slice(0, 3),
        images: images.slice(0, 6), // 严格属于本案例的图片，最多6张
        sourceUrl: item.url,
        source: item.source || 'github',
        extractedAt: new Date().toISOString(),
        originalItem: item
      });
    }
  }
  
  return cases;
}

// 当智能提取失败时的 Prompt 回退推断
function extractFallbackPrompt(content, sectionTitle = '') {
  // 1) 直接查找“Prompt/输入/提示词”标记后的文本段
  const labelPattern = /(Prompt|提示词|输入)[：:]+\s*([^\n`]{20,})/i;
  const labelMatch = content.match(labelPattern);
  if (labelMatch) {
    const text = labelMatch[2].trim();
    if (text.length >= 20) return text;
  }
  
  // 2) 选取包含动作词的段落作为近似 Prompt
  const paragraphs = content.split(/\n\s*\n/);
  const actionWords = /(create|make|turn|transform|generate|convert|craft|render|produce|将|把|生成|转换|制作)/i;
  for (const p of paragraphs) {
    const cleaned = p.replace(/```[\s\S]*?```/g, '').trim();
    if (cleaned.length >= 30 && actionWords.test(cleaned)) {
      // 进一步排除技术段
      if (!/(api|function|代码|TypeScript|JavaScript|React|模型|Gemini|Imagen)/i.test(cleaned)) {
        return cleaned;
      }
    }
  }
  
  // 3) 没有明显标记时，取章节前若干行组合
  const firstLines = content.split('\n').slice(0, 6).join('\n').trim();
  if (firstLines.length >= 20) return firstLines;
  
  return null;
}

// 提取章节内所有图片的函数（严格按章节边界）
function extractSectionImages(sectionContent) {
  const images = [];
  const seenUrls = new Set(); // 用于去重
  
  // 策略1: HTML img标签
  const imgPattern = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = imgPattern.exec(sectionContent)) !== null) {
    const imgUrl = match[1].trim();
    if (imgUrl && imgUrl.startsWith('http') && !seenUrls.has(imgUrl)) {
      images.push(imgUrl);
      seenUrls.add(imgUrl);
    }
  }
  
  // 策略2: Markdown图片语法
  const mdPattern = /!\[([^\]]*)\]\((https?:\/\/[^\s\)]+)\)/gi;
  while ((match = mdPattern.exec(sectionContent)) !== null) {
    const imgUrl = match[2].trim();
    if (imgUrl && !seenUrls.has(imgUrl)) {
      images.push(imgUrl);
      seenUrls.add(imgUrl);
    }
  }
  
  // 策略3: 查找GitHub图片链接及 user-attachments asset UUID (如 https://github.com/user-attachments/assets/6440b1eb-...)
  const assetPattern = /(?:^|[\s"'\(])(https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9-]+)(?:[\s"'\)]|$)/gi;
  while ((match = assetPattern.exec(sectionContent)) !== null) {
    const imgUrl = match[1].trim();
    if (!seenUrls.has(imgUrl)) {
      images.push(imgUrl);
      seenUrls.add(imgUrl);
    }
  }

  // 策略4: 查找raw.githubusercontent.com图片
  const rawImgPattern = /(?:^|[\s"'\(])(https:\/\/raw\.githubusercontent\.com\/[^\s\)"']+\.(?:jpg|jpeg|png|gif|webp|svg))/gi;
  while ((match = rawImgPattern.exec(sectionContent)) !== null) {
    const imgUrl = match[1].trim();
    if (!seenUrls.has(imgUrl)) {
      images.push(imgUrl);
      seenUrls.add(imgUrl);
    }
  }
  
  // 策略5: 查找其他常见的图片URL模式
  const otherImgPattern = /(?:^|[\s"'\(])(https?:\/\/[^\s\)"']+\.(?:jpg|jpeg|png|gif|webp|svg))/gi;
  while ((match = otherImgPattern.exec(sectionContent)) !== null) {
    const imgUrl = match[1].trim();
    if (!seenUrls.has(imgUrl)) {
      images.push(imgUrl);
      seenUrls.add(imgUrl);
    }
  }
  
  return images;
}

// 处理PicoTrex仓库格式
function extractPicoTrexFormat(fullText, item) {
  const cases = [];
  
  // 按案例分割内容 - 兼容各种格式变体：### 例 1:、### 例69：、### 例70： 等
  const sections = fullText.split(/(?=^###\s*例\s*\d+\s*[:：])/m);
  
  for (const section of sections) {
    const trimmedSection = section.trim();
    if (!trimmedSection) continue;
    
    // 提取案例标题 - 匹配 ### 例 X: [标题](链接)（by 作者）或 ### 例X：[标题](链接)
    const firstNewline = trimmedSection.indexOf('\n');
    const headingLine = firstNewline !== -1 ? trimmedSection.slice(0, firstNewline).trim() : trimmedSection;
    const sectionContent = firstNewline !== -1 ? trimmedSection.slice(firstNewline + 1).trim() : '';
    
    const titleMatch = headingLine.match(/^###\s*例\s*(\d+)\s*[:：]\s*(.*?)(?:[\(（]\s*by\b.*)?$/i);
    if (!titleMatch) continue;
    
    const caseNum = titleMatch[1];
    let sectionTitle = titleMatch[2].trim();
    if (!sectionTitle) {
      sectionTitle = headingLine.replace(/^###\s*/, '').trim();
    }
    
    // 严格提取当前章节内的所有图片，并确保输出图（output）排在第一位（作为封面）
    const rawImages = [];
    const seenUrls = new Set();
    
    const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
    let match;
    while ((match = imgRegex.exec(sectionContent)) !== null) {
      rawImages.push({ src: match[1].trim(), full: match[0] });
    }
    
    const mdRegex = /!\[([^\]]*)\]\(([^)]+)\)/gi;
    while ((match = mdRegex.exec(sectionContent)) !== null) {
      rawImages.push({ src: match[2].trim(), full: match[1] });
    }
    
    // 区分 output 与 input
    const outputImages = [];
    const otherImages = [];
    
    for (const imgItem of rawImages) {
      let url = imgItem.src;
      if (url.startsWith('images/')) {
        url = `https://raw.githubusercontent.com/PicoTrex/Awesome-Nano-Banana-images/main/${url}`;
      }
      if (!url.startsWith('http') || seenUrls.has(url)) continue;
      seenUrls.add(url);
      
      const isOutput = /output|输出|结果|case\./i.test(imgItem.src) || /输出|结果/i.test(imgItem.full);
      if (isOutput) {
        outputImages.push(url);
      } else {
        otherImages.push(url);
      }
    }
    
    const sortedImages = [...outputImages, ...otherImages];
    
    // 提取 prompt
    const prompts = [];
    const seenPrompts = new Set();
    
    const promptPattern = /```(?:[a-zA-Z0-9_-]*\r?\n)?([\s\S]*?)```/gi;
    while ((match = promptPattern.exec(sectionContent)) !== null) {
      const promptText = match[1].trim();
      if (promptText.length >= 5 && !promptText.includes('输入:') && !promptText.includes('输出:')) {
        if (!seenPrompts.has(promptText)) {
          prompts.push(promptText);
          seenPrompts.add(promptText);
        }
      }
    }
    
    // 如果没有代码块，检查 **提示词:** 后的文本
    if (prompts.length === 0) {
      const promptLabelMatch = sectionContent.match(/\*\*(?:提示词|Prompt)[：:]\*\*\s*([^\n]+(?:\n[^\n#]+)*)/i);
      if (promptLabelMatch) {
        const p = promptLabelMatch[1].trim();
        if (p.length >= 5) {
          prompts.push(p);
        }
      }
    }
    
    if (prompts.length === 0 && sortedImages.length === 0) continue;
    
    const category = categorizeCase(sectionTitle, sectionContent, prompts);
    const effects = extractEffects(sectionContent);
    const finalTitle = cleanTitle(sectionTitle);
    
    const promptList = prompts.length > 0 ? prompts : [''];
    promptList.forEach((promptText, idx) => {
      const caseTitle = promptList.length > 1 ? `${finalTitle} - 示例 ${idx + 1}` : finalTitle;
      cases.push({
        id: `case:picotrex_${caseNum}_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 6)}`,
        title: caseTitle,
        category: category,
        categoryName: CASE_CATEGORIES[category],
        prompts: promptText ? [promptText] : [],
        effects: effects,
        images: sortedImages,
        sourceUrl: item.url,
        source: item.source || 'github',
        extractedAt: new Date().toISOString(),
        originalItem: item
      });
    });
  }
  
  return cases;
}

// 处理Super-Maker-AI仓库格式
function extractSuperMakerFormat(fullText, item) {
  const cases = [];
  
  // 按案例分割内容
  const sections = fullText.split(/(?=Case \d+:)/);
  
  for (const section of sections) {
    if (!section.trim()) continue;
    
    // 提取案例标题
    const trimmedSection = section.trimStart();
    const titleMatch = trimmedSection.match(/^(Case \d+:[^(]+)(\(by[^)]+\))?(.*)/s);
    if (!titleMatch) continue;
    
    let sectionTitle = titleMatch[1].trim();
    const sectionContent = titleMatch[3];
    
    // 保持原始标题，不在单个文章内部进行重复检测
    // 真正的去重应该在全局级别基于prompt内容进行
    
    // 在章节内容中查找prompt
    const promptPattern = /```yaml\s*([^`]+?)\s*```/gis;
    let promptMatch;
    
    while ((promptMatch = promptPattern.exec(sectionContent)) !== null) {
      const promptText = promptMatch[1].trim();
      
      if (promptText.length > 20) {
        const category = categorizeCase(sectionTitle, sectionContent, [promptText]);
        const effects = extractEffects(sectionContent);
        const images = extractImages(sectionContent, sectionTitle, sectionContent);
        
        cases.push({
          id: `case:${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          title: cleanTitle(sectionTitle),
          category: category,
          categoryName: CASE_CATEGORIES[category],
          prompts: [promptText],
          effects: effects,
          images: images,
          sourceUrl: item.url,
          source: item.source || 'github',
          extractedAt: new Date().toISOString(),
          originalItem: item
        });
      }
    }
  }
  
  return cases;
}

// 新增：从单个文章中提取多个案例
export async function extractMultipleCasesFromArticle(item) {
  const { title, description, url } = item;
  
  // 如果是GitHub README，使用专门的处理函数
  if (item.type === 'readme' || url.includes('github.com') || title.includes('README')) {
    return await extractCasesFromGitHubReadme(item);
  }
  
  // 其他文章使用原来的逻辑
  const fullText = `${title} ${description}`;
  const cases = [];
  
  // 提取所有prompt
  const prompts = extractPrompts(fullText);
  
  // 如果找到了多个prompt，为每个prompt创建一个案例
  if (prompts.length > 1) {
    prompts.forEach((prompt, index) => {
      const effects = extractEffects(fullText);
      const images = extractImages(fullText, title, description);
      const category = categorizeCase(title, description, [prompt]);
      
      // 为每个prompt生成一个独特的标题
      let caseTitle = cleanTitle(title);
      if (prompt.includes('Bollywood') || prompt.includes('1970s')) {
        caseTitle = `${cleanTitle(title)} - 宝莱坞复古风格`;
      } else if (prompt.includes('studio') || prompt.includes('portrait')) {
        caseTitle = `${cleanTitle(title)} - 工作室肖像`;
      } else if (prompt.includes('vintage') || prompt.includes('retro')) {
        caseTitle = `${cleanTitle(title)} - 复古风格`;
      } else if (prompt.includes('figurine') || prompt.includes('3D')) {
        caseTitle = `${cleanTitle(title)} - 3D手办制作`;
      }
      
      cases.push({
        id: `case:${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
        title: caseTitle,
        category: category,
        categoryName: CASE_CATEGORIES[category],
        prompts: [prompt],
        effects: effects,
        images: images,
        sourceUrl: url,
        source: item.source || 'web',
        extractedAt: new Date().toISOString(),
        originalItem: item
      });
    });
  } else if (prompts.length === 1) {
    // 只有一个prompt，使用原来的逻辑
    const caseData = extractCaseFromContent(item);
    cases.push(caseData);
  }
  
  return normalizeCaseItems(cases, item);
}

export async function processItemsForCases(items) {
  const cases = [];
  
  for (const item of items) {
    try {
      // 跳过 GitHub Issue/PR 及 Google 跳转链接等噪声条目，避免误提取低质无图条目
      if (item.type === 'issue' || item.type === 'pull') continue;
      if (item.url && /(?:google\.com\/goto|github\.com\/[^\/]+\/[^\/]+\/(?:issues|pull)\/)/i.test(item.url)) continue;
      // 跳过搜索摘要级别的裸网页条目（无完整内容且无图片），由专用 Adaptor 或 LLM 全文拉取负责
      if (item.source === 'web' && !item.fullContent && (item.description || '').length < 600) continue;

      // 使用新的多案例提取功能
      const extractedCases = await extractMultipleCasesFromArticle(item);
      
      // 验证每个提取的案例
      if (Array.isArray(extractedCases)) {
        extractedCases.forEach(caseData => {
          if (caseData.prompts.length > 0) {
            // 进一步验证prompt的质量（同时支持英文与中文 Prompt，不再误杀新一代模型名）
            const hasValidPrompts = caseData.prompts.some(prompt => {
              const promptText = typeof prompt === 'string' ? prompt : prompt.text || '';
              // 检查是否包含具体的操作指令（中英文）
              const hasAction = /(create|make|turn|transform|generate|edit|change|convert|craft|render|design|replace|apply|add|remove|upscale|decompose|生成|制作|转换|替换|设计|绘制|创建|消除|修改|合成|渲染|把|将)/i.test(promptText);
              // 检查是否包含具体的目标对象（中英文）
              const hasTarget = /(figurine|character|scene|style|clothing|outfit|person|image|photo|picture|3d|portrait|poster|sticker|logo|product|sprite|layer|svg|mask|landscape|bollywood|retro|vintage|手办|人物|角色|场景|风格|服装|海报|贴纸|图片|照片|产品|插画|图层|蒙版|背景)/i.test(promptText);
              // 检查长度是否足够描述性
              const isDescriptive = promptText.length >= 25;
              
              // 仅排除明显的代码或纯技术文档片段，不再误杀包含 gemini-3 / model 的合法提示词
              const isNotTechnical = !/(?:^\s*(?:import |from\s+\S+\s+import|const |let |var |function\s+\w+|pip install|npm install|curl )|built on|typescript|javascript|react component)/i.test(promptText);
              
              // 检查是否像真正的用户prompt（中英文自然语言均可）
              const isNaturalLanguage = /(?:[\u4e00-\u9fff]{6,}|\b(?:a|an|the|with|in|on|of|beautiful|stunning|cute|detailed|realistic|photorealistic|cinematic|studio|vintage|retro|transparent|editorial|minimalist)\b)/i.test(promptText);
              
              return hasAction && hasTarget && isDescriptive && isNotTechnical && isNaturalLanguage;
            });
            
            if (hasValidPrompts) {
              cases.push(caseData);
            }
          }
        });
      }
    } catch (error) {
      console.error(`处理项目失败: ${item.title}`, error);
    }
  }
  
  return cases;
}
