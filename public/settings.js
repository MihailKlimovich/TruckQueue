'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('preferences');
  const user = tg?.initDataUnsafe?.user;
  const key = 'truckqueue.preferences.' + (user?.id || demoId || 'guest');
  const prefs = { theme:'auto', effects:'auto', language:'ru', frame:'classic' };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(key) || '{}')); } catch {}
  const demo = !tg?.initData;
  let alerts = demo ? prefs.demoAlerts || { registered:true, called:true, widget:false, minutes:[180,60] }
    : { registered:false, called:false, widget:false, minutes:[] };
  let saved = alerts;
  let verified = false;
  const root = document.documentElement;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const names = { settings:'Настройки', profile:'Мой профиль', tips:'Подсказки по жестам',
    contact:'Связь с нами', calls:'Звонки, номер и приглашения' };
  const labels = {
    theme:{ auto:'Авто', light:'Светлая', dark:'Тёмная' },
    effects:{ auto:'Авто', full:'Полные', lite:'Лёгкие' },
    frame:{ classic:'Классика', jade:'Нефрит', gold:'Золото' },
    language:{ ru:'Русский', pl:'Polski', en:'English', hu:'Magyar', lt:'Lietuvių', lv:'Latviešu' },
  };
  const tr = text => translateLabel(text, prefs.language);
  const switches = ['registered','called','widget'];
  const persist = () => {
    try { localStorage.setItem(key, JSON.stringify(prefs)); byId('localError').textContent = ''; }
    catch { byId('localError').textContent = tr('Не удалось сохранить'); }
  };

  function appearance() {
    const isDark = prefs.theme === 'auto' ? (demo ? dark.matches : tg.colorScheme === 'dark') : prefs.theme === 'dark';
    root.dataset.theme = isDark ? 'dark' : 'light';
    root.dataset.frame = prefs.frame;
    root.dataset.effects = prefs.effects === 'auto'
      ? (reduced.matches || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 2 ? 'lite' : 'full')
      : prefs.effects;
    if (!demo && tg.isVersionAtLeast('6.9')) tg.setHeaderColor(isDark ? '#0c1e1b' : '#eef5f2');
  }
  dark.addEventListener('change', appearance);
  reduced.addEventListener('change', appearance);
  tg?.onEvent?.('themeChanged', appearance);

  const fullName = [user?.first_name,user?.last_name].filter(Boolean).join(' ') || user?.username;
  function profile() {
    const name = prefs.nickname || fullName || (demoId ? 'ID ' + demoId : 'TruckQueue');
    byId('displayName').textContent = name;
    byId('resetPhoto').hidden = !prefs.photo;
    for (const avatar of document.querySelectorAll('.avatar')) {
      const initials = name === 'ID ' + demoId ? 'TQ' : name.split(/\s+/).slice(0,2).map(s => s[0]).join('').toUpperCase();
      avatar.textContent = initials;
      const src = prefs.photo || user?.photo_url;
      if (!src) continue;
      const img = new Image();
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => { if (img.isConnected) avatar.textContent = initials; };
      img.src = src;
      avatar.replaceChildren(img);
    }
  }
  for (const id of ['nickname','rank','trips','telephone']) {
    const el = byId(id);
    el.value = prefs[id] ?? (id === 'nickname' ? fullName || '' : '');
    el.onchange = () => {
      if (!el.checkValidity()) { el.reportValidity(); return; }
      prefs[id] = el.value.trim();
      persist();
      profile();
    };
  }
  byId('upload').onclick = () => byId('avatarFile').click();
  byId('avatarFile').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 192;
      const size = Math.min(bitmap.width, bitmap.height);
      canvas.getContext('2d').drawImage(bitmap, (bitmap.width-size)/2, (bitmap.height-size)/2, size,size,0,0,192,192);
      bitmap.close();
      prefs.photo = canvas.toDataURL('image/jpeg',.88);
      persist();
      profile();
    } catch { byId('localError').textContent = tr('Не удалось загрузить фото'); }
    event.target.value = '';
  };
  byId('resetPhoto').onclick = () => { delete prefs.photo; persist(); profile(); };

  const stack = [];
  function show(panel) {
    for (const section of dialog.querySelectorAll('section')) section.hidden = section.id !== panel;
    byId('panelTitle').textContent = tr(names[panel]);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    byId('panelBack').focus({preventScroll:true});
  }
  document.querySelectorAll('[data-panel]').forEach(button => button.onclick = () => {
    const panel = button.dataset.panel;
    if (stack.includes(panel)) stack.splice(stack.indexOf(panel));
    stack.push(panel);
    show(panel);
  });
  byId('panelClose').onclick = () => dialog.close();
  byId('panelBack').onclick = () => { stack.pop(); stack.length ? show(stack.at(-1)) : dialog.close(); };
  dialog.onclose = () => { stack.length = 0; };
  dialog.onclick = e => { if (e.target === dialog && e.clientY < dialog.getBoundingClientRect().top) dialog.close(); };
  const head = dialog.querySelector('header');
  head.onpointerdown = e => {
    if (e.target.closest('button')) return;
    head.setPointerCapture(e.pointerId);
    const y = e.clientY;
    head.onpointerup = end => { if (end.clientY - y > 65) dialog.close(); head.onpointerup = null; };
  };

  function choices() {
    for (const [id, options] of Object.entries(labels)) {
      byId(id).replaceChildren(...Object.entries(options).map(([value,label]) => {
        const button = document.createElement('button');
        button.textContent = tr(label);
        button.setAttribute('aria-pressed', prefs[id] === value);
        button.onclick = () => {
          prefs[id] = value;
          persist();
          appearance();
          if (id === 'language') {
            localizeApp(prefs.language);
            byId('panelTitle').textContent = tr(names[stack.at(-1)]);
            paintAlerts();
          }
          choices();
          byId(id).querySelector('[aria-pressed=true]').focus({preventScroll:true});
        };
        return button;
      }));
    }
  }

  window.applyCarPreferences = () => {
    for (const box of document.querySelectorAll('.car-card input[type=checkbox]')) {
      const car = state?.cars.find(c => c.id === Number(box.dataset.id));
      if (car?.notifyMode === 'default' && (verified || demo)) {
        box.checked = alerts.registered || alerts.called || alerts.minutes.length > 0;
      }
    }
  };
  function paintAlerts() {
    for (const toggle of switches) byId(toggle).checked = alerts[toggle];
    byId('minutes').replaceChildren(...[720,360,180,120,60,30].map(n => {
      const b = document.createElement('button');
      b.textContent = n === 30 ? tr('30 мин') : (n/60) + ' ' + tr('ч');
      const active = alerts.minutes.includes(n);
      b.setAttribute('aria-pressed', active);
      b.onclick = () => changeAlerts({ minutes:active ? alerts.minutes.filter(m => m !== n) : [...alerts.minutes,n] });
      return b;
    }));
    window.applyCarPreferences();
  }
  function lock(value) {
    for (const el of dialog.querySelectorAll('[role=switch], #minutes button')) el.disabled = value;
  }
  async function changeAlerts(patch) {
    alerts = {...alerts,...patch};
    paintAlerts();
    if (demo) {
      prefs.demoAlerts = alerts;
      persist();
      return;
    }
    lock(true);
    try {
      await api('/api/settings',{method:'POST',body:JSON.stringify(alerts)});
      saved = alerts;
      byId('saveStatus').textContent = tr('Сохранено');
    } catch (error) {
      alerts = saved;
      paintAlerts();
      byId('saveStatus').textContent = error.message;
    } finally { lock(false); }
  }
  for (const id of switches) byId(id).onchange = e => changeAlerts({[id]:e.target.checked});
  byId('demoWarning').hidden = !demo;
  byId('permission').hidden = demo || user?.allows_write_to_pm || !tg.isVersionAtLeast('6.9');
  byId('allow').onclick = () => tg.requestWriteAccess(ok => { byId('permission').hidden = ok; });
  let installPrompt;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
  byId('install').onclick = () => {
    if (!demo && tg.isVersionAtLeast('8.0') && tg.addToHomeScreen) tg.addToHomeScreen();
    else if (installPrompt) { installPrompt.prompt(); installPrompt = null; }
    else byId('installHelp').hidden = false;
  };
  function configureLinks({botName,support}) {
    const url = botName ? 'https://t.me/' + botName : location.origin;
    byId('openBot').hidden = !botName;
    byId('noContact').hidden = Boolean(botName || support);
    byId('invite').hidden = !botName;
    byId('openBot').href = url;
    byId('invite').href = 'https://t.me/share/url?url=' + encodeURIComponent(url);
    byId('email').hidden = !support;
    byId('email').href = 'mailto:' + support;
    byId('email').textContent = support;
  }
  appearance();
  profile();
  choices();
  paintAlerts();
  localizeApp(prefs.language);
  lock(!demo);
  api('/api/settings').then(data => {
    configureLinks(data);
    verified = data.verified;
    if (!demo && !verified) throw new Error('Откройте приложение заново в Telegram');
    if (verified && data.alerts) {
      alerts = saved = data.alerts;
      paintAlerts();
    }
    window.applyCarPreferences();
    lock(false);
  }).catch(error => { byId('saveStatus').textContent = error.message; });
})();
