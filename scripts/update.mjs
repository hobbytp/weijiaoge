// scripts/update.mjs
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractCasesFromImportantArticles } from '../fetchers/article-extractor.mjs';
import { CASE_CATEGORIES, extractCaseFromContent, processItemsForCases, sanitizeEffects } from '../fetchers/case-extractor.mjs';
import { fetchFromGitHub } from '../fetchers/github.mjs';
import { extractIntelligently, getExtractionStats } from '../fetchers/hybrid-extractor.mjs';
import { SimpleCacheManager } from '../fetchers/simple-cache-manager.mjs';
import { fetchFromWeb } from '../fetchers/web.mjs';
import { SmartDiscoveryExtractor } from '../fetchers/smart-discovery.mjs';
import { getAdaptor } from '../fetchers/adaptors/registry.mjs';
import { GenericAdaptor } from '../fetchers/adaptors/generic.mjs';
import { cleanPromptText } from '../fetchers/text-utils.mjs';

// 常量定义
const DEFAULT_CATEGORY = 'other';
const DEFAULT_CATEGORY_NAME = '其他';
const DEFAULT_TITLE = '未命名案例';
const TITLE_MAX_LENGTH = 50;

// 前端展示的类型白名单（pull/issue 前端不展示，不需要输出）
const FRONTEND_TYPES = new Set(['repo', 'readme', 'article']);
// 前端描述最大长度（readme 类型的 description 可能是完整全文，需要截断）
const FRONTEND_DESC_MAX_LENGTH = 300;

/**
 * 判断 URL 是否为明显的噪声来源（Google 重定向跳转、GitHub Issue/PR 讨论帖等）
 */
export function isNoiseSourceUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /(?:google\.com\/goto|github\.com\/[^\/]+\/[^\/]+\/(?:issues|pull)\/)/i.test(url);
}

/**
 * 创建带有分类信息的案例对象
 * @param {Object} result - 提取结果
 * @param {string} source - 数据源 ('github' 或 'web')
 * @returns {Object} 带有分类信息的案例对象
 */
function createCaseWithCategory(result, source) {
  const category = result.result.category || result.result.categories?.[0] || DEFAULT_CATEGORY;
  const title = result.result.title ||
    result.result.prompts?.[0]?.text?.substring(0, TITLE_MAX_LENGTH) + '...' ||
    DEFAULT_TITLE;

  return {
    ...result.result,
    category: category,
    categoryName: CASE_CATEGORIES[category] || DEFAULT_CATEGORY_NAME,
    title: title,
    source: source,
    extractor: result.extractor,
    confidence: result.confidence
  };
}

function createCaseFromNormalizedCase(caseItem, result, source, item) {
  const category = caseItem.category || result.result?.category || result.result?.categories?.[0] || DEFAULT_CATEGORY;
  const title = caseItem.title || caseItem.prompts?.[0]?.text?.substring(0, TITLE_MAX_LENGTH) + '...' || DEFAULT_TITLE;
  const sourceUrl = caseItem.sourceUrl || item?.url || item?.id || caseItem.url || '';

  return {
    ...caseItem,
    category,
    categoryName: CASE_CATEGORIES[category] || DEFAULT_CATEGORY_NAME,
    title,
    source: source,
    sourceUrl,
    extractor: caseItem.extractor || result.extractor,
    confidence: caseItem.confidence ?? result.confidence
  };
}

/**
 * 批量高效处理页面项目（优先专用站点 Adaptor -> 过滤噪声 -> 全文拉取 + 启发式初筛 + LLM 批量扫描 -> 通用兜底）
 */
