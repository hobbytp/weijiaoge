// scripts/sync-curated-cases.mjs
// 将 public/curated-cases.json 注入 public/cases.json，并同步执行 effects 清洗、无图重复项清理与去重
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deduplicateCases, loadCuratedCases, slimAndSanitizeCases } from './update.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const casesFile = path.join(root, 'public', 'cases.json');

const existingPayload = JSON.parse(fs.readFileSync(casesFile, 'utf-8'));
const existingCases = (existingPayload.cases || []).filter(c => {
  // 清理历史遗留的同源无图重复条目（保留全部有图高质量案例）
  if (!Array.isArray(c.images) || c.images.length === 0) return false;
  return true;
});

const curatedCases = loadCuratedCases();
// 移除旧版同标题/同源的 curated 记录，由 curated-cases.json 作为唯一真相源覆盖
const nonCuratedExisting = existingCases.filter(c => !c.curated);
const combined = [...curatedCases, ...nonCuratedExisting];
const deduped = deduplicateCases(combined);
const slimCases = slimAndSanitizeCases(deduped).filter(c => Array.isArray(c.images) && c.images.length > 0);

// 保持 curated 案例按 curated-cases.json 的编辑顺序排在最前
const curatedOrder = new Map(curatedCases.map((c, idx) => [c.title, idx]));
slimCases.sort((a, b) => {
  const aCur = a.curated ? 0 : 1;
  const bCur = b.curated ? 0 : 1;
  if (aCur !== bCur) return aCur - bCur;
  if (a.curated && b.curated) {
    return (curatedOrder.get(a.title) ?? 999) - (curatedOrder.get(b.title) ?? 999);
  }
  return 0;
});

const outputPayload = {
  version: existingPayload.version || 1,
  generatedAt: new Date().toISOString(),
  total: slimCases.length,
  categories: Object.keys(slimCases.reduce((acc, c) => {
    acc[c.category] = (acc[c.category] || 0) + 1;
    return acc;
  }, {})),
  cases: slimCases
};

const beforeSize = fs.statSync(casesFile).size;
fs.writeFileSync(casesFile, JSON.stringify(outputPayload), 'utf-8');
const afterSize = fs.statSync(casesFile).size;

const totalEffects = slimCases.reduce((sum, c) => sum + (c.effects?.length || 0), 0);
const curatedCount = slimCases.filter(c => c.curated).length;
console.log(`✅ 同步完成: ${existingPayload.cases.length} -> ${slimCases.length} 个案例 (精选 ${curatedCount} 个, 全部有配图)`);
console.log(`📦 文件体积: ${(beforeSize / 1024 / 1024).toFixed(2)} MB -> ${(afterSize / 1024 / 1024).toFixed(2)} MB | 总效果条数: ${totalEffects}`);
