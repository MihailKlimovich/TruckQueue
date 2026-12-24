/* eslint-disable no-console */
'use strict';

const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#eef5f2');
}

const demoId = new URLSearchParams(window.location.search).get('userId');

let state = null;
let borderCheckpoints = [];
let currentCarId = null;

async function api(path, opts) {
  const headers = { 'Content-Type': 'application/json' };
  if (tg && tg.initData) headers['X-Telegram-Init-Data'] = tg.initData;
  if (demoId) headers['X-Demo-User-Id'] = demoId;
  const res = await fetch(path, { ...opts, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (res.status === 401) {
      throw new Error('Откройте приложение заново через меню бота в Telegram.');
    }
    throw new Error(err.error || 'HTTP ' + res.status);
  }
  return res.json();
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

let toastTimer = null;
function toast(message) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function statusInfo(car) {
  if (car.status === 'called') return { text: 'вызвана в ПП', cls: 'called' };
  if (car.status === 'passed') return { text: 'проехала', cls: 'passed' };
  if (car.position != null) return { text: 'в очереди · поз. ' + car.position, cls: 'waiting' };
  return { text: 'вне очереди', cls: 'idle' };
}

function fmtDuration(days) {
  if (days == null || !isFinite(days) || days < 0) return 'нет данных';
  if (days > 0 && days * 24 < 1) return 'меньше часа';
  const totalHours = Math.round(days * 24);
  const d = Math.floor(totalHours / 24);
  const h = totalHours % 24;
  if (d <= 0) return h + ' ч';
  return d + ' дн ' + h + ' ч';
}

function forecastDetails(b) {
  const lines = [escapeHtml(b.forecastNote)];
  if (b.minDays != null && fmtDuration(b.minDays) !== fmtDuration(b.maxDays)) {
    lines.push('При разном темпе ' + fmtDuration(b.minDays) + ' — ' + fmtDuration(b.maxDays));
  }
  if (b.correctionFactor != null && b.correctionFactor !== 1) {
    lines.push('Поправка по уточнениям ×' + b.correctionFactor.toFixed(2));
  }
  return '<div class="border-car-info">' + lines.join('<br>') + '</div>';
}

function borderMain(car) {
  const b = car.border;
  if (b.estimatedPos == null) {
    return '<div class="border-name">' + escapeHtml(b.checkpointName) + '</div>' + forecastDetails(b);
  }
  const progress =
    b.countTruck > 0
      ? Math.max(0, Math.min(100, Math.round((1 - b.estimatedPos / b.countTruck) * 100)))
      : 0;
  return (
    '<div class="border-main">' +
    '<div class="border-wait">' + (b.estimateDays == null ? 'Срок неизвестен' : '≈ ' + fmtDuration(b.estimateDays)) + '</div>' +
    '<div class="border-pos">≈ ' + b.estimatedPos + ' из ' + b.countTruck + '</div>' +
    '</div>' +
    '<div class="progress"><div class="progress-fill" style="width:' + progress + '%"></div></div>' +
    '<div class="border-meta">' +
    '<span>🇧🇾 ' + escapeHtml(b.checkpointName) + '</span>' +
    '<span>🕐 ' + escapeHtml(b.estimateByText || '—') + '</span>' +
    '<span>🇵🇱 ' + escapeHtml(b.estimatePlText || '—') + '</span>' +
    '</div>' + forecastDetails(b)
  );
}

function borderSetup(car) {
  const options = borderCheckpoints
    .map(
      (cp) =>
        '<option value="' + escapeHtml(cp.checkpointId) + '"' +
        (car.checkpointId === cp.checkpointId ? ' selected' : '') + '>' +
        escapeHtml(cp.name) + '</option>',
    )
    .join('');
  return (
    '<div class="border-setup">' +
    '<select class="border-select" data-id="' + car.id + '">' + options + '</select>' +
    '<input class="border-pos-input" data-id="' + car.id + '" inputmode="numeric" ' +
    'placeholder="Место" aria-label="Текущее место в очереди" />' +
    '<button class="add-btn border-save" data-id="' + car.id + '">ОК</button>' +
    '</div>'
  );
}

function render(newState) {
  state = newState;
  document.getElementById('statFleet').textContent = state.stats.fleet;
  document.getElementById('statQueue').textContent = state.stats.waiting;
  document.getElementById('statCalled').textContent = state.stats.called;

  const list = document.getElementById('carsList');
  list.innerHTML = '';

  const empty = document.getElementById('emptyState');
  if (state.cars.length === 0) {
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    for (const car of state.cars) {
      list.appendChild(carCard(car));
    }
  }

  window.applyCarPreferences?.();
  renderMyBorder();
  if (currentCarId != null) renderCarDetail();
}

function carCard(car) {
  const div = document.createElement('div');
  div.className = 'card car-card';
  div.setAttribute('data-id', car.id);
  const si = car.border
    ? { text: 'прогноз', cls: 'inqueue' }
    : statusInfo(car);
  div.innerHTML =
    '<div class="car-top">' +
    '<div class="plate"><span class="plate-eu">' + escapeHtml(car.countryCode) + '</span>' +
    '<span class="plate-text">' + escapeHtml(car.plate) + '</span></div>' +
    '<span class="status ' + si.cls + '">' + si.text + '</span>' +
    '<button class="remove" data-id="' + car.id + '" title="Удалить" aria-label="Удалить машину"><i class="icon trash"></i></button>' +
    '</div>' +
    (car.border ? borderMain(car) : borderSetup(car)) +
    '<label class="toggle">' +
    '<input type="checkbox" data-id="' + car.id + '"' + (car.notify ? ' checked' : '') + '>' +
    '<span class="switch"></span>' +
    '<span><i class="icon phone"></i>Уведомления Telegram</span>' +
    '</label>';
  return div;
}

async function loadState() {
  try {
    const state = await api('/api/state');
    render(state);
  } catch (err) {
    toast('Не удалось загрузить данные: ' + err.message);
  }
}

async function addPlates(platesText) {
  try {
    const state = await api('/api/cars', {
      method: 'POST',
      body: JSON.stringify({ plates: platesText }),
    });
    render(state);
    if (state.added > 0) toast('✅ Добавлено: ' + state.added);
    else if (state.existed > 0) toast('Эти номера уже в парке');
  } catch (err) {
    toast('Ошибка: ' + err.message);
  }
}

function plateInputValue(input) {
  return input.value.trim();
}

function addExtraInput() {
  const wrap = document.createElement('div');
  wrap.className = 'plate-input-wrap';
  wrap.innerHTML =
    '<span class="plate-eu">EU</span>' +
    '<input class="plate-input" aria-label="Дополнительный номер" placeholder="WX 1234A" autocomplete="off" />';
  document.getElementById('extraInputs').appendChild(wrap);
  wrap.querySelector('input').focus();
}

document.getElementById('addBtn').addEventListener('click', async () => {
  const value = plateInputValue(document.getElementById('plateInput'));
  const extras = Array.from(document.querySelectorAll('#extraInputs .plate-input'))
    .map(plateInputValue)
    .filter(Boolean);
  const all = [value, ...extras].filter(Boolean);
  if (all.length === 0) {
    toast('Введите номер машины');
    return;
  }
  await addPlates(all.join(', '));
  document.getElementById('plateInput').value = '';
  document.getElementById('extraInputs').innerHTML = '';
});

document.getElementById('moreBtn').addEventListener('click', addExtraInput);

document.getElementById('listBtn').addEventListener('click', () => {
  document.getElementById('listArea').classList.toggle('hidden');
});

document.getElementById('listAddBtn').addEventListener('click', async () => {
  const text = document.getElementById('listTextarea').value;
  if (!text.trim()) {
    toast('Введите номера');
    return;
  }
  await addPlates(text);
  document.getElementById('listTextarea').value = '';
  document.getElementById('listArea').classList.add('hidden');
});

document.getElementById('carsList').addEventListener('click', async (event) => {
  const saveBtn = event.target.closest('.border-save');
  if (saveBtn) {
    const id = Number(saveBtn.getAttribute('data-id'));
    const card = saveBtn.closest('.car-card');
    const checkpointId = card.querySelector('.border-select').value;
    const posRaw = card.querySelector('.border-pos-input').value.trim();
    const queuePos = posRaw ? Number(posRaw) : null;
    if (queuePos != null && (!Number.isSafeInteger(queuePos) || queuePos < 1 || queuePos > 999999)) {
      toast('Введите место от 1 до 999999');
      return;
    }
    try {
      const newState = await api('/api/border-config', {
        method: 'POST',
        body: JSON.stringify({ carId: id, checkpointId, queuePos }),
      });
      render(newState);
      toast('✅ Сохранено');
    } catch (err) {
      toast('Ошибка: ' + err.message);
    }
    return;
  }

  const btn = event.target.closest('.remove');
  if (!btn) {
    const card = event.target.closest('.car-card');
    if (card && !event.target.closest('button, input, select, label')) {
      openCarDetail(Number(card.getAttribute('data-id')));
    }
    return;
  }
  const id = btn.getAttribute('data-id');
  try {
    const state = await api('/api/remove', {
      method: 'POST',
      body: JSON.stringify({ carId: Number(id) }),
    });
    render(state);
    toast('🗑 Машина убрана');
  } catch (err) {
    toast('Ошибка: ' + err.message);
  }
});

document.getElementById('carsList').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    const input = event.target.closest('.border-pos-input');
    if (input) {
      event.preventDefault();
      input.closest('.car-card').querySelector('.border-save').click();
    }
  }
});