async function processItemsBatch(items, source, processedCases, skippedPages, cacheManager) {
  const smartDiscovery = new SmartDiscoveryExtractor();
  const llmQueue = [];

  for (const item of items) {
    if (!item.description && !item.title) continue;

    // 跳过 GitHub README（由 extractCasesFromImportantArticles 走高精度 README 提取器处理）
    if (item.source === 'github' && item.type === 'readme') continue;
    // 跳过 GitHub Issue / PR / 裸仓库简介（无完整案例内容，容易产出噪声）
    if (item.source === 'github' && (item.type === 'issue' || item.type === 'pull' || item.type === 'repo')) continue;
    // 跳过噪声跳转链接
    if (isNoiseSourceUrl(item.url)) continue;

    const pageId = item.url || item.id;
    const adaptor = getAdaptor(item.url || '');
    const hasDedicatedAdaptor = !(adaptor instanceof GenericAdaptor);

    // 1. 最高优先级：站点专用 Adaptor（Google Blog / PromptHero / BananaPrompts 等）
    // 专用适配器零 LLM 消耗且结构化精准度最高，优先拉取完整页面并直接提取，不受旧摘要截胡或 0 案例缓存阻塞
    if (hasDedicatedAdaptor) {
      console.log(`🔌 [Adaptor] 使用专用站点适配器 (${adaptor.constructor.name}): ${item.title}`);
      try {
        const fullContent = await smartDiscovery.ensureFullContent(item.url, item.description);
        const adaptorCases = await adaptor.extract(fullContent, item.url, item);
        if (adaptorCases && adaptorCases.length > 0) {
          console.log(`✅ [${adaptor.constructor.name}] 从 "${item.title}" 成功提取 ${adaptorCases.length} 个案例`);
          for (const c of adaptorCases) {
            processedCases.push(createCaseFromNormalizedCase(c, { extractor: adaptor.constructor.name, confidence: c.confidence ?? 0.9 }, source, item));
          }
          cacheManager.updateCache(pageId, item.description || item.url, adaptorCases.length);
          continue;
        }
      } catch (err) {
        console.warn(`专用适配器提取失败 (${item.url}): ${err.message}`);
      }
    }

    // 2. 缓存判断（仅对非专用适配器的通用网页生效，避免重复调用 LLM）
    const shouldProcess = cacheManager.shouldProcess(
      pageId,
      item.description || '',
      item.caseCount || 0
    );

    if (!shouldProcess.shouldProcess) {
      console.log(`⏭️ 跳过页面: ${item.title} (${shouldProcess.reason})`);
      skippedPages.push(item.title);
      continue;
    }

    console.log(`🔄 检查页面: ${item.title} (${shouldProcess.reason})`);

    // 3. 准备清洗降噪文本（cleanHtmlToText 已保留 [IMAGE: url] 标记），进行严格双维度初筛
    const fullContent = await smartDiscovery.ensureFullContent(item.url, item.description);
    const cleanText = smartDiscovery.cleanHtmlToText(fullContent);

    // 4. 若页面自带明确配图与 Prompt，本地规则快速命中（仅接受同时具备图片与有效 Prompt 的页面，杜绝纯摘要垃圾）
    try {
      const tradResult = extractCaseFromContent({ ...item, description: fullContent });
      const hasPrompts = Array.isArray(tradResult?.prompts) && tradResult.prompts.length > 0;
      const hasImages = Array.isArray(tradResult?.images) && tradResult.images.length > 0;
      if (hasPrompts && hasImages) {
        console.log(`⚡ [Traditional] 本地规则命中（带配图）: ${item.title} (${tradResult.prompts.length} 个 Prompt, ${tradResult.images.length} 张图)`);
        const caseWithCategory = createCaseWithCategory({
          result: tradResult,
          extractor: 'traditional',
          confidence: 0.8
        }, source);
        processedCases.push(caseWithCategory);
        cacheManager.updateCache(pageId, item.description || '', 1);
        continue;
      }
    } catch {
      // 忽略本地提取异常，继续后续流程
    }

    // 5. 严格启发式初筛：是否具备生图特征及 Prompt 案例价值
    const isCandidate = smartDiscovery.isCandidateForLLM(cleanText);

    if (isCandidate && smartDiscovery.llmScanner.isAvailable) {
      llmQueue.push({
        id: pageId,
        url: item.url || item.id,
        title: item.title,
        content: cleanText,
        item,
        source
      });
    } else {
      if (!isCandidate) {
        console.log(`⏭️ [Heuristic Filter] 初筛排除（非生图/Prompt页面，节省大模型额度）: ${item.title}`);
      }
      try {
        const genericCases = await adaptor.extract(cleanText, item.url, item);
        const validCases = (Array.isArray(genericCases) ? genericCases : [])
          .filter(c => Array.isArray(c.prompts) && c.prompts.length > 0 && Array.isArray(c.images) && c.images.length > 0);
        for (const c of validCases) {
          processedCases.push(createCaseFromNormalizedCase(c, { extractor: 'generic', confidence: 0.55 }, source, item));
        }
        cacheManager.updateCache(pageId, item.description || '', validCases.length);
      } catch {
        cacheManager.updateCache(pageId, item.description || '', 0);
      }
    }
  }

  // 第二阶段：LLM 批量打包扫描 (每批 3 个网页合并打包为 1 次请求)
  if (llmQueue.length > 0) {
    const BATCH_SIZE = 3;
    console.log(`\n🚀 [LLM Batch Queue] 共有 ${llmQueue.length} 个候选网页进入批量打包队列（每批 ${BATCH_SIZE} 个）...`);

    for (let i = 0; i < llmQueue.length; i += BATCH_SIZE) {
      const batch = llmQueue.slice(i, i + BATCH_SIZE);
      const batchNum = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(llmQueue.length / BATCH_SIZE);

      console.log(`📦 正在处理批次 ${batchNum}/${totalBatches} (${batch.map(b => b.title).join(' | ')})`);

      try {
        const batchResults = await smartDiscovery.llmScanner.scanBatch(batch.map(b => ({
          id: b.id,
          url: b.url,
          title: b.title,
          content: b.content
        })));

        for (const queued of batch) {
          const cases = batchResults[queued.id] || [];
          if (cases.length > 0) {
            console.log(`✅ [LLM Batch] ${queued.title} 成功提取 ${cases.length} 个案例`);
            for (const c of cases) {
              processedCases.push(createCaseFromNormalizedCase(c, { extractor: 'llm-batch', confidence: 0.9 }, queued.source, queued.item));
            }
            cacheManager.updateCache(queued.id, queued.item.description || '', cases.length);
          } else {
            console.log(`ℹ️ [LLM Batch] ${queued.title} 未提取到有效案例`);
            cacheManager.updateCache(queued.id, queued.item.description || '', 0);
          }
        }
      } catch (err) {
        console.error(`❌ 批次 ${batchNum} 处理失败: ${err.message}`);
        for (const queued of batch) {
          cacheManager.updateCache(queued.id, queued.item.description || '', 0);
        }
      }
    }
  }
}

