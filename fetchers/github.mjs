// fetchers/github.mjs
const BASE = 'https://api.github.com';

function headers() {
  const h = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'weijiaoge-fetcher/2.0'
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function gh(url) {
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub API ${res.status}: ${txt}`);
  }
  return res.json();
}

async function fetchRawReadme(repo, branch = 'main') {
  const candidates = [...new Set([branch, 'main', 'master'].filter(Boolean))];
  for (const b of candidates) {
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${repo}/${b}/README.md`, {
        headers: { 'User-Agent': 'weijiaoge-fetcher/2.0' }
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 200) {
          return { content: text, branch: b };
        }
      }
    } catch {
      // Try next branch
    }
  }
  return null;
}

function mapRepo(r) {
  return {
    id: `repo:${r.id}`,
    title: r.full_name,
    url: r.html_url,
    description: r.description || '',
    source: 'github',
    type: 'repo',
    author: r.owner?.login || '',
    stars: r.stargazers_count || 0,
    defaultBranch: r.default_branch || 'main',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    tags: ['repo']
  };
}

function mapIssue(i) {
  return {
    id: `issue:${i.id}`,
    title: i.title,
    url: i.html_url,
    description: i.body?.slice(0, 500) || '',
    source: 'github',
    type: i.pull_request ? 'pull' : 'issue',
    author: i.user?.login || '',
    stars: 0,
    createdAt: i.created_at,
    updatedAt: i.updated_at,
    tags: [i.pull_request ? 'pull' : 'issue']
  };
}

// 精选高价值开源案例仓库清单（覆盖 Nano Banana 初代、Pro 与最新 Nano Banana 3）
export const SPECIFIC_REPOS = [
  // Nano Banana 3 专库
  { repo: 'nexu-io/awesome-nano-banana-3-prompts', branch: 'main', model: 'nano-banana-3' },
  { repo: 'hx23840/Awesome-Nano-Banana-3', branch: 'main', model: 'nano-banana-3' },
  // Nano Banana Pro / 综合高星库
  { repo: 'YouMind-OpenLab/awesome-nano-banana-pro-prompts', branch: 'main', model: 'nano-banana-pro' },
  { repo: 'ZeroLu/awesome-nanobanana-pro', branch: 'main', model: 'nano-banana-pro' },
  { repo: 'JimmyLv/awesome-nano-banana', branch: 'main', model: 'nano-banana' },
  // 原有核心三库（保持 100% 兼容）
  { repo: 'PicoTrex/Awesome-Nano-Banana-images', branch: 'main', model: 'nano-banana' },
  { repo: 'ZHO-ZHO-ZHO/ZHO-nano-banana-Creation', branch: 'main', model: 'nano-banana' },
  { repo: 'Super-Maker-AI/awesome-nano-banana', branch: 'main', model: 'nano-banana' }
];

// 核心查询词（覆盖 Nano Banana 3 / Pro / 初代使用案例和提示词库）
const TERMS = [
  // Nano Banana 3 最新搜索词
  '"nano banana 3" prompt',
  'awesome-nano-banana-3',
  '"nano banana pro" prompt',
  'awesome-nano-banana',

  // 基础搜索词
  '"nano banana" prompt',
  '"nano banana" example',
  '"nano banana" use case',
  '"nano banana" tutorial',

  // 具体仓库名称
  'nano-banana-images',
  'nano-banana-creation',
  'nano-banana-examples',

  // Gemini 图像相关
  '"gemini-nano-banana-3" example',
  '"gemini 3" image prompt',
  '"gemini 2.5 flash image" prompt',
  '"gemini 2.5 flash image" example',

  // 更广泛的搜索
  'nano banana',
  'nanobanana',
  'nano_banana'
];

async function searchRepos(q, pages = 1) {
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const url = `${BASE}/search/repositories?q=${encodeURIComponent(q)}+in:name,description,readme&sort=updated&order=desc&per_page=20&page=${p}`;
    const data = await gh(url);
    if (!data.items?.length) break;
    out.push(...data.items.map(mapRepo));
  }
  return out;
}

async function searchIssues(q, pages = 1) {
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const url = `${BASE}/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=20&page=${p}`;
    const data = await gh(url);
    if (!data.items?.length) break;
    out.push(...data.items.map(mapIssue));
  }
  return out;
}