document.getElementById('carsList').addEventListener('change', async (event) => {
  const input = event.target;
  if (input.type !== 'checkbox') return;
  const id = input.getAttribute('data-id');
  try {
    const state = await api('/api/notify', {
      method: 'POST',
      body: JSON.stringify({ carId: Number(id), value: input.checked }),
    });
    render(state);
    toast(input.checked ? '🔔 Уведомления включены' : '🔕 Уведомления выключены');
  } catch (err) {
    toast('Ошибка: ' + err.message);
    loadState();
  }
});

document.getElementById('plateInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    document.getElementById('addBtn').click();
  }
});

/* --- Вкладка «Очереди»: данные границы --- */

function switchView(view, scrollTop = 0) {
  currentCarId = null;
  document.getElementById('viewFleet').classList.toggle('hidden', view !== 'fleet');
  document.getElementById('viewBorder').classList.toggle('hidden', view !== 'border');
  document.getElementById('viewCar').classList.add('hidden');
  document.querySelector('.bottom-nav').classList.remove('hidden');
  document.querySelectorAll('.nav-item[data-view]').forEach((item) => {
    item.classList.toggle('active', item.getAttribute('data-view') === view);
  });
  window.scrollTo(0, scrollTop);
  if (view === 'border') {
    loadBorder();
  }
}