/**
 * 归一化来源标识，用于按来源增量保留（防止个别站点临时波动导致已提取的高质量图文案例被清零）
 */
function getSourceGroupKey(sourceUrl) {
  if (!sourceUrl || typeof sourceUrl !== 'string') return '';
  try {
    const u = new URL(sourceUrl);
    if (u.hostname.includes('prompthero.com')) return 'prompthero.com';
    if (u.hostname.includes('bananaprompts.org')) return 'bananaprompts.org';
    return `${u.origin}${u.pathname}`;
  } catch {
    return sourceUrl.split('#')[0];
  }
}

/**
 * 增量保留旧版 cases.json 中的高质有图案例（仅针对本轮未成功刷新的来源，避免 CI 单次波动清空站点数据）
 */
export function mergePreservedCases(freshCases, oldCases) {
  if (!Array.isArray(oldCases) || oldCases.length === 0) return freshCases;

  const refreshedGroups = new Set(
    freshCases.map(c => getSourceGroupKey(c.sourceUrl || c.url || '')).filter(Boolean)
  );

  const preserved = oldCases.filter(c => {
    const url = c.sourceUrl || c.url || '';
    if (!url || isNoiseSourceUrl(url)) return false;
    // 仅保留具备有效配图与提示词的高质量历史案例
    const hasImages = Array.isArray(c.images) && c.images.length > 0;
    const hasPrompts = (Array.isArray(c.prompts) && c.prompts.length > 0) || (typeof c.prompt === 'string' && c.prompt.trim().length > 0);
    if (!hasImages || !hasPrompts) return false;
    if (c.curated) return true;

    const groupKey = getSourceGroupKey(url);
    return !refreshedGroups.has(groupKey);
  });

  if (preserved.length > 0) {
    console.log(`🛡️ 增量保留 ${preserved.length} 个本轮未刷新来源的历史高质量有图案例`);
  }

  return [...freshCases, ...preserved];
}

