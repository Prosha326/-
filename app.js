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
  $('time').textContent = format(now);
  if (currentLapCell) currentLapCell.textContent = format(now - lapsSum());
}

function tick() {
  renderTime();
  if (running) frame = requestAnimationFrame(tick);
}

function renderButtons() {
  $('startBtn').className = 'round ' + (running ? 'red' : 'green');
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

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((t) => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === tab.dataset.tab));
  });
});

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
  $('preview').style.whiteSpace = 'pre-line';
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
  ['Лондон', 'Europe/London'],
  ['Нью-Йорк', 'America/New_York'],
  ['Токио', 'Asia/Tokyo'],
];

function renderCities() {
  $('cities').innerHTML = cities.map(([name, timeZone]) => {
    const time = new Date().toLocaleTimeString('ru-RU', { timeZone, hour: '2-digit', minute: '2-digit' });
    return `<li><span class="city">${name}</span><span class="big">${time}</span></li>`;
  }).join('');
}
renderCities();
setInterval(renderCities, 1000);

/* ---------- Таймер ---------- */

for (const [id, max, initial] of [['th', 23, 0], ['tm', 59, 5], ['ts', 59, 0]]) {
  for (let i = 0; i <= max; i++) $(id).add(new Option(i, i, i === initial, i === initial));
}

let timerLeft = 0;
let timerEnd = 0;
let timerInterval = 0;

function renderTimer() {
  const left = timerEnd ? Math.max(0, timerEnd - Date.now()) : timerLeft;
  const s = Math.ceil(left / 1000);
  const h = Math.floor(s / 3600);
  $('timerTime').textContent = (h ? `${h}:` : '') + `${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  const active = timerEnd > 0 || timerLeft > 0;
  $('wheels').hidden = active;
  $('timerTime').hidden = !active;
  $('timerCancel').disabled = !active;
  $('timerStart').className = 'round ' + (timerEnd ? 'orange' : 'green');
  $('timerStart').firstElementChild.textContent = timerEnd ? 'Пауза' : timerLeft ? 'Дальше' : 'Старт';
  if (timerEnd && left === 0) stopTimer();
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
  } else {
    const ms = timerLeft || (($('th').value * 3600) + ($('tm').value * 60) + Number($('ts').value)) * 1000;
    if (!ms) return;
    timerEnd = Date.now() + ms;
    timerInterval = setInterval(renderTimer, 200);
  }
  renderTimer();
});
$('timerCancel').addEventListener('click', stopTimer);

/* ---------- Офлайн ---------- */

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