document.querySelectorAll('.nav-item[data-view]').forEach((item) => {
  item.addEventListener('click', () => switchView(item.getAttribute('data-view')));
});

async function loadBorder() {
  try {
    const data = await api('/api/border');
    borderCheckpoints = data.checkpoints || [];
    renderBorderCheckpoints(data);
    renderMyBorder();
    if (state) render(state);
  } catch (err) {
    document.getElementById('borderUpdated').textContent =
      'Не удалось загрузить: ' + err.message;
  }
}

const portal = document.getElementById('portal');
portal.addEventListener('toggle', () => {
  const frame = portal.querySelector('iframe');
  if (portal.open) frame.src = document.getElementById('portalLink').href;
  else frame.removeAttribute('src');
});

function checkpointDetails(cp) {
  const d = cp.details || {};
  const rows = [
    ['Грузовые', cp.countTruck, cp.truckLastHour, cp.truckLastDay],
    ['Легковые', d.countCar, d.carLastHour, d.carLastDay],
    ['Автобусы', d.countBus, d.busLastHour, d.busLastDay],
    ['Мотоциклы', d.countMotorcycle, d.motorcycleLastHour, d.motorcycleLastDay],
  ];
  const breakdown = [
    ['Всего в очереди', d.countAll],
    ['Живая очередь', cp.countLive],
    ['Приоритетные', cp.countPriority],
    ['Бронирования', d.countBookings],
    ['Прошли контроль (SCC)', d.countPassedSCC],
  ];
  return `
    <details class="checkpoint-details">
      <summary>Все виды транспорта и контакты</summary>
      <table>
        <caption>Очередь и пропуск транспорта</caption>
        <thead><tr><th>Транспорт</th><th>Сейчас</th><th>За час</th><th>За сутки</th></tr></thead>
        <tbody>${rows.map(([label, total, hour, day]) =>
          `<tr><th scope="row">${label}</th><td>${total ?? '—'}</td><td>${hour ?? '—'}</td><td>${day ?? '—'}</td></tr>`
        ).join('')}</tbody>
      </table>
      <dl>${breakdown.map(([label, value]) =>
        `<div><dt>${label}</dt><dd>${value ?? '—'}</dd></div>`).join('')}</dl>
      <p>${escapeHtml(d.address || '')}</p>
      <p>${escapeHtml(d.phone || '')}</p>
      <small>Белтаможсервис · ${escapeHtml(cp.updatedAt)} UTC</small>
    </details>`;
}

