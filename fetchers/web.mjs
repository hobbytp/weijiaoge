// fetchers/web.mjs
const SERPAPI_BASE = 'https://serpapi.com/search';
const SERPER_BASE = 'https://google.serper.dev/search';

// 固定高价值非 GitHub 官方与垂直 Prompt 站点清单（即使未配置搜索 API Key 或搜索排位波动也持续更新）
export const CURATED_WEB_SOURCES = [
  {
    id: 'curated:google-cloud-nb3-dev-guide',
    title: "Developer's guide to Nano Banana 3 | Google Cloud Blog",
    url: 'https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-nano-banana-3',
    description: 'Official Google Cloud developer guide covering Nano Banana 3 native alpha transparency, layer decomposition, editable SVG, hard masks, multi-reference, and 8K upsampling.',
    source: 'web',
    type: 'article',
    author: 'Google Cloud',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'article', 'official', 'nano-banana-3']
  },
  {
    id: 'curated:google-cloud-ultimate-guide',
    title: 'The ultimate Nano Banana prompting guide | Google Cloud Blog',
    url: 'https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana',
    description: 'Official Google Cloud ultimate prompting guide with 12 structured image generation and editing examples.',
    source: 'web',
    type: 'article',
    author: 'Google Cloud',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'article', 'official']
  },
  {
    id: 'curated:google-blog-pro-tips',
    title: 'Nano Banana Pro image generation in Gemini: Prompt tips | Google Blog',
    url: 'https://blog.google/products-and-platforms/products/gemini/prompting-tips-nano-banana-pro/',
    description: 'Official Google Blog prompt showcase for Nano Banana Pro covering storyboards, infographics, typography translation, lighting, and multi-asset fashion.',
    source: 'web',
    type: 'article',
    author: 'Google Blog',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'article', 'official', 'nano-banana-pro']
  },
  {
    id: 'curated:google-blog-10-examples',
    title: '10 examples of Gemini app Nano Banana image editing | Google Blog',
    url: 'https://blog.google/products-and-platforms/products/gemini/gemini-nano-banana-examples/',
    description: 'Official Google Blog showcase of 10 creative Nano Banana image editing prompts and outputs.',
    source: 'web',
    type: 'article',
    author: 'Google Blog',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'article', 'official']
  },
  {
    id: 'curated:prompthero-nb3',
    title: 'Nano Banana 3 Prompts | PromptHero',
    url: 'https://prompthero.com/nano-banana-3-prompts',
    description: 'Community-curated Nano Banana 3 image generation prompts and visual outputs on PromptHero.',
    source: 'web',
    type: 'article',
    author: 'PromptHero',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'gallery', 'nano-banana-3']
  },
  {
    id: 'curated:prompthero-nb',
    title: 'Nano Banana Prompts | PromptHero',
    url: 'https://prompthero.com/nano-banana-prompts',
    description: 'Top community-favorited Nano Banana and Nano Banana Pro prompts on PromptHero.',
    source: 'web',
    type: 'article',
    author: 'PromptHero',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'gallery']
  },
  {
    id: 'curated:bananaprompts-org',
    title: 'Nano Banana Pro Prompts Gallery | BananaPrompts.org',
    url: 'https://bananaprompts.org/nano-banana-pro-prompts',
    description: 'Dedicated Nano Banana vertical prompt gallery featuring curated photography, design, and poster prompts.',
    source: 'web',
    type: 'article',
    author: 'BananaPrompts.org',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'gallery', 'nano-banana-pro']
  }
];

function headers() {
  const h = { 'Accept': 'application/json' };
  return h;
}

function serperHeaders() {
  const h = {
    'X-API-KEY': process.env.SERPER_API_KEY,
    'Content-Type': 'application/json'
  };
  return h;
}

async function serper(query, pages = 1) {
  if (!process.env.SERPER_API_KEY) {
    console.log('SERPER_API_KEY not set, skipping serper search');
    return [];
  }

  const results = [];
  for (let page = 0; page < pages; page++) {
    const body = {
      q: query,
      num: 20,
      page: page + 1
    };

    try {
      const res = await fetch(SERPER_BASE, {
        method: 'POST',
        headers: serperHeaders(),
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        console.error(`Serper error: ${res.status}`);
        break;
      }
      const data = await res.json();

      if (data.organic) {
        results.push(...data.organic.map(mapSerperResult));
      }
    } catch (e) {
      console.error('Serper request failed:', e.message);
      break;
    }
  }
  return results;
}

function mapSerperResult(r) {
  return {
    id: `web:${r.position || Math.random()}`,
    title: r.title || '',
    url: r.link || '',
    description: r.snippet || '',
    source: 'web',
    type: 'article',
    author: r.source || '',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'article']
  };
}

async function serpapi(query, pages = 1) {
  if (!process.env.SERPAPI_KEY) {
    console.log('SERPAPI_KEY not set, skipping web search');
    return [];
  }

  const results = [];
  for (let page = 0; page < pages; page++) {
    const params = new URLSearchParams({
      q: query,
      api_key: process.env.SERPAPI_KEY,
      engine: 'google',
      start: page * 10,
      num: 10
    });

    try {
      const res = await fetch(`${SERPAPI_BASE}?${params}`, { headers: headers() });
      if (!res.ok) {
        console.error(`SerpAPI error: ${res.status}`);
        break;
      }
      const data = await res.json();

      if (data.organic_results) {
        results.push(...data.organic_results.map(mapResult));
      }
    } catch (e) {
      console.error('SerpAPI request failed:', e.message);
      break;
    }
  }
  return results;
}

function mapResult(r) {
  return {
    id: `web:${r.position || Math.random()}`,
    title: r.title || '',
    url: r.link || '',
    description: r.snippet || '',
    source: 'web',
    type: 'article',
    author: r.source || '',
    stars: 0,
    createdAt: null,
    updatedAt: null,
    tags: ['web', 'article']
  };
}

// 搜索关键词（覆盖 Nano Banana 3 / Pro / 初代具体使用案例）
const WEB_TERMS = [
  '"nano banana 3" prompts examples transparent layer svg',
  '"nano banana 3" use cases guide',
  '"nano banana pro" prompts examples gallery',
  'nano banana tutorial how to use examples',
  'nano banana image editing use cases',
  'gemini nano banana creative examples',
  'nano banana image generation prompts',
  'gemini 2.5 flash image practical examples'
];

export async function fetchFromWeb() {
  // 始终包含精选官方博客与垂直 Prompt 画廊站点
  const all = [...CURATED_WEB_SOURCES];

  // Try Serper first if available
  if (process.env.SERPER_API_KEY) {
    console.log('🔍 Using Serper for web search...');
    for (const term of WEB_TERMS) {
      const results = await serper(term, 1);
      all.push(...results);
    }
  }

  // Then try SerpApi
  if (process.env.SERPAPI_KEY) {
    console.log('🔍 Using SerpApi for web search...');
    for (const term of WEB_TERMS) {
      const results = await serpapi(term, 1);
      all.push(...results);
    }
  }

  if (all.length === CURATED_WEB_SOURCES.length) {
    console.log(`ℹ️ 未配置 Serper/SerpAPI Key，将直接使用 ${CURATED_WEB_SOURCES.length} 个精选官方与垂直画廊源`);
  }

  return all;
}