function getPromptFingerprint(caseItem) {
  const firstPrompt = caseItem.prompts && caseItem.prompts.length > 0
    ? (typeof caseItem.prompts[0] === 'string' ? caseItem.prompts[0] : caseItem.prompts[0].text || '')
    : (typeof caseItem.prompt === 'string' ? caseItem.prompt : '');
  return firstPrompt
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff]+/g, ' ')
    .trim()
    .substring(0, 120);
}

function scoreCaseQuality(c) {
  let s = 0;
  if (c.curated) s += 500;
  if (Array.isArray(c.images) && c.images.length > 0) s += 100 + Math.min(c.images.length, 5) * 5;
  if (Array.isArray(c.tags) && c.tags.length > 0) s += 15;
  if (c.model) s += 10;
  if (c.extractor && c.extractor !== 'traditional') s += 20;
  s += (c.confidence || 0.5) * 10;
  return s;
}

/**
 * 智能去重函数（同源去重 + 跨源长 Prompt 指纹去重，优先保留带配图与高置信度版本）
 * @param {Array} cases - 案例数组
 * @returns {Array} 去重后的案例数组
 */
export function deduplicateCases(cases) {
  // 按质量降序排列，确保高质量带图版本优先胜出
  const ordered = [...cases].sort((a, b) => scoreCaseQuality(b) - scoreCaseQuality(a));
  const seenKeys = new Set();
  const seenPrompts = new Set();
  const deduplicated = [];

  for (const caseItem of ordered) {
    const sourceKey = caseItem.sourceUrl
      || (caseItem.originalItem && (caseItem.originalItem.url || caseItem.originalItem.sourceUrl))
      || caseItem.url
      || caseItem.id
      || '';

    // 过滤明显噪声条目
    if (isNoiseSourceUrl(sourceKey)) continue;

    const cleanTitle = (caseItem.title || '')
      .replace(/^[\d\s\-\u{1F300}-\u{1F9FF}]+/u, '')
      .replace(/\(Duplicate\)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    const promptFp = getPromptFingerprint(caseItem);

    const effectSnippet = Array.isArray(caseItem.effects)
      ? caseItem.effects.join(' ')
          .replace(/[^\w\s\u4e00-\u9fff]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .substring(0, 100)
          .toLowerCase()
      : '';

    const identifier = `${sourceKey}|${cleanTitle}|${promptFp || effectSnippet}`;

    // 同一长 Prompt 在不同提取通道中重复出现时仅保留高质量版本
    if (seenKeys.has(identifier) || (promptFp.length >= 45 && seenPrompts.has(promptFp))) {
      continue;
    }

    seenKeys.add(identifier);
    if (promptFp.length >= 45) {
      seenPrompts.add(promptFp);
    }
    deduplicated.push(caseItem);
  }

  return deduplicated;
}

// 加载.env文件
dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'public');
const outFile = path.join(outDir, 'data.json');
const casesFile = path.join(outDir, 'cases.json');
const curatedCasesFile = path.join(outDir, 'curated-cases.json');

/**
 * 加载编辑手工核验并维护的精选案例（public/curated-cases.json），确保 CI 自动更新时始终保留
 */
export function loadCuratedCases(filePath = curatedCasesFile) {
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const list = Array.isArray(raw) ? raw : (raw.cases || []);
    return list
      .filter(c => c && typeof c === 'object')
      .map(c => {
        const category = c.category || DEFAULT_CATEGORY;
        return {
          ...c,
          curated: true,
          category,
          categoryName: c.categoryName || CASE_CATEGORIES[category] || DEFAULT_CATEGORY_NAME,
          source: c.source || 'curated',
          extractor: c.extractor || 'CuratedEditorial',
          confidence: c.confidence ?? 0.99
        };
      });
  } catch (err) {
    console.warn(`⚠️ 读取精选案例文件失败 (${filePath}): ${err.message}`);
    return [];
  }
}