function renderBorderCheckpoints(data) {
  const updated = document.getElementById('borderUpdated');
  if (!data.checkpoints || data.checkpoints.length === 0) {
    updated.textContent = 'Данные ещё не загружены — подождите немного.';
  } else {
    updated.textContent = 'Обновлено: ' + (data.updatedAt ? data.updatedAt + ' UTC' : '—');
  }

  const list = document.getElementById('borderList');
  const expanded = new Set([...list.querySelectorAll('details[open]')].map(el => el.dataset.id));
  list.innerHTML = '';
  for (const cp of data.checkpoints || []) {
    const est = cp.estimateDays != null ? '≈ ' + fmtDuration(cp.estimateDays) : '—';
    const plWait = cp.plWaitHours ? escapeHtml(cp.plWaitHours) + ' ч' : '—';
    const card = document.createElement('div');
    card.className = 'card border-card';
    card.innerHTML =
      '<div class="border-name">📍 ' + escapeHtml(cp.name) + '</div>' +
      '<div class="border-stats">' +
      '<div class="border-stat"><div class="border-stat-num">' + cp.countTruck + '</div>' +
      '<div class="border-stat-label">грузовиков</div></div>' +
      '<div class="border-stat"><div class="border-stat-num">' + est + '</div>' +
      '<div class="border-stat-label">прогноз</div></div>' +
      '<div class="border-stat"><div class="border-stat-num">' + plWait + '</div>' +
      '<div class="border-stat-label">🇵🇱 Польша</div></div>' +
      '</div>' +
      forecastDetails(cp) +
      checkpointDetails(cp);
    const details = card.querySelector('details');
    details.dataset.id = cp.checkpointId;
    details.open = expanded.has(cp.checkpointId);
    list.appendChild(card);
  }
}

function renderMyBorder() {
  const list = document.getElementById('myBorderList');
  if (!list) return;
  list.innerHTML = '';
  const cars = (state && state.cars) || [];
  if (cars.length === 0) {
    list.innerHTML = '<div class="empty-text">Добавьте машину во вкладке «Автопарк».</div>';
    return;
  }
  for (const car of cars) {
    list.appendChild(myBorderCard(car));
  }
}

