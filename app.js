'use strict';

const $ = (id) => document.getElementById(id);

/* ---------- Секретный номер ---------- */

const settings = {
  phone: localStorage.getItem('phone') || '',
  skipFirst: localStorage.getItem('skipFirst') !== '0',
};

// Номер -> пары цифр. При нечётном количестве первая пара начинается с 0.
function toPairs(phone, skipFirst) {
  let digits = phone.replace(/\D/g, '');
  if (skipFirst && digits.length === 11 && /^[78]/.test(digits)) digits = digits.slice(1);
  if (digits.length % 2) digits = '0' + digits;
  return digits.match(/\d\d/g) || [];
}

let pairs = toPairs(settings.phone, settings.skipFirst);
let step = 0; // сколько пар уже показано

// Ближайшее к ms время не меньше min, у которого сотые равны target.
function force(ms, min, target) {
  const base = Math.floor(ms / 1000) * 1000 + target * 10;
  return [base - 1000, base, base + 1000, base + 2000]
    .filter((t) => t >= min)
    .sort((a, b) => Math.abs(a - ms) - Math.abs(b - ms))[0];
}

// Подменяет сотые очередной парой, если номер ещё не кончился.
function rig(ms, min) {
  if (step >= pairs.length) return ms;
  return force(ms, min, Number(pairs[step++]));
}

/* ---------- Секундомер ---------- */

let running = false;
let startedAt = 0;
let saved = 0;      // накоплено до последнего «Старт»
let laps = [];      // длительности завершённых кругов
let frame = 0;

const total = () => (running ? saved + Date.now() - startedAt : saved);
const lapsSum = () => laps.reduce((a, b) => a + b, 0);
const pad = (n) => String(n).padStart(2, '0');

function format(ms) {
  const cs = Math.floor(ms / 10);
  const s = Math.floor(cs / 100);
  const m = Math.floor(s / 60);
  const head = m >= 60 ? `${Math.floor(m / 60)}:${pad(m % 60)}` : pad(m);
  return `${head}:${pad(s % 60)},${pad(cs % 100)}`;
}

function lapRow(number, ms, cls = '') {
  return `<li class="${cls}"><span>Круг ${number}</span><span>${format(ms)}</span></li>`;
}

let currentLapCell = null;

function renderLaps() {
  if (!running && saved === 0) {
    $('laps').innerHTML = '';
    currentLapCell = null;
    return;
  }
  const best = Math.min(...laps);
  const worst = Math.max(...laps);
  let html = lapRow(laps.length + 1, total() - lapsSum());
  for (let i = laps.length - 1; i >= 0; i--) {
    const cls = laps.length < 2 ? '' : laps[i] === best ? 'best' : laps[i] === worst ? 'worst' : '';
    html += lapRow(i + 1, laps[i], cls);
  }
  $('laps').innerHTML = html;
  currentLapCell = $('laps').firstElementChild.lastElementChild;
}

function renderTime() {
  const now = total();
  const text = format(now);
  const resize = text.length !== $('time').textContent.length;
  $('time').textContent = text;
  if (resize) fitTime();
  renderFace(now, now - lapsSum());
  if (currentLapCell) currentLapCell.textContent = format(now - lapsSum());
}

function tick() {
  renderTime();
  if (running) frame = requestAnimationFrame(tick);
}

/* ---------- Циферблат (вторая страница) ---------- */

const polar = (cx, cy, r, turn) => [cx + r * Math.sin(turn * 2 * Math.PI), cy - r * Math.cos(turn * 2 * Math.PI)];
const line = (cx, cy, r1, r2, turn, color, width) => {
  const [x1, y1] = polar(cx, cy, r1, turn);
  const [x2, y2] = polar(cx, cy, r2, turn);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
};
const label = (cx, cy, r, turn, text, size) => {
  const [x, y] = polar(cx, cy, r, turn);
  return `<text x="${x}" y="${y}" font-size="${size}">${text}</text>`;
};

(function buildFace() {
  let svg = '';
  for (let i = 0; i < 240; i++) {
    const major = i % 20 === 0;
    const mid = i % 4 === 0;
    svg += line(197, 205, major ? 120 : mid ? 121 : 124, 130, i / 240, major ? '#fff' : mid ? '#8e8e93' : '#55555a', major ? 1.8 : 1.2);
  }
  for (let i = 1; i <= 12; i++) svg += label(197, 205, 101, i / 12, i * 5, 21);
  for (let i = 0; i < 60; i++) svg += line(197, 159, i % 10 === 0 ? 30 : 32, 36, i / 60, i % 10 === 0 ? '#fff' : '#636366', 0.8);
  for (let i = 1; i <= 6; i++) svg += label(197, 159, 20, i / 6, i * 5, 11);
  svg += '<text id="faceTime" x="197" y="257" font-size="17">00:00,00</text>';
  svg += '<g id="minHand"><line x1="197" y1="159" x2="197" y2="123" stroke="#ff9230" stroke-width="2"/></g><circle cx="197" cy="159" r="2.5" fill="#ff9230"/>';
  svg += '<g id="lapHand" display="none"><line x1="197" y1="230" x2="197" y2="77" stroke="#0a84ff" stroke-width="1.8"/></g>';
  svg += '<g id="secHand"><line x1="197" y1="230" x2="197" y2="75" stroke="#ff9230" stroke-width="1.8"/></g>';
  svg += '<circle cx="197" cy="205" r="3" fill="#000" stroke="#ff9230" stroke-width="1.8"/>';
  $('face').innerHTML = svg;
})();

