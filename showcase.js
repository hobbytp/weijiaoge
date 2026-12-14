let data;
const $ = (s) => document.querySelector(s),
  model = $('#model'),
  kind = $('#kind'),
  code = $('#code'),
  single = $('#single'),
  inside = $('#inside'),
  grid = $('#grid'),
  dialog = $('dialog'),
  stage = $('#stage');
let film = false;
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
function setup(video) {
  film = video;
  $('#film').setAttribute('aria-pressed', film);
  $('#live').setAttribute('aria-pressed', !film);
  code.parentElement.hidden = single.parentElement.hidden = inside.parentElement.hidden = kind.hidden = film;
  const list = film ? data.videos : data.works;
  model.replaceChildren(
    new Option('全部模型', ''),
    ...[...new Set(list.map((w) => w.model))].map((m) => new Option(m, m)),
  );
  kind.replaceChildren(
    new Option('全部类型', ''),
    ...[...new Set(data.works.map((w) => w.type))].map((m) => new Option(m, m)),
  );
  code.checked = single.checked = inside.checked = false;
  render();
}
function render() {
  const filtered = code.checked || model.value || kind.value || inside.checked || single.checked;
  const list = (film ? data.videos : data.works).filter(
    (w) =>
      (!code.checked || w.codeUrl) &&
      (!model.value || model.value === w.model) &&
      (!kind.value || kind.value === w.type) &&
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
    const action = film ? '播放视频' : w.access === 'embedded' ? '站内体验' : '仅原站体验';
    const art = element('span', '', 'art');
    const preview = cover(w);
    art.append(
      preview,
      element('span', hero ? '编辑精选' : action, w.access === 'embedded' ? 'pill local' : 'pill'),
    );
    if (w.singleHtml || film)
      art.append(element('span', film ? w.durationSeconds + ' 秒' : '单 HTML', 'tag'));
    b.append(art, element('strong', w.title), element('small', w.model + ' · ' + w.author));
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
function codeTitle(w) {
  return w.codeUrl.endsWith('.zip') ? '↓  源码 ZIP' : '‹/›  查看源码 ↗';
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
  if (!w.cover && !w.videoUrl) return fallback;
  const media = document.createElement(w.videoUrl ? 'video' : 'img');
  media.onerror = () => media.replaceWith(fallback);
  if (w.videoUrl) {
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
  dialog.classList.toggle('study', study);
  $('#name').textContent = w.title;
  $('#original').href = w.demoUrl || w.videoUrl;
  const info = $('.info');
  info.replaceChildren(element('small', [w.author, w.model, w.category].filter(Boolean).join(' · ')));
  stage.replaceChildren();
  if (study) {
    const file = w.codeUrl.endsWith('.zip') ? '作者打包的项目文件（ZIP）' : w.codeUrl.split('/HEAD/').pop();
    info.append(element('p', w.description), element('p', '源码入口　' + file));
  } else if (w.access === 'embedded') {
    info.append(
      element('p', w.controls),
      element('small', '画面异常或触控不便时，请打开原作或使用桌面浏览器。'),
    );
    play(w, info);
  } else if (w.videoUrl) {
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.onerror = () => video.replaceWith(element('p', '暂时无法播放，请从作品来源观看。', 'loading'));
    video.src = w.videoUrl;
    stage.replaceChildren(video);
    video.play().catch(() => {});
  } else {
    stage.replaceChildren(cover(w));
    info.append(element('p', w.description + ' ' + w.controls), link('仅原站体验 ↗', w.demoUrl, 'cta'));
  }
  if (w.codeUrl) {
    const rights = element('small', '', 'rights');
    if (w.licenseUrl) rights.append(link('MIT 代码许可', w.licenseUrl), '，素材和依赖请另查授权。');
    else rights.textContent = '源码可供阅读，转载与使用请查阅作者授权。';
    if (w.assetLicenseUrl) rights.append(link('素材许可', w.assetLicenseUrl));
    info.append(rights, link(codeTitle(w), w.codeUrl, 'source'));
  }
  info.append(link(w.sourceUrl === w.promptUrl ? '来源与提示词 ↗' : '作品来源 ↗', w.sourceUrl));
  if (w.promptUrl && w.promptUrl !== w.sourceUrl) info.append(link('提示词 ↗', w.promptUrl));
  info.append(link('反馈失效或申请下架', report + encodeURIComponent(w.title), 'report'));
  dialog.showModal();
  dialog.scrollTop = 0;
}
const report = 'https://github.com/hobbytp/weijiaoge/issues/new?title=';
$('#close').onclick = () => dialog.close();
dialog.onclose = () => stage.replaceChildren();
$('#live').onclick = () => {
  if (film) setup(false);
};
$('#film').onclick = () => {
  if (!film) setup(true);
};
$('#reset').onclick = () => setup(film);
$('.selectors').onchange = render;

async function load() {
  try {
    const res = await fetch('public/showcase.json');
    if (!res.ok) throw Error();
    data = await res.json();
    for (const w of [...data.works, ...data.videos]) {
      if (!/^[a-z0-9-]+$/.test(w.id)) throw Error();
      for (const [key, url] of Object.entries(w)) {
        if (key.endsWith('Url') && new URL(url).protocol !== 'https:') throw Error();
      }
      w.type = ['跑酷', '赛车', '节奏游戏', '解谜'].includes(w.category)
        ? '游戏'
        : ['机械模型', '模型'].includes(w.category)
          ? '模型'
          : w.category;
    }
    setup(false);
    $('#loading').hidden = true;
    $('.tabs').hidden = $('.selectors').hidden = false;
  } catch {
    $('#loading').replaceChildren('作品加载失败。', element('button', '重新加载', 'cta'));
    $('#loading button').onclick = () => location.reload();
  }
}
load();