function myBorderCard(car) {
  const div = document.createElement('div');
  div.className = 'my-border-card';
  const options = borderCheckpoints
    .map(
      (cp) =>
        '<option value="' + escapeHtml(cp.checkpointId) + '"' +
        (car.checkpointId === cp.checkpointId ? ' selected' : '') + '>' +
        escapeHtml(cp.name) + '</option>',
    )
    .join('');
  const info = car.border
    ? '📍 ' + escapeHtml(car.border.checkpointName) +
      '<br>Введено № ' + car.border.queuePos + ' · ' + escapeHtml(fmtDateTime(car.queuePosAt)) +
      (car.border.estimatedPos == null ? '' : '<br>Прогноз ≈ № ' + car.border.estimatedPos) +
      (car.border.estimateDays == null ? '' : ' · ≈ ' + fmtDuration(car.border.estimateDays)) +
      forecastDetails(car.border)
    : 'Позиция в очереди не задана';
  div.innerHTML =
    '<div class="car-top"><div class="plate">' +
    '<span class="plate-eu">' + escapeHtml(car.countryCode) + '</span>' +
    '<span class="plate-text">' + escapeHtml(car.plate) + '</span></div></div>' +
    '<div class="border-car-info">' + info + '</div>' +
    '<div class="border-config-row">' +
    '<select class="border-select" data-id="' + car.id + '">' + options + '</select>' +
    '<input class="border-pos-input" data-id="' + car.id + '" inputmode="numeric" ' +
    'placeholder="Место" aria-label="Текущее место в очереди" />' +
    '<button class="add-btn border-save" data-id="' + car.id + '">ОК</button>' +
    '</div>';
  return div;
}

document.getElementById('myBorderList').addEventListener('click', async (event) => {
  const btn = event.target.closest('.border-save');
  if (!btn) return;
  const id = Number(btn.getAttribute('data-id'));
  const card = btn.closest('.my-border-card');
  const checkpointId = card.querySelector('.border-select').value;
  const queuePos = Number(card.querySelector('.border-pos-input').value);
  if (!Number.isSafeInteger(queuePos) || queuePos < 1 || queuePos > 999999) {
    toast('Введите текущее место в очереди');
    return;
  }
  try {
    const newState = await api('/api/border-config', {
      method: 'POST',
      body: JSON.stringify({ carId: id, checkpointId, queuePos }),
    });
    render(newState);
    toast('✅ Сохранено');
  } catch (err) {
    toast('Ошибка: ' + err.message);
  }
});

document.getElementById('myBorderList').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    const input = event.target.closest('.border-pos-input');
    if (input) {
      event.preventDefault();
      input.closest('.my-border-card').querySelector('.border-save').click();
    }
  }
});

/* --- Детальная страница машины --- */

const DOC_DEFS = [
  { key: 'insurance', icon: '🛡', label: 'Страховка ОС' },
  { key: 'greenCard', icon: '💳', label: 'Зелёная карта' },
  { key: 'truckInspection', icon: '🔧', label: 'Техосмотр тягача' },
  { key: 'trailerInspection', icon: '🚛', label: 'Техосмотр прицепа' },
  { key: 'customs', icon: '📄', label: 'Таможн. свидетельство' },
  { key: 'tachograph', icon: '⏱', label: 'Поверка тахографа' },
];

function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (isNaN(d.getTime())) return value;
  const p = (n) => String(n).padStart(2, '0');
  return (
    p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) +
    ' ' + p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear()
  );
}

function fmtDateShort(value) {
  if (!value) return '';
  const parts = String(value).split('-');
  if (parts.length !== 3) return value;
  return parts[2] + '.' + parts[1] + '.' + parts[0];
}

function detailStatus(car) {
  if (car.status === 'called') return 'Вызван в ПП';
  if (car.status === 'passed') return 'Проехал';
  if (car.border) return 'Расчётная позиция';
  return 'Не в очереди';
}

function getCurrentCar() {
  return (state && state.cars.find((c) => c.id === currentCarId)) || null;
}

let fleetScrollTop = 0;