function renderFace(now, lap) {
  $('faceTime').textContent = format(now);
  $('secHand').setAttribute('transform', `rotate(${(now % 60000) * 0.006} 197 205)`);
  $('lapHand').setAttribute('transform', `rotate(${(lap % 60000) * 0.006} 197 205)`);
  $('lapHand').setAttribute('display', laps.length ? 'inline' : 'none');
  $('minHand').setAttribute('transform', `rotate(${(now % 1800000) * 0.0002} 197 159)`);
}

// Подгоняет крупные цифры под ширину, как в оригинале (343 pt из 393).
function fitTime() {
  const el = $('time');
  const width = el.offsetWidth;
  if (!width) return;
  const size = parseFloat(getComputedStyle(el).fontSize);
  const app = $('app').clientWidth;
  el.style.fontSize = Math.min(size * (app * 343 / 393) / width, app * 96 / 393) + 'px';
}
window.addEventListener('resize', fitTime);

$('pager').addEventListener('scroll', () => {
  const page = Math.round($('pager').scrollLeft / $('pager').clientWidth);
  [...$('dots').children].forEach((dot, i) => dot.classList.toggle('on', i === page));
});

function renderButtons() {
  $('startBtn').className = 'round right ' + (running ? 'red' : 'green');
  $('startBtn').firstElementChild.textContent = running ? 'Стоп' : 'Старт';
  $('lapBtn').firstElementChild.textContent = !running && saved > 0 ? 'Сброс' : 'Круг';
  $('lapBtn').disabled = !running && saved === 0;
}

function startStop() {
  if (running) {
    const min = Math.max(lapsSum(), saved) + 10;
    saved = rig(total(), min);
    running = false;
    cancelAnimationFrame(frame);
  } else {
    startedAt = Date.now();
    running = true;
  }
  renderButtons();
  renderLaps();
  tick();
}

function lapReset() {
  if (running) {
    const done = lapsSum();
    const current = total() - done;
    const lap = rig(current, 10);
    // Сдвигаем общий отсчёт, чтобы он сходился с суммой кругов.
    startedAt -= lap - current;
    laps.push(lap);
  } else {
    saved = 0;
    laps = [];
  }
  renderButtons();
  renderLaps();
  renderTime();
}

// pointerdown срабатывает в момент касания, как в настоящем секундомере.
function onPress(el, action) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && !el.disabled) action();
  });
  // Клавиатура (для проверки на компьютере).
  el.addEventListener('click', (e) => { if (e.detail === 0) action(); });
}
onPress($('startBtn'), startStop);
onPress($('lapBtn'), lapReset);

/* ---------- Вкладки и секретный вход в настройки ---------- */

const tabs = document.querySelectorAll('nav button');
let holdTimer = 0;

function showTab(tab) {
  tabs.forEach((t) => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === tab.dataset.tab));
  // Подсветка под активной вкладкой не выходит за края панели.
  const x = Math.max(4, Math.min(351 - 106, Number(tab.style.getPropertyValue('--c')) - 51));
  $('thumb').style.transform = `translateX(calc(${x} * var(--u)))`;
  if (tab.dataset.tab === 'timer') showWheels();
  if (tab.dataset.tab === 'stopwatch') fitTime();
}
tabs.forEach((tab) => tab.addEventListener('click', () => showTab(tab)));

