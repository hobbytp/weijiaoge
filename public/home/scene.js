import { scenePlayer } from '../players.js';

function validView({type, value}) {
  if (type === 'play') return true;
  if (type === 'lens') return Number.isInteger(value) && value >= 0 && value <= 100;
  return type === 'pose' && Array.isArray(value) && value.length === 7 && value.every(Number.isFinite)
    && value[0] >= 0.74 && value[0] <= 3.9 && value.slice(1, 3).every(n => Math.abs(n) <= 2300)
    && value.slice(3).every(n => Math.abs(n) <= 10000);
}

// This function runs inside the licensed scene, where the camera variables are private.
function connectDragon() {
  const tell = (type, value) => parent.postMessage({type, value}, '*');
  let pending = 0;
  function apply(type, value) {
    cancelAnimationFrame(pending);
    pending = 0;
    if (type === 'play') {
      reset();
      if (paused) pause();
    } else if (type === 'lens') {
      reset();
      detail();
      if (!paused) pause();
      time = 0.5;
      ignition = 0.75;
      lastShadow = -1;
      tx = Math.round(353 * value / 100);
      ty = Math.round(125 * value / 100);
    } else {
      if (paused) pause();
      manual = true;
      [zoom, tx, ty, lockedAz, lockedEl, yaw, pitch] = value;
      closeBtn.setAttribute('aria-pressed', zoom > 1.2);
    }
    if (manual) {
      autoAz = lockedAz;
      autoEl = lockedEl;
    }
    U.turn.value.set(yaw, pitch);
    U.lens.value.set(zoom, tx, ty);
    dirty = true;
    wake();
  }
  window.addEventListener('message', e => {
    if (e.source === parent && validView(e.data || {})) apply(e.data.type, e.data.value);
  });
  function publish() {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (!manual) return tell('play');
      tell('pose', [zoom, tx, ty, lockedAz, lockedEl, yaw, pitch].map(v => +v.toFixed(5)));
    });
  }
  function nativeView() {
    const focus = closeBtn.getAttribute('aria-pressed') === 'true';
    const type = focus ? 'lens' : 'play';
    apply(type, focus ? 100 : undefined);
    tell(type, focus ? 100 : undefined);
  }
  closeBtn.addEventListener('click', nativeView);
  document.getElementById('home').addEventListener('click', nativeView);
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyD' || e.code === 'KeyR') nativeView();
    else if (e.code === 'Space' || e.code === 'KeyB') publish();
  });
  canvas.addEventListener('dblclick', nativeView);
  canvas.addEventListener('pointermove', () => { if (pointers.size) publish(); });
  for (const name of ['pointerdown', 'pointerup', 'wheel']) canvas.addEventListener(name, publish);
  playBtn.addEventListener('click', publish);
  document.getElementById('breath').addEventListener('click', publish);
  new ResizeObserver(() => { if (innerWidth && innerHeight) resize(); }).observe(canvas);
  requestAnimationFrame(function start() {
    if (!innerWidth || !innerHeight) return requestAnimationFrame(start);
    resize();
    renderFrame(0);
    requestAnimationFrame(loop);
    tell('ready');
  });
}

function sceneSource(html, dragon) {
  let source = html;
  if (dragon) {
    const start = 'renderFrame(0);requestAnimationFrame(loop);';
    if (!source.includes(start)) throw Error('镜头版本不匹配');
    source = source.replace('</head>',
      '<style>#dragon-back,#full{display:none!important}nav{right:12px;bottom:12px}nav.away{opacity:.84!important}</style></head>');
    source = source.replace(start, () => validView.toString() + ';(' + connectDragon.toString() + ')();');
  }
  return source;
}