/**
 * 统一精简与清洗案例数据：剥离前端不用字段，清理 Prompt 前缀与污染的效果描述
 */
export function slimAndSanitizeCases(cases) {
  return cases
    .map(({ originalItem, id, extractedAt, ...rest }) => {
      if (Array.isArray(rest.prompts)) {
        rest.prompts = rest.prompts.map(p => {
          const raw = typeof p === 'string' ? p : p.text || '';
          const text = cleanPromptText(raw);
          return typeof p === 'string' ? { text } : { ...p, text };
        }).filter(p => p.text);
      } else if (typeof rest.prompt === 'string') {
        const cleaned = cleanPromptText(rest.prompt);
        rest.prompts = cleaned ? [{ text: cleaned }] : [];
      }
      rest.effects = sanitizeEffects(rest.effects);
      const srcUrl = rest.sourceUrl || '';
      const isPicoTrex = srcUrl.includes('Awesome-Nano-Banana-images');
      rest.images = Array.isArray(rest.images)
        ? rest.images.filter(img => {
            if (typeof img !== 'string' || !img.trim()) return false;
            if (!isPicoTrex && img.includes('PicoTrex/Awesome-Nano-Banana-images')) return false;
            return true;
          })
        : [];
      return rest;
    })
    .filter(c => Array.isArray(c.prompts) && c.prompts.length > 0);
}

function dedupe(items) {
  const seen = new Map();
  for (const it of items) {
    const key = it.url || it.id;
    if (!seen.has(key)) seen.set(key, it);
  }
  return Array.from(seen.values());
}

function score(it) {
  const stars = it.stars || 0;
  const updated = it.updatedAt ? new Date(it.updatedAt).getTime() : 0;
  const recency = updated ? (Date.now() - updated) : Infinity;
  const recencyScore = updated ? Math.max(0, 1_000_000_000 - recency / 10_000) : 0;
  return stars * 1000 + recencyScore;
}

function sortItems(items) {
  return items.sort((a, b) => score(b) - score(a));
}

function mergeOld(oldItems, newItems) {
  const byUrl = new Map();
  for (const it of oldItems) byUrl.set(it.url || it.id, it);
  for (const it of newItems) byUrl.set(it.url || it.id, it);
  return Array.from(byUrl.values());
}