function openCarDetail(carId) {
  fleetScrollTop = window.scrollY;
  currentCarId = carId;
  document.getElementById('viewFleet').classList.add('hidden');
  document.getElementById('viewBorder').classList.add('hidden');
  document.getElementById('viewCar').classList.remove('hidden');
  document.querySelector('.bottom-nav').classList.add('hidden');
  renderCarDetail();
  window.scrollTo(0, 0);
}

function closeCarDetail() {
  switchView('fleet', fleetScrollTop);
}

function renderCarDetail() {
  const view = document.getElementById('viewCar');
  const car = getCurrentCar();
  if (!car) {
    view.innerHTML = '';
    return;
  }
  const b = car.border;
  const status = detailStatus(car);
  const statusCls = b
    ? 'inqueue'
    : car.status === 'called'
      ? 'called'
      : car.status === 'passed'
        ? 'passed'
        : 'idle';
  const regTime = fmtDateTime(car.queuePosAt);
  const queueLine = b && b.estimatedPos != null
    ? '🇧🇾 ' + escapeHtml(b.checkpointName) + ' · ' + b.estimatedPos + ' из ' + b.countTruck
    : '—';
  const expectedLine = b && b.estimateDays != null
    ? '≈ ' + fmtDuration(b.estimateDays) + ' · ' + escapeHtml(b.estimateByText || '—') +
      ' · 🇵🇱 ' + escapeHtml(b.estimatePlText || '—')
    : '—';

  const queueBlock = b
    ? '<div class="card">' +
      '<div class="detail-status-row"><span class="status ' + statusCls + '">' + status + '</span></div>' +
      borderMain(car) +
      '<div class="official-check"><a href="https://mon.declarant.by/zone" target="_blank" rel="noopener noreferrer">Проверить вызов у Белтаможсервиса ↗</a></div>' +
      '</div>'
    : '<div class="card"><div class="detail-status-row"><span class="status ' + statusCls + '">' + status + '</span></div></div>';

  const docs = DOC_DEFS.map((d) => {
    const val = (car.documents && car.documents[d.key]) || '';
    return (
      '<div class="doc-row" data-key="' + d.key + '">' +
      '<span class="doc-icon">' + d.icon + '</span>' +
      '<span class="doc-label">' + d.label + '</span>' +
      (val
        ? '<span class="doc-value">' + fmtDateShort(val) + '</span>' +
          '<button class="link-btn doc-set" data-key="' + d.key + '">Изменить</button>'
        : '<span class="doc-value empty">не указан</span>' +
          '<button class="link-btn doc-set" data-key="' + d.key + '">Указать</button>') +
      '</div>'
    );
  }).join('');

  const segModes = [
    { mode: 'default', label: 'Как у всех' },
    { mode: 'custom', label: 'Вызов всегда' },
    { mode: 'off', label: 'Не оповещать' },
  ];
  const seg = segModes
    .map(
      (s) =>
        '<button class="seg-btn' + (car.notifyMode === s.mode ? ' active' : '') +
        '" data-mode="' + s.mode + '">' + s.label + '</button>',
    )
    .join('');

  view.innerHTML =
    '<div class="detail-header">' +
    '<button class="back-btn" id="detailBack">‹</button>' +
    '<div class="plate"><span class="plate-eu">' + escapeHtml(car.countryCode) + '</span>' +
    '<span class="plate-text">' + escapeHtml(car.plate) + '</span></div>' +
    '</div>' +
    queueBlock +
    '<div class="card">' +
    '<div class="section-title">Ожидание</div>' +
    '<div class="timeline">' +
    '<div class="tl-item"><div class="tl-dot done"></div><div><div class="tl-title">Позиция введена</div><div class="tl-time">' + regTime + '</div></div></div>' +
    '<div class="tl-item"><div class="tl-dot done"></div><div><div class="tl-title">Расчётное место</div><div class="tl-time">' + queueLine + '</div></div></div>' +
    '<div class="tl-item"><div class="tl-dot"></div><div><div class="tl-title">Ожидаемый вызов</div><div class="tl-time">' + expectedLine + '</div></div></div>' +
    '</div></div>' +
    '<div class="card">' +
    '<div class="section-title">Статус</div>' +
    '<div class="kv-row"><span>Статус</span><b>' + status + '</b></div>' +
    '<div class="kv-row"><span>Очередь</span><b>Живая очередь</b></div>' +
    '<div class="kv-row"><span>Позиция введена</span><b>' + regTime + '</b></div>' +
    '</div>' +
    '<div class="card">' +
    '<div class="section-title">Заметка</div>' +
    '<textarea id="detailNote" class="note-input" placeholder="Например: водитель Сергей, +375 ...">' +
    escapeHtml(car.note) + '</textarea>' +
    '<button class="add-btn full" id="detailNoteSave">Сохранить</button>' +
    '</div>' +
    '<div class="card">' +
    '<div class="section-title">Мои уведомления по этой машине</div>' +
    '<div class="segmented">' + seg + '</div>' +
    '</div>' +
    '<div class="card">' +
    '<div class="section-title">Документы</div>' +
    '<div class="doc-list">' + docs + '</div>' +
    '</div>' +
    '<div class="card danger-card">' +
    '<button class="danger-btn" id="detailRemove">🗑 Удалить машину из списка</button>' +
    '</div>';
}