export function mountScene(item, query, update) {
  const $ = id => document.getElementById(id);
  const dragon = item.id === 'dragon-experiment';
  const hint = $('hint');
  const touch = matchMedia('(pointer:coarse)').matches;
  const gesture = touch ? '拖动旋转，双指缩放。' : '拖动旋转，滚轮缩放。';
  const island = touch ? '点 Begin journey，用左侧摇杆移动。' : '选择 Begin journey，使用 WASD 移动。';
  const stage = $('stage');
  stage.insertAdjacentHTML('beforeend', '<button id="launch" class="primary">▶　站内体验</button>');
  $('lesson').insertAdjacentHTML('beforeend', `
    <details id="rights" hidden><summary>作品与代码许可</summary>
      <p>${dragon ? '本站给作者的场景增加了定格、取景对照与视角分享。' : '原作由 ammosu 制作。'}</p>
      <pre id="license"></pre>
    </details>`);
  let view = {type: 'preview'};
  let frame;
  let ready = false;
  function sync(next) {
    view = next;
    const {type, value} = view;
    const lens = type === 'lens';
    const params = type === 'preview' ? {} : { [type]: type === 'play' ? 1 : value };
    update(params, lens ? '取景偏移 ' + value + '%' : type === 'pose' ? '自由视角' : '');
    if (ready) {
      hint.textContent = !dragon ? island : lens ? '已定格。拖动画面退出对照。' : gesture + ' 回转箭头可复位。';
    }
    if (!dragon) return;
    $('amount').value = lens ? value + '%' : '未定格';
    $('lens').value = lens ? value : 0;
    $('lens').setAttribute('aria-valuetext', lens ? value + '%' : '移动滑块开始特写对照');
    $('snippet').hidden = !lens;
    if (lens) $('snippet').textContent =
      `zoom = 2.14;  tx = ${Math.round(353 * value / 100)};  ty = ${Math.round(125 * value / 100)};`;
    for (const b of document.querySelectorAll('[data-lens]')) {
      b.setAttribute('aria-pressed', lens && +b.dataset.lens === value);
    }
  }
  function send() {
    if (ready && dragon) frame.contentWindow.postMessage(view, '*');
  }
  function loaded() {
    ready = true;
    sync(view);
    send();
  }
  async function launch(next) {
    sync(next);
    if (frame) return send();
    if ($('launch').disabled) return;
    $('launch').disabled = true;
    hint.textContent = '正在打开场景…';
    try {
      const response = await fetch('public/showcase/' + item.id + '.json');
      if (!response.ok) throw Error();
      const { html, license } = await response.json();
      const source = sceneSource(html, dragon);
      $('license').textContent = license;
      $('rights').hidden = false;
      frame = scenePlayer(source, item.title);
      if (!dragon) frame.onload = loaded;
      stage.replaceChildren(frame);
      setTimeout(() => {
        if (!ready) hint.textContent = '场景载入较慢。若设备不支持 WebGL，请尝试查看原作。';
      }, 9000);
    } catch {
      hint.textContent = '场景加载失败，可重试或查看原作。';
      $('launch').disabled = false;
    }
  }
  if (dragon) {
    $('controls').innerHTML = `
      <div class="line"><label for="lens">镜头拆解 · 2.14 倍</label>
        <button id="reset" class="copy">回到远景</button></div>
      <div class="choices"><button data-lens="0">只放大</button><button data-lens="100">作者构图</button></div>
      <div class="line"><input id="lens" type="range" min="0" max="100" aria-label="取景偏移">
        <output id="amount" for="lens"></output></div>
      <pre id="snippet" hidden></pre>`;
    $('lesson').insertAdjacentHTML('beforeend', `<details><summary>看懂这三行代码</summary>
      <p>作者在 detail() 里用 zoom 放大，用 tx 和 ty 移动画面。滑块只改变后两个数值，便于比较龙眼的位置。</p>
      <pre>zoom = 2.14;\ntx = 353;\nty = 125;</pre></details>`);
    hint.textContent = '选择「只放大」定格画面，或点「站内体验」自由旋转。';
    $('reset').onclick = () => launch({type: 'play'});
    $('lens').oninput = e => launch({type: 'lens', value: e.target.valueAsNumber});
    for (const b of document.querySelectorAll('[data-lens]')) {
      b.onclick = () => launch({type: 'lens', value: +b.dataset.lens});
    }
    window.addEventListener('message', e => {
      if (!frame || e.source !== frame.contentWindow) return;
      const {type, value} = e.data || {};
      if (type === 'ready' && !ready) loaded();
      else if (validView({type, value})) sync({type, value});
    });
  }
  $('launch').onclick = () => launch({type: 'play'});
  const pose = {type: 'pose', value: query.get('pose')?.split(',').map(Number)};
  if (dragon && /^(100|\d{1,2})$/.test(query.get('lens'))) launch({type: 'lens', value: +query.get('lens')});
  else if (dragon && validView(pose)) launch(pose);
  else if (query.get('play') === '1') launch({type: 'play'});
  else sync(view);
}
