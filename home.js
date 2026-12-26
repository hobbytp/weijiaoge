import { postPlayer } from './public/players.js';
import { picks } from './public/home/picks.js';
import { mountScene } from './public/home/scene.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const address = item => 'index.html?pick=' + item.id;
const attr = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const external = (url, text, style = '') =>
  `<a href="${attr(url)}" class="${style}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;

let showNotes = true;
try {
  showNotes = localStorage.getItem('weijiaoge-comments') !== 'off';
} catch {}

document.addEventListener('error', event => {
  const image = event.target.closest?.('.art img, .art .photo');
  if (!image) return;
  const label = document.createElement('span');
  label.className = 'missing';
  label.textContent = '预览图暂不可用';
  image.replaceWith(label);
}, true);

function credit(item) {
  const tags = [item.model, item.singleHtml && '单 HTML'].filter(Boolean);
  return `<div class="credit">${external(item.sourceUrl, attr(item.author))}
    ${tags.map(tag => `<span>${attr(tag)}</span>`).join('')}</div>`;
}

function picture(item, shot = 1, lazy = false) {
  if (item.shots) {
    const [label, view] = item.shots[shot];
    return `<svg class="photo" role="img" aria-label="${item.title} · ${label}"
      viewBox="${view}" preserveAspectRatio="xMidYMid slice">
      <image href="${attr(item.cover)}" width="1200" height="675"/>
    </svg>`;
  }
  return `<img src="${attr(item.cover)}" alt="${item.title}" ${lazy ? 'loading="lazy"' : ''}>`;
}

function card(item, slot) {
  const page = address(item);
  const main = slot === 'mainpiece';
  const playAway = item.access === 'external' && item.kind === '游戏';
  let action = '看拆解';
  if (item.access === 'embedded') action = main ? '转动 3D' : '站内探索';
  if (item.shots) action = '看对照';
  if (item.experiment) action = '试参数';
  if (playAway) action = '去原站玩 ↗';
  if (item.moments) action = item.previousUrl ? '对比两版' : 'X 原帖播放';
  const href = playAway ? item.demoUrl : page + (item.access === 'embedded' ? '&play=1' : item.moments ? '&watch=1' : '');
  let study = '';
  if (item.promptText) study += `<a href="${page}&prompt=1">提示词</a>`;
  if (item.codeUrl) study += external(item.codeUrl, '源码');
  if (main) study += `<a href="${page}&lens=0">镜头拆解</a>`;
  if (!study && item.demoUrl) study = external(item.demoUrl, '原作');
  return `<article class="${slot}">
    <a class="art ${item.id}" href="${attr(href)}" ${playAway ? 'target="_blank" rel="noopener noreferrer"' : ''}>
      ${picture(item, 1, slot === 'regular')}
      <span class="stamp">${item.singleHtml && main ? '单 HTML · ' : ''}${item.kind}</span>
      <span class="action">${main ? '▶　' : ''}${action}</span>
    </a>
    <div class="meta"><h3><a href="${page}">${item.title}</a></h3>${study ? `<div class="tools">${study}</div>` : ''}</div>
    ${main ? '' : `<a class="insight" href="${page}">${item.short}</a>`}
    ${credit(item)}
    ${main ? `<p class="note"><b>微蕉点评</b>${item.short}</p>` : ''}
  </article>`;
}

function home([dragon, fox, ...more]) {
  const game = 'public/workshop/yinghuo/index.html';
  $('lead').innerHTML = `
    <article class="mainpiece">
      <a class="art" href="${game}" aria-label="试玩萤火归山">
        <img src="public/workshop/yinghuo.jpg" alt="赤帆战舰驶过赤羽涧枫雨古塔江面">
        <span class="stamp">微蕉原创 · 街机游戏</span>
        <span class="action">▶　在线试玩</span>
      </a>
      <div class="meta"><h3><a href="${game}">萤火归山 · 怒涛破阵</a></h3></div>
      <p class="note"><b>微蕉点评</b>先盯住瀑布前两面青旗之间的水道，再在弹幕里找出手的时机。</p>
    </article>` + card(fox, 'sidepiece') + `
    <article id="workshop" class="sidepiece">
      <a class="art" href="public/workshop/whale.html" aria-label="体验万鱼成鲸">
        <img src="public/home/shoal.jpg" alt="深海中一万尾鱼聚成一头低头回望的鲸">
        <span class="stamp">微蕉原创</span><span class="action">按住海水，等它回望</span>
      </a>
      <div class="meta"><h3><a href="public/workshop/whale.html">万鱼成鲸</a></h3></div>
    </article>`;
  $('more').innerHTML = [dragon, ...more].map(item => card(item, 'regular')).join('');
  $('comments').checked = showNotes;
  $('comments').onchange = () => {
    showNotes = $('comments').checked;
    try {
      localStorage.setItem('weijiaoge-comments', showNotes ? 'on' : 'off');
    } catch {}
  };
  $('picks').hidden = false;
  if (location.hash === '#workshop') $('workshop').scrollIntoView({ block: 'center' });
}

function choices(title, names, select) {
  const group = document.createElement('div');
  group.className = 'choices';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', title);
  const buttons = names.map((label, i) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => select(i);
    group.append(button);
    return button;
  });
  $('controls').append(group);
  return index => buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
}

function compare(item, update) {
  const mark = choices('原图与成品', item.shots.map(shot => shot[0]), select);
  function select(i) {
    $('stage').innerHTML = picture(item, i);
    mark(i);
    update(i === 0 ? { shot: 'before' } : {}, item.shots[i][0]);
  }
  select(query.get('shot') === 'before' ? 0 : 1);
}

function experiment(item, update) {
  const { line, label, value, max, result } = item.experiment;
  $('controls').innerHTML = `
    <div class="line"><label for="factor">${label} <output id="amount" for="factor"></output></label>
      <button id="restore" class="copy">恢复原值</button></div>
    <input id="factor" aria-label="${label}" type="range" min="0" max="${max}" step="0.01" value="${value}">
    <pre id="formula"></pre><p id="effect"></p>
    <p class="caption">按作者源码试算，原站作品不会改变。</p>`;
  const range = $('factor');
  function change() {
    const n = range.valueAsNumber;
    $('amount').value = n.toFixed(2);
    $('formula').textContent = line.replace(value.toFixed(2), n.toFixed(2));
    $('effect').textContent = result(n);
    update(n === value ? {} : { factor: n.toFixed(2) }, label + ' ' + n.toFixed(2));
  }
  const initial = query.get('factor');
  if (/^(0\.\d{2}|1\.00)$/.test(initial) && Number(initial) <= max) range.value = initial;
  range.oninput = change;
  $('restore').onclick = () => {
    range.value = value;
    change();
  };
  change();
}

function film(item, update) {
  const time = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const moments = choices('选择导读时间点', item.moments.map(([name, t]) => name + ' · ' + time(t)), focus);
  const versions = ['早期版', '人物版'];
  let early = !!item.previousUrl && query.get('version') === 'early';
  let frame;
  let watching = query.has('watch');
  const version = item.previousUrl && choices('切换原片', versions, i => {
    early = i === 0;
    showPost();
    focus(frame);
  });
  const post = () => early ? item.previousUrl : item.sourceUrl;
  const watch = document.createElement('button');
  watch.className = 'primary';
  watch.id = 'watch';
  const cue = document.createElement('p');
  cue.className = 'cue';
  cue.setAttribute('role', 'status');
  $('controls').append(cue, watch);
  $('hint').textContent = '在 X 原帖中播放，需手动拖到所选时间。无法加载时请打开作者原帖。';
  watch.onclick = () => {
    watching = !watching;
    showPost();
  };
  function showPost() {
    $('original').href = post();
    if (version) version(early ? 0 : 1);
    $('stage').classList.toggle('post', watching);
    if (watching) {
      $('stage').replaceChildren(postPlayer(post(), item.title));
      watch.textContent = '关闭播放器';
    } else {
      $('stage').innerHTML = picture(early ? { ...item, cover: item.earlyCover } : item) + '<button class="primary" id="launch">▶　打开 X 播放器</button>';
      $('launch').onclick = watch.onclick;
    }
    watch.hidden = !watching;
  }
  function focus(index) {
    frame = index;
    moments(index);
    const [name, t, later, before] = item.moments[index];
    const label = [name, version && versions[early ? 0 : 1], time(t)].filter(Boolean).join(' · ');
    cue.textContent = label + '　' + (early ? before : later);
    update(early ? { frame, version: 'early' } : { frame }, label, post());
  }
  const initial = Number(query.get('frame'));
  showPost();
  focus(Number.isInteger(initial) && item.moments[initial] ? initial : 0);
}

function prompt(item) {
  const details = document.createElement('details');
  details.innerHTML = `<summary>作者提示词</summary><blockquote></blockquote>
    <button class="copy">复制提示词</button> <span role="status"></span>`;
  const text = details.querySelector('blockquote');
  text.textContent = item.promptText;
  details.querySelector('button').onclick = async () => {
    const result = details.querySelector('span');
    try {
      await navigator.clipboard.writeText(text.textContent);
      result.textContent = '已复制提示词';
    } catch {
      getSelection().selectAllChildren(text);
      result.textContent = '请手动复制选中的提示词';
    }
  };
  details.open = query.has('prompt') || !!item.shots;
  $('lesson').append(details);
  if (query.has('prompt')) details.scrollIntoView({ block: 'nearest' });
}

function sharing(item) {
  let selection = '';
  let original;
  const base = new URL(address(item), location.href);
  const update = (params, label, source = item.demoUrl || item.sourceUrl) => {
    selection = label;
    original = source;
    const url = new URL(base);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    if (url.href !== location.href) history.replaceState(null, '', url);
  };
  $('share').onclick = () => {
    const url = location.href;
    const text = [
      '《' + item.title + '》' + (selection ? ' · ' + selection : ''),
      $('review').open && item.short,
      item.author + ' · ' + item.model + ' · 微蕉阁',
    ].filter(Boolean).join('\n');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const output = $('link');
    $('scope').textContent = local ? '本机预览链接仅供本机使用。' : '保留你的选择，不包含个人显示偏好或播放进度。';
    $('targetLabel').textContent = '分享文案';
    $('status').textContent = '';
    output.value = text + '\n' + url;
    async function copy(payload, label) {
      $('targetLabel').textContent = label;
      output.value = payload;
      try {
        await navigator.clipboard.writeText(payload);
        $('status').textContent = label + '已复制';
      } catch {
        output.focus();
        output.select();
        $('status').textContent = '请手动复制上方文字';
      }
    }
    $('native').hidden = local || !navigator.share;
    $('native').onclick = async () => {
      try {
        await navigator.share({ title: item.title, text, url });
      } catch (error) {
        if (error.name !== 'AbortError') $('status').textContent = '系统分享不可用，请复制链接。';
      }
    };
    $('copyText').onclick = () => copy(text + '\n' + url, '分享文案');
    $('copyLink').onclick = () => copy(url, '作品链接');
    $('copyOriginal').onclick = () => copy(original, '原作链接');
    $('sharing').showModal();
  };
  return update;
}

function detail(item, next) {
  document.title = item.title + ' · 微蕉阁';
  document.querySelector('nav a').removeAttribute('aria-current');
  const original = item.demoUrl || item.sourceUrl;
  const originalLabel = item.moments ? '作者原帖' : item.access === 'external' ? '前往原站体验' : '查看原作';
  const tech = item.technologies?.join(' · ');
  $('detail').innerHTML = `
    <a href="index.html" class="back">← 返回精选</a>
    <div class="line herohead">
      <div><h1>${item.title}</h1>${credit(item)}</div>
      <div class="row">
        <a id="original" class="outline" href="${attr(original)}" target="_blank" rel="noopener noreferrer">${originalLabel} ↗</a>
        ${item.codeUrl ? external(item.codeUrl, '查看源码', 'outline') : ''}
        ${item.processUrl ? external(item.processUrl, '制作过程', 'copy') : ''}
      </div>
    </div>
    <div class="spread">
      <div class="exhibit">
        <div id="stage" class="art">${picture(item)}</div>
        <div id="controls"></div>
        <div class="line">
          <p id="hint" role="status" class="caption"></p>
          <button id="share" class="outline">${item.moments ? '分享导读' : item.id === 'dragon-experiment' ? '分享视角' : '分享作品'}</button>
        </div>
      </div>
      <section id="lesson">
        <details id="review" ${showNotes ? 'open' : ''}>
          <summary>微蕉点评</summary>
          <p>${item.take}</p>
        </details>
        <h2>${item.question}</h2>
        <p>${item.exercise}</p>
        ${tech ? `<p class="caption">制作技术　${attr(tech)}</p>` : ''}
        ${item.promptUrl && !item.promptText ? external(item.promptUrl, '作者提示词', 'copy') : ''}
        ${item.id === 'kinetic-wave' ? '<a class="primary" href="wind.html#journal">看这道波怎样变成一阵风 →</a>' : ''}
      </section>
    </div>
    <div class="line next">
      <a href="index.html">← 本期精选</a>
      <a href="${address(next)}">下一件　${next.title} →</a>
    </div>`;
  $('detail').hidden = false;
  const update = sharing(item);
  if (item.shots) compare(item, update);
  else if (item.experiment) experiment(item, update);
  else if (item.moments) film(item, update);
  else if (item.access === 'embedded') mountScene(item, query, update);
  else {
    $('stage').innerHTML = `<a href="${attr(original)}" target="_blank" rel="noopener noreferrer">
      ${picture(item)}<span class="action">进入作者展馆 ↗</span></a>`;
    update({}, '');
  }
  if (item.promptText) prompt(item);
}

async function init() {
  const response = await fetch('public/showcase.json');
  if (!response.ok) throw Error('作品清单加载失败');
  const { works, renders } = await response.json();
  const catalog = new Map([...works, ...renders].map(item => [item.id, item]));
  const list = picks.map(pick => {
    const item = { ...catalog.get(pick.id), ...pick };
    if (item.id === 'dragon-experiment') item.cover = 'public/home/dragon.jpg';
    if (!item.sourceUrl || !item.cover) throw Error('缺少作品 ' + item.id);
    for (const [key, url] of Object.entries(item)) {
      if (key.endsWith('Url') && new URL(url).protocol !== 'https:') throw Error('无效作品链接');
    }
    return item;
  });
  const i = list.findIndex(item => item.id === query.get('pick'));
  $('loading').hidden = true;
  if (i < 0) home(list);
  else detail(list[i], list[(i + 1) % list.length]);
}

init().catch(error => {
  console.error(error);
  $('loading').hidden = false;
  $('loading').innerHTML = '精选加载失败。<a href="index.html">重新加载</a>或<a href="showcase.html">浏览作品馆</a>。';
});