async function saveCarConfig(carId, patch) {
  try {
    const newState = await api('/api/car-config', {
      method: 'POST',
      body: JSON.stringify({ carId, ...patch }),
    });
    render(newState);
    toast('✅ Сохранено');
  } catch (err) {
    toast('Ошибка: ' + err.message);
  }
}

function toggleDocEditor(key) {
  const row = document.querySelector('.doc-row[data-key="' + key + '"]');
  if (!row) return;
  const icon = row.querySelector('.doc-icon').textContent;
  const label = row.querySelector('.doc-label').textContent;
  const car = getCurrentCar();
  const current = (car.documents && car.documents[key]) || '';
  row.innerHTML =
    '<span class="doc-icon">' + icon + '</span>' +
    '<span class="doc-label">' + label + '</span>' +
    '<input type="date" class="doc-date" value="' + current + '" />' +
    '<button class="link-btn doc-ok">ОК</button>';
}

document.getElementById('viewCar').addEventListener('click', async (event) => {
  const car = getCurrentCar();
  if (!car) return;

  if (event.target.closest('#detailBack')) {
    closeCarDetail();
    return;
  }

  const seg = event.target.closest('.seg-btn');
  if (seg) {
    await saveCarConfig(car.id, { notifyMode: seg.getAttribute('data-mode') });
    return;
  }

  if (event.target.closest('#detailNoteSave')) {
    const note = document.getElementById('detailNote').value;
    await saveCarConfig(car.id, { note });
    return;
  }

  const docSet = event.target.closest('.doc-set');
  if (docSet) {
    toggleDocEditor(docSet.getAttribute('data-key'));
    return;
  }

  const docOk = event.target.closest('.doc-ok');
  if (docOk) {
    const key = docOk.getAttribute('data-key');
    const input = docOk.closest('.doc-row').querySelector('.doc-date');
    const documents = { ...(car.documents || {}) };
    if (input.value) documents[key] = input.value;
    else delete documents[key];
    await saveCarConfig(car.id, { documents });
    return;
  }

  if (event.target.closest('#detailRemove')) {
    try {
      const newState = await api('/api/remove', {
        method: 'POST',
        body: JSON.stringify({ carId: car.id }),
      });
      render(newState);
      closeCarDetail();
      toast('🗑 Машина убрана');
    } catch (err) {
      toast('Ошибка: ' + err.message);
    }
  }
});

/* Автообновление данных границы */
setInterval(() => {
  // Preserve the driver's input while checking the official portal.
  if (document.activeElement?.matches('.border-select, .border-pos-input') ||
      [...document.querySelectorAll('.border-pos-input')].some(input => input.offsetParent && input.value)) return;
  loadBorder();
  loadState();
}, 60 * 1000);

loadState();
loadBorder();