async function main() {
  console.log('🚀 开始智能更新流程...');

  // 初始化缓存管理器
  const cacheManager = new SimpleCacheManager();

  const [gh, web] = await Promise.all([
    fetchFromGitHub().catch(e => {
      console.error('GitHub fetch failed:', e.message);
      return [];
    }),
    fetchFromWeb().catch(e => {
      console.error('Web fetch failed:', e.message);
      return [];
    })
  ]);

  let items = dedupe([...gh, ...web]);

  // 读取旧数据，以保留可能的手动补充或暂时下线源
  let old = [];
  if (fs.existsSync(outFile)) {
    try {
      const json = JSON.parse(fs.readFileSync(outFile, 'utf-8'));
      old = json.items || [];
    } catch {}
  }

  let oldCases = [];
  if (fs.existsSync(casesFile)) {
    try {
      const json = JSON.parse(fs.readFileSync(casesFile, 'utf-8'));
      oldCases = json.cases || [];
    } catch {}
  }

  items = mergeOld(old, items);
  items = sortItems(items);

  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  // 保存完整数据至 .cache/（用于本地调试备份，不污染 public/ 目录与 git）
  const cacheDir = path.join(root, '.cache');
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
  const fullPayload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    total: items.length,
    items
  };
  fs.writeFileSync(path.join(cacheDir, 'data-full.json'), JSON.stringify(fullPayload), 'utf-8');

  // 保存精简数据（供前端使用：过滤 pull/issue，剥离未使用字段，截断长描述）
  const frontendItems = items
    .filter(it => FRONTEND_TYPES.has(it.type))
    .map(({ id, createdAt, tags, fullContent, ...rest }) => {
      if (rest.description && rest.description.length > FRONTEND_DESC_MAX_LENGTH) {
        rest.description = rest.description.substring(0, FRONTEND_DESC_MAX_LENGTH);
      }
      return rest;
    });
  const payload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    total: frontendItems.length,
    items: frontendItems
  };
  fs.writeFileSync(outFile, JSON.stringify(payload), 'utf-8');
  console.log(`Wrote ${frontendItems.length} items to ${path.relative(root, outFile)} (slim, for frontend, filtered from ${items.length})`);

  // 智能处理每个页面
  console.log('🧠 开始智能处理页面...');
  const processedCases = [];
  const skippedPages = [];

  // 处理 Web 数据（包含固定精选官方博客、垂直画廊与搜索引擎结果）
  console.log('📥 处理Web数据...');
  await processItemsBatch(web, 'web', processedCases, skippedPages, cacheManager);

  // 处理 GitHub 非 README 数据
  console.log('📥 处理GitHub数据...');
  await processItemsBatch(gh, 'github', processedCases, skippedPages, cacheManager);

  // 从重要文章和全部 GitHub README 中提取详细案例
  console.log('📚 从重要文章与开源 README 中提取详细案例...');
  const importantCases = await extractCasesFromImportantArticles(items);

  // 传统提取器处理（补充其他高质量页面）
  console.log('🔍 使用传统提取器提取使用案例...');
  const generalItems = items.filter(it => it.type !== 'readme');
  const cases = await processItemsForCases(generalItems);

  // 合并编辑精选案例、本轮全部新案例，并增量保留未刷新来源的历史高质量案例
  const curatedCases = loadCuratedCases();
  if (curatedCases.length > 0) {
    console.log(`✨ 已加载 ${curatedCases.length} 个编辑精选案例 (${path.relative(root, curatedCasesFile)})`);
  }
  const freshCases = [...curatedCases, ...processedCases, ...importantCases, ...cases];
  const mergedCases = mergePreservedCases(freshCases, oldCases);

  // 智能去重
  console.log('🔄 开始智能去重...');
  const deduplicatedCases = deduplicateCases(mergedCases);
  console.log(`📊 去重前: ${mergedCases.length} 个案例，去重后: ${deduplicatedCases.length} 个案例，去除了 ${mergedCases.length - deduplicatedCases.length} 个重复或噪声案例`);

  // 精简案例数据：剥离前端不使用的 originalItem、id、extractedAt，并规范清理 prompt 与 effects
  const slimCases = slimAndSanitizeCases(deduplicatedCases);

  const casesPayload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    total: slimCases.length,
    categories: Object.keys(slimCases.reduce((acc, c) => {
      acc[c.category] = (acc[c.category] || 0) + 1;
      return acc;
    }, {})),
    cases: slimCases
  };

  fs.writeFileSync(casesFile, JSON.stringify(casesPayload), 'utf-8');
  console.log(`📝 Wrote ${slimCases.length} cases to ${path.relative(root, casesFile)} (${processedCases.length} from adaptors/smart + ${importantCases.length} from READMEs/important + ${cases.length} from general)`);

  // 保存缓存
  cacheManager.saveCache();

  // 显示缓存统计信息
  const cacheStats = cacheManager.getStats();
  console.log('\n📊 缓存统计信息:');
  console.log(`   总页面数: ${cacheStats.totalPages}`);
  console.log(`   已处理页面: ${cacheStats.processedPages}`);
  console.log(`   跳过页面: ${cacheStats.skippedPages}`);
  console.log(`   节省API调用: ${cacheStats.savedAPI}`);
  console.log(`   缓存大小: ${cacheStats.cacheFileSize} 字节`);

  // 显示提取统计信息
  const stats = getExtractionStats();
  console.log('\n📊 提取统计信息:');
  console.log(`   总处理数: ${stats.total}`);
  if (stats.total > 0) {
    console.log(`   成功率: ${((stats.success / stats.total) * 100).toFixed(1)}%`);
    console.log(`   平均耗时: ${stats.averageTime.toFixed(0)}ms`);
  }
}

// 仅在直接作为主入口执行时运行 main()，方便单元测试导入辅助函数
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
