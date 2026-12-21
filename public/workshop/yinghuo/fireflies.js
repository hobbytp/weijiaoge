const $ = selector => document.querySelector(selector);
const main = $('main'), canvas = $('canvas'), ctx = canvas.getContext('2d');
const sound = $('#sound'), score = $('#score'), replay = $('#replay');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-aspect-ratio: 1/1)');
const wideSpots = [[19,70],[31,82],[43,67],[56,79],[69,69],[81,81]];
const tallSpots = [[16,65],[26,79],[42,69],[55,80],[69,65],[83,78]];
const title = $('h1 span').textContent, hint = $('#hint').textContent;
let w, h, count, audio, volume, drag, last = 0;
const swarm = {}, target = {}, sparks = [];
const lamps = wideSpots.map((_, i) => {
  const button = document.createElement('button');
  button.className = 'lamp';
  button.setAttribute('aria-label', '第' + (i + 1) + '盏灯');
  button.style.setProperty('--delay', -i * .81 + 's');
  $('#lights').append(button);
  const lamp = {button};
  button.onclick = () => { aim(lamp.x, lamp.y); light(lamp); };
  return lamp;
});

function layout() {
  const dpr = Math.min(devicePixelRatio, 2);
  w = main.clientWidth;
  h = main.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  const spots = narrow.matches ? tallSpots : wideSpots;
  lamps.forEach(({button}, i) => {
    button.style.setProperty('--x', spots[i][0] + '%');
    button.style.setProperty('--y', spots[i][1] + '%');
  });
  for (const lamp of lamps) {
    const rect = lamp.button.getBoundingClientRect();
    lamp.x = rect.left + rect.width / 2;
    lamp.y = rect.top + rect.height * .44;
    lamp.r = Math.max(24, rect.width * .45);
  }
  aim(w * .48, h * .55);
  Object.assign(swarm, target);
}

function aim(x, y) {
  target.x = Math.max(0, Math.min(w, x));
  target.y = Math.max(0, Math.min(h, y));
}

function note(pitch, delay = 0) {
  if (!audio || sound.getAttribute('aria-pressed') !== 'true') return;
  const start = audio.currentTime + delay;
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = pitch;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(.09, start + .018);
  gain.gain.exponentialRampToValueAtTime(.0001, start + 1.6);
  osc.connect(gain).connect(volume);
  osc.start(start);
  osc.stop(start + 1.65);
}
sound.onclick = () => {
  if (!audio) {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.connect(audio.destination);
  }
  audio.resume();
  const enabled = sound.getAttribute('aria-pressed') !== 'true';
  sound.setAttribute('aria-pressed', enabled);
  volume.gain.value = enabled ? 1 : 0;
  sound.title = enabled ? '关闭音效' : '开启音效';
  note(523);
};

function light(lamp) {
  if (lamp.lit) return;
  lamp.lit = true;
  lamp.button.setAttribute('aria-pressed', 'true');
  note([392,440,523,587,659,784][count++]);
  if (!still.matches) {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * 2 * Math.PI, v = 35 + Math.random() * 90;
      sparks.push({x:lamp.x,y:lamp.y,vx:v*Math.cos(a),vy:v*Math.sin(a)-55,life:1});
    }
  }
  score.textContent = '已点亮 ' + count + ' / 6';
  if (count === lamps.length) {
    $('h1 span').textContent = '万家灯明';
    $('#hint').textContent = '夜路已明，萤火归山';
    note(1046, .25);
    note(1568, .5);
    replay.hidden = false;
  }
}

function reset() {
  drag = null;
  count = 0;
  sparks.length = 0;
  for (const lamp of lamps) {
    lamp.lit = false;
    lamp.button.setAttribute('aria-pressed', 'false');
  }
  $('h1 span').textContent = title;
  $('#hint').textContent = hint;
  score.textContent = '已点亮 0 / 6';
  replay.hidden = true;
  layout();
}
$('#again').onclick = replay.onclick = reset;

// Test the whole drag segment so a quick swipe cannot skip a lantern.
function guide(x, y, continuous) {
  const dx = x - target.x, dy = y - target.y;
  for (const lamp of lamps) {
    const projection = ((lamp.x-target.x)*dx + (lamp.y-target.y)*dy) / (dx*dx + dy*dy || 1);
    const t = continuous ? Math.max(0, Math.min(1, projection)) : 1;
    if (Math.hypot(target.x + t*dx - lamp.x, target.y + t*dy - lamp.y) < lamp.r) light(lamp);
  }
  aim(x, y);
}
main.onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0 || e.target.closest('#controls,footer')) return;
  drag = e.pointerId;
  main.setPointerCapture(drag);
  guide(e.clientX, e.clientY, false);
};
main.onpointermove = e => {
  if (e.pointerId === drag) guide(e.clientX, e.clientY, true);
};
// A touch fling can suppress the next tap on Replay. Keep two-finger zoom.
main.addEventListener('touchmove', e => {
  if (drag !== null && e.touches.length === 1 && e.cancelable) e.preventDefault();
}, {passive:false});
main.onlostpointercapture = () => { drag = null; };
const arrows = {ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0]};
window.onkeydown = e => {
  const direction = arrows[e.key];
  if (!direction || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  guide(target.x + direction[0]*24, target.y + direction[1]*24, true);
};
window.onresize = layout;
reset();

const glow = document.createElement('canvas');
glow.width = glow.height = 64;
const g = glow.getContext('2d');
const halo = g.createRadialGradient(32,32,0,32,32,32);
halo.addColorStop(0,'#fffde2');
halo.addColorStop(.12,'#ffeb77');
halo.addColorStop(.25,'#ffca4177');
halo.addColorStop(1,'#ffb72000');
g.fillStyle = halo;
g.fillRect(0,0,64,64);
function dot(x,y,r,opacity) {
  ctx.globalAlpha = opacity;
  ctx.drawImage(glow, x-r, y-r, r*2, r*2);
}

const motes = Array.from({length:85}, () => [Math.random(), Math.random(), Math.random()*6]);
function frame(now) {
  const dt = Math.min(.06, (now-last)/1000);
  last = now;
  const t = still.matches ? 0 : now/1000;
  const ease = still.matches ? 1 : 1 - Math.exp(-13*dt);
  swarm.x += (target.x-swarm.x)*ease;
  swarm.y += (target.y-swarm.y)*ease;
  ctx.clearRect(0,0,w,h);
  for (const [u,v,p] of motes) {
    const x = w*u + 22*Math.sin(p+t*.49);
    const y = h*(.52+v*.46) + 12*Math.cos(2*p+t*.71);
    dot(x,y,4+p*1.15,.48+.36*Math.sin(t*2+p));
  }
  const radius = Math.min(56, w*.08);
  for (let i=0; i<24; i++) {
    const a = i*2.4 + t*(.7+i%4*.13);
    const r = radius * (.58+.34*Math.sin(t*1.4+i*5));
    dot(swarm.x+r*Math.cos(a),swarm.y+r*.68*Math.sin(a*1.5),5+i%7,.68+.2*Math.sin(i+t*3));
  }
  dot(swarm.x,swarm.y,28,.95);
  for (let i=sparks.length-1; i>=0; i--) {
    const s = sparks[i];
    s.life -= dt;
    if (s.life <= 0) { sparks.splice(i,1); continue; }
    s.x += s.vx*dt;
    s.y += s.vy*dt;
    s.vy += dt*115;
    dot(s.x,s.y,9,s.life);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