// Долгое нажатие (1,2 с) на вкладку «Секундомер» открывает настройки.
const secret = document.querySelector('nav [data-tab="stopwatch"]');
secret.addEventListener('pointerdown', () => { holdTimer = setTimeout(openSettings, 1200); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((type) =>
  secret.addEventListener(type, () => clearTimeout(holdTimer)));
document.addEventListener('contextmenu', (e) => e.preventDefault());

function renderPreview() {
  const list = toPairs($('phone').value, $('skipFirst').checked);
  $('preview').textContent = list.length
    ? `Нажатий: ${list.length}\n${list.join(' → ')}`
    : 'Фокус выключен';
}

function openSettings() {
  $('phone').value = settings.phone;
  $('skipFirst').checked = settings.skipFirst;
  renderPreview();
  $('sheet').hidden = false;
}

$('phone').addEventListener('input', renderPreview);
$('skipFirst').addEventListener('change', renderPreview);
$('cancelSettings').addEventListener('click', () => { $('sheet').hidden = true; });
$('saveSettings').addEventListener('click', () => {
  settings.phone = $('phone').value;
  settings.skipFirst = $('skipFirst').checked;
  localStorage.setItem('phone', settings.phone);
  localStorage.setItem('skipFirst', settings.skipFirst ? '1' : '0');
  pairs = toPairs(settings.phone, settings.skipFirst);
  step = 0;
  $('phone').blur();
  $('sheet').hidden = true;
});

/* ---------- Мировые часы ---------- */

const cities = [
  ['Москва', 'Europe/Moscow'],
  ['Калининград', 'Europe/Kaliningrad'],
  ['Омск', 'Asia/Omsk'],
  ['Екатеринбург', 'Asia/Yekaterinburg'],
];

function renderCities() {
  const now = new Date();
  now.setSeconds(0, 0);
  $('cities').innerHTML = cities.map(([name, timeZone]) => {
    const there = new Date(now.toLocaleString('en-US', { timeZone }));
    const hours = Math.round((there - now) / 360000) / 10;
    const days = Math.round((new Date(there).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
    const day = days > 0 ? 'Завтра' : days < 0 ? 'Вчера' : 'Сегодня';
    const time = `${pad(there.getHours())}:${pad(there.getMinutes())}`;
    return `<li><div><div class="sub">${day}, ${hours < 0 ? '' : '+'}${String(hours).replace('.', ',')} Ч</div><div class="city">${name}</div></div><span class="big">${time}</span></li>`;
  }).join('');
}
renderCities();
setInterval(renderCities, 1000);

/* ---------- Будильники ---------- */

$('alarmList').innerHTML = ['00:45', '01:00', '01:30', '02:00', '07:00', '07:30']
  .map((t) => `<li><div><div class="big">${t}</div><div class="sub">Будильник</div></div><input type="checkbox" class="switch" aria-label="${t}"></li>`)
  .join('');
$('alarmList').addEventListener('change', (e) => e.target.closest('li').classList.toggle('on', e.target.checked));

/* ---------- Таймеры ---------- */

const wheels = [['th', 23], ['tm', 59], ['ts', 59]];
const picked = { th: 0, tm: 7, ts: 0 };
const itemHeight = (wheel) => wheel.firstElementChild.getBoundingClientRect().height;

for (const [id, max] of wheels) {
  const wheel = $(id);
  wheel.innerHTML = Array.from({ length: max + 1 }, (_, i) => `<div>${i}</div>`).join('');
  wheel.children[picked[id]].classList.add('sel');
  wheel.addEventListener('scroll', () => {
    if (!wheel.offsetHeight) return;
    const i = Math.max(0, Math.min(max, Math.round(wheel.scrollTop / itemHeight(wheel))));
    if (i === picked[id]) return;
    wheel.children[picked[id]].classList.remove('sel');
    wheel.children[i].classList.add('sel');
    picked[id] = i;
  });
}

function showWheels() {
  for (const [id] of wheels) if ($(id).offsetHeight) $(id).scrollTop = picked[id] * itemHeight($(id));
}

const PLAY = '<svg viewBox="0 0 24 24"><path d="M6 3.5q0-1.5 1.4-.8l13 8q1.200.8 0 1.600l-13 8q-1.400.700-1.400-.800z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="5" height="18" rx="1.500"/><rect x="14" y="3" width="5" height="18" rx="1.500"/></svg>';

$('recent').innerHTML = [7, 15, 10, 1]
  .map((m) => `<li><div><div class="big">${m}:00</div><div class="sub">${m} мин</div></div><button class="circle play" data-min="${m}" aria-label="Старт ${m} мин">${PLAY}</button></li>`)
  .join('');

let timerLeft = 0;
let timerEnd = 0;
let timerInterval = 0;

function renderTimer() {
  const left = timerEnd ? Math.max(0, timerEnd - Date.now()) : timerLeft;
  const s = Math.ceil(left / 1000);
  const h = Math.floor(s / 3600);
  $('timerTime').textContent = (h ? `${h}:` : '') + `${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  const active = timerEnd > 0 || timerLeft > 0;
  const wasHidden = $('wheels').hidden;
  $('wheels').hidden = active;
  $('timerTime').hidden = !active;
  if (wasHidden && !active) showWheels();
  $('timerCancel').disabled = !active;
  $('timerStart').classList.toggle('pause', timerEnd > 0);
  $('timerStart').innerHTML = timerEnd ? PAUSE : PLAY;
  if (timerEnd && left === 0) stopTimer();
}

function runTimer(ms) {
  clearInterval(timerInterval);
  timerLeft = 0;
  timerEnd = Date.now() + ms;
  timerInterval = setInterval(renderTimer, 200);
  renderTimer();
}

function stopTimer() {
  clearInterval(timerInterval);
  timerEnd = timerLeft = 0;
  renderTimer();
}

$('timerStart').addEventListener('click', () => {
  if (timerEnd) {
    timerLeft = timerEnd - Date.now();
    timerEnd = 0;
    clearInterval(timerInterval);
    renderTimer();
  } else {
    const ms = timerLeft || (picked.th * 3600 + picked.tm * 60 + picked.ts) * 1000;
    if (ms) runTimer(ms);
  }
});
$('timerCancel').addEventListener('click', stopTimer);
$('recent').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  runTimer(button.dataset.min * 60000);
  $('timer').scrollTop = 0;
});
renderTimer();
renderTime();
showTab(document.querySelector('nav button.active'));

/* ---------- Офлайн ---------- */

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