async function fetchRepoWithReadme(repoSpec) {
  const repo = typeof repoSpec === 'string' ? repoSpec : repoSpec.repo;
  const fallbackBranch = typeof repoSpec === 'string' ? 'main' : (repoSpec.branch || 'main');
  const modelHint = typeof repoSpec === 'string' ? undefined : repoSpec.model;
  const results = [];

  let repoData = null;
  try {
    repoData = await gh(`${BASE}/repos/${repo}`);
    results.push(mapRepo(repoData));
  } catch (error) {
    console.log(`GitHub API 获取 ${repo} 元数据失败（将尝试 Raw README 兜底）:`, error.message);
  }

  const defaultBranch = repoData?.default_branch || fallbackBranch;
  let readmeContent = '';
  let resolvedBranch = defaultBranch;

  // 优先通过 GitHub API 获取 README，失败则回退到 raw.githubusercontent.com（不受匿名 API 限额影响）
  if (repoData) {
    try {
      const readmeData = await gh(`${BASE}/repos/${repo}/readme`);
      readmeContent = Buffer.from(readmeData.content, 'base64').toString('utf-8');
    } catch {
      const raw = await fetchRawReadme(repo, defaultBranch);
      if (raw) {
        readmeContent = raw.content;
        resolvedBranch = raw.branch;
      }
    }
  } else {
    const raw = await fetchRawReadme(repo, defaultBranch);
    if (raw) {
      readmeContent = raw.content;
      resolvedBranch = raw.branch;
    }
  }

  if (readmeContent) {
    const [owner] = repo.split('/');
    results.push({
      id: `readme:${repoData?.id || repo}`,
      title: `${repo} - README`,
      url: `${repoData?.html_url || `https://github.com/${repo}`}#readme`,
      description: readmeContent,
      source: 'github',
      type: 'readme',
      author: repoData?.owner?.login || owner || '',
      stars: repoData?.stargazers_count || 0,
      defaultBranch: resolvedBranch,
      model: modelHint,
      createdAt: repoData?.created_at || null,
      updatedAt: repoData?.updated_at || new Date().toISOString(),
      tags: ['readme', 'prompt-examples'],
      fullContent: readmeContent
    });
  } else {
    console.log(`无法获取 ${repo} 的 README`);
  }

  return results;
}

// 专门获取特定重要仓库的内容
export async function fetchSpecificRepos() {
  const results = [];
  for (const spec of SPECIFIC_REPOS) {
    const items = await fetchRepoWithReadme(spec);
    results.push(...items);
  }
  return results;
}

// 动态发现额外高星 Awesome / Prompt 案例仓库并自动拉取其 README（打破硬编码局限）
async function fetchDiscoveredAwesomeReadmes(discoveredItems, maxExtra = 5) {
  const knownRepos = new Set(SPECIFIC_REPOS.map(r => r.repo.toLowerCase()));
  const seenCandidates = new Map();
  for (const it of discoveredItems) {
    if (it.type !== 'repo' || !it.title) continue;
    const key = it.title.toLowerCase();
    if (knownRepos.has(key)) continue;
    if ((it.stars || 0) < 50) continue;
    const sig = `${it.title} ${it.description || ''}`;
    const isNanoBanana = /nano[\s\-_]*banana|nanobanana|gempix/i.test(sig);
    const isPromptGallery = /awesome|prompt|case|example|gallery|usecase|creation|collection/i.test(sig);
    if (!isNanoBanana || !isPromptGallery) continue;
    if (!seenCandidates.has(key) || (it.stars || 0) > (seenCandidates.get(key).stars || 0)) {
      seenCandidates.set(key, it);
    }
  }

  const candidates = Array.from(seenCandidates.values())
    .sort((a, b) => (b.stars || 0) - (a.stars || 0))
    .slice(0, maxExtra);

  const extraReadmes = [];
  for (const cand of candidates) {
    const raw = await fetchRawReadme(cand.title, cand.defaultBranch || 'main');
    if (raw && raw.content.length > 1000) {
      console.log(`🆕 [Dynamic Discovery] 自动拉取高星案例库 README: ${cand.title} (★${cand.stars})`);
      extraReadmes.push({
        id: `readme:${cand.id}`,
        title: `${cand.title} - README`,
        url: `${cand.url}#readme`,
        description: raw.content,
        source: 'github',
        type: 'readme',
        author: cand.author || '',
        stars: cand.stars || 0,
        defaultBranch: raw.branch,
        createdAt: cand.createdAt,
        updatedAt: cand.updatedAt,
        tags: ['readme', 'prompt-examples', 'dynamic-discovery'],
        fullContent: raw.content
      });
    }
  }

  return extraReadmes;
}

export async function fetchFromGitHub() {
  const all = [];
  const discovered = [];

  try {
    // 1. 优先获取精选开源案例仓库（包含 Nano Banana 3 / Pro / 初代）
    console.log(`🎯 获取 ${SPECIFIC_REPOS.length} 个精选开源案例仓库...`);
    const specificRepos = await fetchSpecificRepos();
    all.push(...specificRepos);

    // 2. 进行常规 GitHub 搜索（覆盖 Nano Banana 3 / Pro / 初代）
    console.log('🔍 进行常规GitHub搜索...');
    const limitedTerms = TERMS.slice(0, 8);

    for (const term of limitedTerms) {
      try {
        const [repos, issues] = await Promise.all([
          searchRepos(term, 1),
          searchIssues(term, 1)
        ]);
        discovered.push(...repos);
        all.push(...repos, ...issues);
      } catch (error) {
        console.log(`搜索词 "${term}" 失败:`, error.message);
        if (error.message.includes('rate limit') || error.message.includes('403')) {
          console.log('⚠️ 遇到API速率限制，停止常规搜索');
          break;
        }
      }
    }

    // 3. 动态为新发现的高星 Nano Banana Prompt 仓库拉取 README
    if (discovered.length > 0) {
      const dynamicReadmes = await fetchDiscoveredAwesomeReadmes(discovered, 5);
      all.push(...dynamicReadmes);
    }
  } catch (error) {
    console.error('GitHub fetch failed:', error.message);
  }

  return all;
}
