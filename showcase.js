import { postPlayer, scenePlayer } from './public/players.js';

let data;
const $ = (s) => document.querySelector(s),
  tabs = [...document.querySelectorAll('.tabs button')],
  order = $('#order'),
  model = $('#model'),
  kind = $('#kind'),
  tech = $('#tech'),
  code = $('#code'),
  hasPrompt = $('#prompt'),
  astra = $('#astra'),
  single = $('#single'),
  inside = $('#inside'),
  grid = $('#grid'),
  dialog = $('dialog'),
  stage = $('#stage');
let section;
const actions = {
  'x-post': 'X 原帖播放',
  stream: '播放视频',
  embedded: '站内体验',
  external: '仅原站体验',
  preview: '原站演示',
};
function options(select, label, values) {
  select.replaceChildren(new Option(label, ''), ...[...new Set(values)].map((v) => new Option(v, v)));
}
function setup(key) {
  section = key;
  const list = data[section];
  for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.section === section);
  $('#intro').textContent = {
    works: '旋转模型、探索场景，或试玩互动游戏。标注「演示」的作品提供录屏或预告片。',
    renders: '看大模型写代码、搭场景后渲染出的短片。部分作品提供制作记录、提示词或源码。',
    videos: '由 AI 模型直接生成的短片。',
  }[section];
  single.parentElement.hidden = inside.parentElement.hidden = kind.hidden = section !== 'works';
  code.parentElement.hidden = !list.some((w) => w.codeUrl);
  hasPrompt.parentElement.hidden = !list.some((w) => w.promptUrl);
  const astraCount = list.filter((w) => w.astraUrl).length;
  astra.parentElement.hidden = !astraCount;
  $('#astra-count').textContent = astraCount;
  options(model, '全部模型', list.map((w) => w.model));
  options(kind, '全部类型', data.works.map((w) => w.type));
  options(tech, '全部技术', list.flatMap((w) => w.technologies || []));
  tech.hidden = tech.options.length === 1;
  code.checked = hasPrompt.checked = astra.checked = single.checked = inside.checked = false;
  render();
}
function render() {
  const film = section !== 'works';
  const filtered = $('.selectors input:checked') || model.value || kind.value || tech.value;
  const list = data[section].filter(
    (w) =>
      (!code.checked || w.codeUrl) &&
      (!hasPrompt.checked || w.promptUrl) &&
      (!astra.checked || w.astraUrl) &&
      (!model.value || model.value === w.model) &&
      (!kind.value || kind.value === w.type) &&
      (!tech.value || w.technologies?.includes(tech.value)) &&
      (!inside.checked || w.access === 'embedded') &&
      (!single.checked || w.singleHtml),
  );
  if (order.value === 'latest') list.sort((a, b) => b.addedOn.localeCompare(a.addedOn));
  $('#reset').hidden = !filtered;
  $('output').textContent = list.length + (film ? ' 段视频' : ' 件作品');
  $('#empty').hidden = !!list.length;
  grid.replaceChildren();
  for (const [i, w] of list.entries()) {
    const hero = i === 0 && order.value === 'editorial' && !filtered && !film && w.access === 'embedded';
    const b = document.createElement('button');
    b.className = hero ? 'tile spotlight' : 'tile';
    const art = element('span', '', 'art');
    const preview = cover(w);
    const action = !film && w.access === 'x-post' ? '原帖演示' : actions[w.access];
    art.append(preview, element('span', hero ? '编辑精选' : action, w.access === 'embedded' ? 'pill local' : 'pill'));
    if (w.singleHtml || film)
      art.append(element('span', film ? w.durationSeconds + ' 秒' : '单 HTML', 'tag'));
    const credit = w.model === '模型未披露' ? w.author : w.model + ' · ' + w.author;
    b.append(art, element('strong', w.title), element('small', credit + (w.expertReview ? ' · 含 AI 点评' : '')));
    appendTechnologies(b, w);
    if (hero) b.append(element('span', '▶　站内体验', 'cta'));
    b.onclick = () => openWork(w);
    const cell = document.createElement('div');
    cell.className = hero ? 'feature' : 'cell';
    cell.append(b);
    if (w.codeUrl) {
      const a = document.createElement('button');
      a.className = 'source';
      a.onclick = () => openWork(w, true);
      a.textContent = '‹/›  学习源码';
      a.setAttribute('aria-label', w.title + ' 学习源码');
      cell.append(a);
    }
    grid.append(cell);
  }
}
function appendTechnologies(container, w) {
  if (!w.technologies?.length) return;
  const tags = element('span', '', 'technologies');
  for (const name of w.technologies) tags.append(element('span', name));
  container.append(tags);
}

