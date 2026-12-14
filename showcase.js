let data;
const $ = (s) => document.querySelector(s),
  tabs = [...document.querySelectorAll('.tabs button')],
  model = $('#model'),
  kind = $('#kind'),
  tech = $('#tech'),
  code = $('#code'),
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
};
function theme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').textContent = dark ? '☀' : '☾';
}
theme(document.documentElement.dataset.theme === 'dark');
$('#theme').onclick = () => {
  theme(document.documentElement.dataset.theme !== 'dark');
  try {
    localStorage.setItem('weijiaoge-theme', document.documentElement.dataset.theme);
  } catch {}
};
function options(select, label, values) {
  select.replaceChildren(new Option(label, ''), ...[...new Set(values)].map((v) => new Option(v, v)));
}
function setup(key) {
  section = key;
  const list = data[section];
  for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.section === section);
  $('#intro').textContent = {
    works: '旋转模型、探索场景，或试玩互动游戏。',
    renders: '看大模型写代码、搭场景后渲染出的短片。部分作品提供制作记录、提示词或源码。',
    videos: '由 AI 模型直接生成的短片。',
  }[section];
  single.parentElement.hidden = inside.parentElement.hidden = kind.hidden = section !== 'works';
  code.parentElement.hidden = !list.some((w) => w.codeUrl);
  options(model, '全部模型', list.map((w) => w.model));
  options(kind, '全部类型', data.works.map((w) => w.type));
  options(tech, '全部技术', list.flatMap((w) => w.technologies || []));
  tech.hidden = tech.options.length === 1;
  code.checked = single.checked = inside.checked = false;
  render();
}
function render() {
  const film = section !== 'works';
  const filtered = code.checked || model.value || kind.value || tech.value || inside.checked || single.checked;
  const list = data[section].filter(
    (w) =>
      (!code.checked || w.codeUrl) &&
      (!model.value || model.value === w.model) &&
      (!kind.value || kind.value === w.type) &&
      (!tech.value || w.technologies?.includes(tech.value)) &&
      (!inside.checked || w.access === 'embedded') &&
      (!single.checked || w.singleHtml),
  );
  $('#reset').hidden = !filtered;
  $('output').textContent = list.length + (film ? ' 段视频' : ' 件作品');
  $('#empty').hidden = !!list.length;
  grid.replaceChildren();
  for (const [i, w] of list.entries()) {
    const hero = i === 0 && !filtered && !film && w.access === 'embedded';
    const b = document.createElement('button');
    b.className = hero ? 'tile spotlight' : 'tile';
    const art = element('span', '', 'art');
    const preview = cover(w);
    art.append(
      preview,
      element('span', hero ? '编辑精选' : actions[w.access], w.access === 'embedded' ? 'pill local' : 'pill'),
    );
    if (w.singleHtml || film)
      art.append(element('span', film ? w.durationSeconds + ' 秒' : '单 HTML', 'tag'));
    b.append(art, element('strong', w.title), element('small', w.model + ' · ' + w.author));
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
    // Only run curated files in opaque frames. Block remote dependencies even for inline scripts.
    const policy =
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'unsafe-inline' blob:;style-src 'unsafe-inline';img-src data: blob:;media-src data: blob:;worker-src blob:;form-action 'none';base-uri 'none'\">";
    const frame = document.createElement('iframe');
    frame.title = w.title;
    frame.sandbox = 'allow-scripts';
    frame.srcdoc = html.replace(/<!doctype html>/i, '<!doctype html>' + policy);
    stage.replaceChildren(frame);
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
    // X serves video through its post player. Never run third-party scripts in the gallery document.
    const frame = document.createElement('iframe');
    const id = new URL(w.sourceUrl).pathname.split('/').pop();
    const theme = document.documentElement.dataset.theme;
    frame.src = `https://platform.twitter.com/embed/Tweet.html?dnt=true&lang=zh-cn&id=${id}&theme=${theme}`;
    frame.title = w.title + ' · X 原帖';
    frame.sandbox = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
    frame.allowFullscreen = true;
    stage.replaceChildren(frame);
    info.append(element('small', '点击原帖中的播放键观看。若加载缓慢，可打开上方的「作者原帖」。'));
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
    info.append(element('p', w.controls), link('仅原站体验 ↗', w.demoUrl, 'cta'));
  }
  if (w.codeUrl) {
    const rights = element('small', '', 'rights');
    if (w.licenseUrl) rights.append(link('MIT 代码许可', w.licenseUrl), '，素材和依赖请另查授权。');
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
  for (const [url, label] of [
    [w.codeUrl, w.codeUrl?.endsWith('.zip') ? '↓  源码 ZIP' : '查看源码'],
    [post ? null : w.sourceUrl, '作品来源'],
    [w.processUrl, '制作记录'],
    [w.promptUrl, '提示词出处'],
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
    const res = await fetch('public/showcase.json');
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