function element(tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function link(title, url, cls) {
  const a = element('a', title, cls);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function cover(w) {
  const fallback = element('span', w.title, 'lettering');
  if (!w.cover && section !== 'videos') return fallback;
  const media = document.createElement(w.cover ? 'img' : 'video');
  media.onerror = () => media.replaceWith(fallback);
  if (!w.cover) {
    media.muted = true;
    media.playsInline = true;
    media.preload = 'metadata';
    media.src = w.videoUrl + '#t=0.1';
  } else {
    media.loading = 'lazy';
    media.alt = '';
    media.src = w.cover;
  }
  return media;
}

async function play(w, info) {
  const loading = element('p', '正在加载作品…', 'loading');
  stage.replaceChildren(loading);
  try {
    const response = await fetch('public/showcase/' + w.id + '.json');
    if (!response.ok) throw Error();
    const { html, license } = await response.json();
    if (!stage.contains(loading)) return;
    stage.replaceChildren(scenePlayer(html, w.title));
    if (stage.requestFullscreen) {
      const big = element('button', '全屏体验', 'cta');
      big.onclick = () =>
        stage.requestFullscreen().catch(() => {
          big.textContent = '当前浏览器不支持全屏';
        });
      info.prepend(big);
    }
    const notice = document.createElement('details');
    notice.append(element('summary', '代码许可'), element('pre', license));
    info.append(notice);
  } catch {
    loading.textContent = '加载失败，请点击「查看原作」或稍后重试。';
  }
}

function openWork(w, study = false) {
  const post = w.access === 'x-post';
  dialog.classList.toggle('study', study);
  dialog.classList.toggle('post', post && !study);
  $('#name').textContent = w.title;
  $('#original').href = post ? w.sourceUrl : w.demoUrl || w.videoUrl;
  $('#original').textContent = post ? '作者原帖 ↗' : '查看原作 ↗';
  const info = $('.info');
  info.replaceChildren(element('small', [w.author, w.model, w.category].filter(Boolean).join(' · ')));
  appendTechnologies(info, w);
  if (w.description) info.append(element('p', w.description));
  stage.replaceChildren();
  if (study) {
    const file = w.codeUrl.endsWith('.zip')
      ? '作者打包的项目文件（ZIP）'
      : w.codeUrl.split(/\/blob\/[^/]+\//).pop();
    info.append(element('p', '源码入口　' + file));
  } else if (w.access === 'embedded') {
    info.append(
      element('p', w.controls),
      element('small', '画面异常或触控不便时，请打开原作或使用桌面浏览器。'),
    );
    play(w, info);
  } else if (post) {
    stage.replaceChildren(postPlayer(w.sourceUrl, w.title));
    if (w.controls) info.append(element('p', w.controls));
    info.append(element('small', '点击原帖中的播放键观看，部分视频会跳转到 X。若加载缓慢，可打开上方的「作者原帖」。'));
  } else if (w.videoUrl) {
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.onerror = () => video.replaceWith(element('p', '暂时无法播放，请打开下方的「作品来源」。'));
    video.src = w.videoUrl;
    stage.replaceChildren(video);
    video.play().catch(() => {});
  } else {
    stage.replaceChildren(cover(w));
    info.append(element('p', w.controls), link(actions[w.access] + ' ↗', w.demoUrl, 'cta'));
  }
  if (w.expertReview) {
    const review = element('section', '', 'expert-review');
    review.append(element('h3', '3DGameExpert · AI 点评'), element('p', w.expertReview));
    info.append(review);
  }
  if (w.codeUrl) {
    const rights = element('small', '', 'rights');
    if (w.licenseUrl) rights.append(link('许可说明 · ' + w.codeLicense, w.licenseUrl), '，素材和依赖请另查授权。');
    else rights.textContent = '源码可供阅读，转载与使用请查阅作者授权。';
    if (w.assetLicenseUrl) rights.append(link('素材许可', w.assetLicenseUrl));
    info.append(rights);
  }
  if (w.promptText) {
    const prompt = element('details', '', 'prompt');
    const copy = element('button', '复制提示词');
    const text = element('p', w.promptText);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(w.promptText);
        copy.textContent = '已复制';
      } catch {
        window.getSelection().selectAllChildren(text);
        copy.textContent = '已选中，请手动复制';
      }
    };
    prompt.append(element('summary', '作者提示词'), text, copy);
    info.append(prompt);
  }
  const references = new Map();
  const astraPrompt = w.astraUrl && w.promptUrl === w.astraUrl + '#prompt';
  for (const [url, label] of [
    [w.codeUrl, w.codeUrl?.endsWith('.zip') ? '↓  源码 ZIP' : '查看源码'],
    [post || (astraPrompt && w.sourceUrl === w.astraUrl) ? null : w.sourceUrl, '作品来源'],
    [w.processUrl, '制作记录'],
    [w.promptUrl, astraPrompt ? '查看作者 Prompt · Astra Games' : '提示词出处'],
    [!astraPrompt && w.astraUrl !== w.sourceUrl && w.astraUrl, 'Astra Games'],
    [w.previousUrl, '对照早期版'],
  ]) {
    if (url) references.set(url, references.has(url) ? references.get(url) + '、' + label : label);
  }
  for (const [url, label] of references) {
    info.append(link(label + (url.endsWith('.zip') ? '' : ' ↗'), url, url === w.codeUrl ? 'source' : ''));
  }
  info.append(link('反馈失效或申请下架', report + encodeURIComponent(w.title), 'report'));
  dialog.showModal();
  dialog.scrollTop = 0;
}
const report = 'https://github.com/hobbytp/weijiaoge/issues/new?title=';
$('#close').onclick = () => dialog.close();
dialog.onclose = () => {
  if (!dialog.open) stage.replaceChildren();
};
for (const tab of tabs) {
  tab.onclick = () => {
    if (section === tab.dataset.section) return;
    history.pushState(null, '', '#' + tab.dataset.section);
    setup(tab.dataset.section);
  };
}
function selectSection() {
  const selected = tabs.find((tab) => '#' + tab.dataset.section === location.hash);
  if (dialog.open) dialog.close();
  setup(selected?.dataset.section || 'works');
}
$('#reset').onclick = () => setup(section);
$('.selectors').onchange = render;

async function load() {
  try {
    const res = await fetch('public/showcase.json', { cache: 'no-cache' });
    if (!res.ok) throw Error();
    data = await res.json();
    for (const w of tabs.flatMap((tab) => data[tab.dataset.section])) {
      if (!/^[a-z0-9-]+$/.test(w.id)) throw Error();
      if (w.access === 'x-post' && !/^https:\/\/x\.com\/\w+\/status\/\d+$/.test(w.sourceUrl)) throw Error();
      for (const [key, url] of Object.entries(w)) {
        if (key.endsWith('Url') && new URL(url).protocol !== 'https:') throw Error();
      }
      w.type = ['跑酷', '赛车', '节奏游戏', '解谜'].includes(w.category)
        ? '游戏'
        : ['机械模型', '模型'].includes(w.category)
          ? '模型'
          : w.category;
    }
    for (const tab of tabs) tab.append(' ' + data[tab.dataset.section].length);
    selectSection();
    window.addEventListener('hashchange', selectSection);
    $('#loading').hidden = true;
    $('.tabs').hidden = $('.selectors').hidden = false;
  } catch {
    $('#loading').replaceChildren('作品加载失败。', element('button', '重新加载', 'cta'));
    $('#loading button').onclick = () => location.reload();
  }
}
load();
