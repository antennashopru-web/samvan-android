/* Общая часть приложений команды SAMVAN: роль, вход по PIN, данные (демо или сервер), меню, всплывающие окна.
   Экраны каждой роли — в admin.js, owner.js, kitchen.js, courier.js. Они регистрируются через Staff.role(...). */
(function () {
  'use strict';
  var A = window.SamvanStaff; // мост из приложения (StaffActivity.kt); в браузере его нет
  var qs = new URLSearchParams(location.search);
  var ROLE = (A && A.role()) || qs.get('role') || 'admin';
  var NAMES = { admin: 'Администрация', owner: 'Хозяин', kitchen: 'Кухня', courier: 'Курьер' };
  var COLORS = { admin: ['#6A4DFF', '#fff'], owner: ['#E9B44C', '#111'], kitchen: ['#1E9E55', '#fff'], courier: ['#2F7BFF', '#fff'] };
  var RECEPTION = '+79810216161';

  // ---------- мелочи ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rub(n) { return Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₽'; }
  function num(n) { return Math.round(n).toLocaleString('ru-RU'); }
  function now() { return Date.now(); }
  function hm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function ago(t) { var m = Math.floor((now() - t) / 60000); if (m < 1) return 'только что'; if (m < 60) return m + ' мин назад'; return Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин назад'; }
  function mins(t) { return Math.max(0, Math.floor((now() - t) / 60000)); }
  function mmss(ms) { ms = Math.max(0, ms); var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function plural(n, a, b, c) { n = Math.abs(n) % 100; var d = n % 10; if (n > 10 && n < 20) return c; if (d > 1 && d < 5) return b; if (d === 1) return a; return c; }
  var DAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function today() { var d = new Date(); return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }

  var P = {
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', back: '<path d="M15 5l-7 7 7 7"/>',
    bell: '<path d="M18 16v-5a6 6 0 10-12 0v5l-2 2h16l-2-2zM10 20.5a2 2 0 004 0"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<path fill="currentColor" stroke="none" d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"/>',
    chat: '<path d="M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-3.9-1L4 20z"/>', star: '<path fill="currentColor" stroke="none" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 010 7"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9H4zM17 9l4 6M21 9l-4 6"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', alert: '<path d="M12 4l9 16H3l9-16zM12 10v4M12 17v.5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', del: '<path d="M21 6H8l-5 6 5 6h13zM12 9l6 6M18 9l-6 6"/>'
  };
  function ic(n, cls) { return '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + P[n] + '</svg>'; }
  function logo(bg, fg) {
    return '<svg class="logo" viewBox="0 0 140 140"><rect width="140" height="140" rx="36.4" fill="' + bg + '"/><path d="M40.6 75.6a29.4 29.4 0 0158.8 0z" fill="' + fg + '"/>' +
      '<path d="M28 93.8c7-5.6 14-5.6 21 0s14 5.6 21 0 14-5.6 21 0 14 5.6 21 0M42 112c4.7-4.2 9.3-4.2 14 0s9.3 4.2 14 0 9.3-4.2 14 0 9.3 4.2 14 0" stroke="' + fg + '" stroke-width="8.4" stroke-linecap="round" fill="none"/></svg>';
  }
  function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += '<span class="' + (i <= n ? '' : 'off') + '">' + ic('star') + '</span>'; return '<span class="stars">' + s + '</span>'; }

  // ---------- настройки на телефоне ----------
  function get(k, d) { try { var v = localStorage.getItem('staff.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem('staff.' + k, JSON.stringify(v)); } catch (e) { } }

  // ---------- данные ----------
  // Статусы заявки: new → accepted → kitchen → cooking → ready → delivering → done (или cancelled).
  // Заказ без кухни (магазин, услуга) после «принято» сразу идёт курьеру (ready) или закрывается администратором.
  var STATUS = {
    'new': ['НОВАЯ', 'new'], accepted: ['ПРИНЯТА', 'work'], kitchen: ['НА КУХНЕ', 'work'], cooking: ['ГОТОВИТСЯ', 'work'],
    ready: ['ЖДЁТ КУРЬЕРА', 'work'], delivering: ['НЕСУТ', 'work'], done: ['ГОТОВО', 'done'], cancelled: ['ОТМЕНЕНА', 'red']
  };
  var MENU = [ // каталог приложения гостя (app/src/main/assets/www/data.js)
    { id: 'breakfast', name: 'Завтрак в постель', price: 900, cat: 'Завтраки', kitchen: true, cook: 15 },
    { id: 'juices', name: 'Свежевыжатые соки, 3 × 330 мл', price: 1200, cat: 'Напитки', kitchen: true, cook: 10 },
    { id: 'shashlik', name: 'Шашлык из баранины, 350 г', price: 1900, cat: 'Горячее', kitchen: true, cook: 30 },
    { id: 'fondant', name: 'Шоколадный фондан', price: 650, cat: 'Десерты', kitchen: true, cook: 15 },
    { id: 'cheese-champagne', name: 'Сыры и шампанское', price: 4900, cat: 'Напитки', kitchen: true, cook: 10 },
    { id: 'massage-60', name: 'Массаж в номере, 60 минут', price: 3500, cat: 'Услуги' },
    { id: 'late-checkout', name: 'Поздний выезд до 18:00', price: 1500, cat: 'Услуги' },
    { id: 'room-decor', name: 'Украшение номера', price: 3000, cat: 'Услуги' },
    { id: 'transfer', name: 'Трансфер из аэропорта', price: 2500, cat: 'Услуги' }
  ];
  var GUESTS = ['Мария К.', 'Сергей И.', 'Елена С.', 'Игорь П.', 'Анна В.', 'Дмитрий Л.', 'Ольга Н.', 'Павел Р.', 'Наталья Г.', 'Артём Б.'];
  var FREE = [['Уборка номера', 'Гость просит после 14:00'], ['Полотенца × 2', ''], ['Такси до вокзала', 'к 12:30'], ['Утюг и доска', ''], ['Детская кроватка', ''], ['Вода 2 л', '']];

  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  function menuItem(id) { for (var i = 0; i < MENU.length; i++) if (MENU[i].id === id) return MENU[i]; return null; }

  function mkOrder(db, st, minsAgo, opts) {
    opts = opts || {};
    var room = opts.room || (1 + Math.floor(Math.random() * 40));
    var o = { id: 'o' + (++db.seq), num: 1000 + db.seq, room: room, guest: opts.guest || rnd(GUESTS), phone: '+7 900 ' + (100 + Math.floor(Math.random() * 899)) + '-' + (10 + Math.floor(Math.random() * 89)) + '-' + (10 + Math.floor(Math.random() * 89)),
      status: st, at: now() - minsAgo * 60000, when: opts.when || (Math.random() < .3 ? 'к ' + hm(now() + 40 * 60000) : 'как можно скорее'), note: opts.note || '', items: [], pay: 'в счёт номера', hist: [] };
    if (opts.free) { o.title = opts.free[0]; o.note = o.note || opts.free[1]; o.kind = 'service'; }
    else {
      var pool = opts.kitchen === false ? MENU.filter(function (m) { return !m.kitchen; }) : opts.kitchen ? MENU.filter(function (m) { return m.kitchen; }) : MENU;
      var n = opts.n || (1 + Math.floor(Math.random() * 2)), used = {};
      for (var i = 0; i < n; i++) { var m = rnd(pool); if (used[m.id]) continue; used[m.id] = 1; o.items.push({ id: m.id, name: m.name, qty: m.kitchen && Math.random() < .3 ? 2 : 1, price: m.price }); }
      o.kind = o.items.some(function (x) { return menuItem(x.id).kitchen; }) ? 'food' : 'shop';
      o.title = o.items.length === 1 ? o.items[0].name.split(',')[0] : o.kind === 'food' ? 'Заказ с кухни' : 'Заказ из магазина';
      if (o.kind === 'food' && Math.random() < .35) o.note = rnd(['Без сахара', 'Приборы на двоих', 'Постучать, не звонить', 'Без лука']);
    }
    o.total = o.items.reduce(function (s, x) { return s + x.qty * x.price; }, 0);
    o.hist.push({ st: 'new', at: o.at });
    var chain = ['accepted', 'kitchen', 'cooking', 'ready', 'delivering', 'done'];
    var k = chain.indexOf(st), t = o.at;
    for (var j = 0; j <= k; j++) { if (o.kind !== 'food' && (chain[j] === 'kitchen' || chain[j] === 'cooking')) continue; t += 60000 * (1 + Math.random() * 3); o.hist.push({ st: chain[j], at: Math.min(t, now()) }); }
    db.orders.unshift(o);
    return o;
  }

  function seed() {
    var db = { seq: 40, orders: [], rooms: [], menu: MENU.map(function (m) { return { id: m.id, on: m.id !== 'cheese-champagne' }; }), demo: true };
    var types = ['Двухместный', 'Трёхместный стандарт', 'Четырёхместный двухкомнатный', 'Шестиместный двухкомнатный'];
    for (var r = 1; r <= 40; r++) {
      var x = Math.random(), st = x < .62 ? 'busy' : x < .74 ? 'free' : x < .84 ? 'in' : x < .93 ? 'out' : 'clean';
      db.rooms.push({ n: r, floor: r <= 20 ? 1 : 2, type: types[r % 7 === 0 ? 3 : r % 5 === 0 ? 2 : r % 3 === 0 ? 1 : 0], st: st, guest: st === 'free' || st === 'clean' ? '' : rnd(GUESTS), time: st === 'in' ? rnd(['14:00', '15:30', '17:00', '20:00']) : st === 'out' ? 'до 12:00' : '' });
    }
    // Готовые заявки за день — для сводки и истории.
    for (var i = 0; i < 14; i++) mkOrder(db, 'done', 30 + i * 35, { kitchen: i % 3 !== 2 });
    for (var f = 0; f < 4; f++) mkOrder(db, 'done', 50 + f * 70, { free: rnd(FREE) });
    mkOrder(db, 'delivering', 6, { kitchen: false });
    mkOrder(db, 'ready', 9, { kitchen: true, n: 2 });
    mkOrder(db, 'cooking', 12, { kitchen: true, n: 2 });
    mkOrder(db, 'kitchen', 3, { kitchen: true, n: 3, note: 'Без сахара' });
    mkOrder(db, 'accepted', 14, { free: FREE[0] });
    mkOrder(db, 'new', 4, { free: FREE[1] });
    mkOrder(db, 'new', 1, { kitchen: true, n: 3, room: 12, guest: 'Мария К.', when: 'к ' + hm(now() + 35 * 60000) });
    // Выручка за прошлые дни (примерная): по 28 дням.
    db.days = []; for (var d = 27; d >= 1; d--) db.days.push(Math.round((115000 + Math.random() * 45000 + (new Date(now() - d * 864e5).getDay() % 6 === 0 ? 25000 : 0)) / 100) * 100);
    db.reviews = [
      { who: 'Игорь, № 9', stars: 2, text: 'Полотенца ждали почти час, остальное хорошо', at: now() - 3 * 3600e3, bad: true },
      { who: 'Мария, № 12', stars: 5, text: 'Завтрак принесли за 15 минут, всё горячее. Спасибо!', at: now() - 5 * 3600e3 },
      { who: 'Сергей, № 3', stars: 5, text: 'Очень чисто и тихо, вид на озеро', at: now() - 26 * 3600e3 }
    ];
    db.staff = [
      { ini: 'АН', name: 'Анна', role: 'администратор', done: 28, avg: 6, rate: 4.9, c: '#6A4DFF' },
      { ini: 'ОЛ', name: 'Ольга', role: 'горничная', done: 9, avg: 31, rate: 4.8, c: '#9A9A92' },
      { ini: 'АР', name: 'Арам', role: 'повар', done: 21, avg: 14, rate: 4.9, c: '#1E9E55' },
      { ini: 'ДМ', name: 'Дмитрий', role: 'курьер', done: 23, avg: 9, rate: 5.0, c: '#2F7BFF' }
    ];
    return db;
  }

  /** Данные: в демо — на телефоне (localStorage), с сервером — по адресу из настроек. */
  var Store = {
    db: null,
    server: function () { return get('server', ''); },
    load: function () {
      if (this.server()) return this.pull();
      var db = get('demo', null);
      if (!db || db.v !== 4 || now() - (db.made || 0) > 20 * 3600e3) { db = seed(); db.v = 4; db.made = now(); }
      this.db = db; this.save(); return Promise.resolve(db);
    },
    save: function () { if (!this.server()) put('demo', this.db); },
    order: function (id) { var o = this.db.orders; for (var i = 0; i < o.length; i++) if (o[i].id === id) return o[i]; return null; },
    setStatus: function (id, st) {
      var o = this.order(id); if (!o) return Promise.resolve();
      o.status = st; o.hist.push({ st: st, at: now(), by: Staff.me.name });
      if (this.server()) return this.call('POST', '/orders/' + encodeURIComponent(id), { status: st });
      this.save(); return Promise.resolve();
    },
    setMenu: function (id, on) {
      this.db.menu.forEach(function (m) { if (m.id === id) m.on = on; });
      if (this.server()) return this.call('POST', '/menu/' + encodeURIComponent(id), { on: on });
      this.save(); return Promise.resolve();
    },
    setRoom: function (n, st) {
      this.db.rooms.forEach(function (r) { if (r.n === n) r.st = st; });
      if (this.server()) return this.call('POST', '/rooms/' + n, { st: st });
      this.save(); return Promise.resolve();
    },
    // --- сервер (API гостиницы: /api/staff/…, вход по PIN выдаёт токен) ---
    call: function (method, path, body) {
      return fetch(this.server().replace(/\/$/, '') + '/api/staff' + path, {
        method: method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + get('token', '') },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (r) { if (r.status === 401) { Staff.logout(); throw new Error('Войдите заново'); } if (!r.ok) throw new Error('Сервер ответил ' + r.status); return r.json(); });
    },
    pull: function () { var s = this; return this.call('GET', '/state?role=' + ROLE).then(function (db) { s.db = db; return db; }); }
  };

  // ---------- оболочка ----------
  var Staff = {
    ROLE: ROLE, NAME: NAMES[ROLE], RECEPTION: RECEPTION, Store: Store,
    esc: esc, rub: rub, num: num, hm: hm, ago: ago, mins: mins, mmss: mmss, plural: plural, ic: ic, stars: stars, today: today, STATUS: STATUS, MENU: MENU, menuItem: menuItem,
    me: get('me', null), tab: 0, roles: {}, sheetFn: null, known: null,
    role: function (name, def) { this.roles[name] = def; },
    get def() { return this.roles[ROLE]; },

    start: function () {
      document.body.className = 'role-' + ROLE + (this.def.wide && innerWidth >= 900 ? ' wide' : '');
      document.title = 'SAMVAN ' + NAMES[ROLE];
      var self = this;
      document.addEventListener('click', function (e) { self.click(e); });
      if (!this.me) return this.login();
      this.boot();
    },
    boot: function () {
      var self = this;
      if (Store.server()) Store.db = null; // не показываем старые демо-данные под видом серверных
      Store.load().then(function () { self.known = self.ids(); self.render(); self.loop(); }).catch(function (e) { if (Store.db) { self.toast(e.message); self.render(); } else self.offline(e.message); });
    },
    ids: function () { var m = {}; ((Store.db || {}).orders || []).forEach(function (o) { m[o.id + o.status] = 1; }); return m; },

    // Раз в 5 секунд: новые заявки с сервера (или из демо) и перерисовка таймеров.
    loop: function () {
      var self = this;
      clearInterval(this._t);
      this._t = setInterval(function () { self.tick(); }, 5000);
      clearInterval(this._d);
      if (!Store.server() && this.def.demo) this._d = setInterval(function () { self.demoTick(); }, 45000);
    },
    tick: function () {
      var self = this;
      var p = Store.server() ? Store.pull() : Promise.resolve();
      p.then(function () { self.fresh(); if (!self.sheetFn && !self.busy) self.render(); else if (self.sheetFn) self.refreshSheet(); }).catch(function () { });
    },
    /** Демо: время от времени приходит новая заявка, как будто от гостя. */
    demoTick: function () {
      if (!this.me || document.hidden && !A) return;
      var o = this.def.demo(Store.db, mkOrder, FREE);
      if (o) { Store.save(); this.fresh(); this.render(); }
    },
    /** Сигнал о новых заявках, которые касаются этой роли. */
    fresh: function () {
      if (!Store.db) return;
      var self = this, old = this.known || {}, alert = [];
      (Store.db.orders || []).forEach(function (o) { if (!old[o.id + o.status] && self.def.alertOn && self.def.alertOn(o)) alert.push(o); });
      this.known = this.ids();
      if (!alert.length || !get('sound', true)) return;
      var o = alert[0], t = this.def.alertText(o);
      if (A) A.alert(t[0], t[1]);
      this.toast(t[0] + ' · ' + t[1]);
    },
    resume: function () { if (this.me) this.tick(); },

    /** Сервер не ответил, а данных ещё нет: вместо белого экрана — объяснение и выход. */
    offline: function (why) {
      clearInterval(this._t); clearInterval(this._d);
      document.getElementById('app').innerHTML = '<div class="wrap">' + '<div class="top">' + logo(COLORS[ROLE][0], COLORS[ROLE][1]) + '<div class="brand"><b>SAMVAN</b><span>' + NAMES[ROLE] + '</span></div></div>' +
        '<div class="tile"><h2>Сервер гостиницы не отвечает</h2><div class="note">Адрес: ' + esc(Store.server()) + (why ? '<br>' + esc(why) : '') + '</div>' +
        '<div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px"><button class="btn acc grow" data-act="retry">Повторить</button>' +
        '<button class="btn" data-act="demo">Вернуться в демо-режим</button><button class="btn" data-act="settings">Настройки</button></div></div></div>';
    },
    render: function () {
      if (!this.me) return;
      if (!Store.db) return this.offline();
      var d = this.def, tabs = d.tabs;
      var head = '<div class="top">' + logo(COLORS[ROLE][0], COLORS[ROLE][1]) + '<div class="brand"><b>SAMVAN</b><span>' + NAMES[ROLE] + '</span></div><div class="sp"></div>' +
        (d.headRight ? d.headRight() : '') + '<button class="btn round" data-act="settings" aria-label="Настройки">' + ic('gear') + '</button></div>';
      var demo = Store.server() ? '' : '<div class="demo">Демо-режим: заявки примерные. Настоящие начнут приходить, когда подключим сервер гостиницы.</div>';
      var body = tabs[this.tab].render();
      var nav = '<nav class="nav">' + tabs.map(function (t, i) {
        var c = t.count ? t.count() : 0;
        return '<button data-act="tab" data-i="' + i + '" class="' + (i === Staff.tab ? 'on' : '') + '">' + t.name + (c ? '<span class="dot">' + c + '</span>' : '') + '</button>';
      }).join('') + '</nav>';
      var y = scrollY;
      document.getElementById('app').innerHTML = '<div class="wrap">' + head + demo + body + '</div>' + nav;
      scrollTo(0, y);
      if (d.after) d.after();
    },

    click: function (e) {
      var el = e.target.closest('[data-act]'); if (!el) {
        if (e.target.classList.contains('sheet-bg')) this.close();
        return;
      }
      var a = el.dataset.act, self = this;
      if (a === 'tab') { this.tab = +el.dataset.i; scrollTo(0, 0); return this.render(); }
      if (a === 'settings') return this.settings();
      if (a === 'close') return this.close();
      if (a === 'call') { if (A) A.call(el.dataset.phone); else location.href = 'tel:' + el.dataset.phone; return; }
      if (a === 'wa') { if (A) A.whatsapp(el.dataset.phone); else open('https://wa.me/' + el.dataset.phone.replace(/\D/g, '')); return; }
      if (a === 'update') { if (A) A.checkUpdate(); else this.toast('Обновления — в приложении'); return; }
      if (a === 'sound') { put('sound', !get('sound', true)); return this.settings(); }
      if (a === 'logout') return this.logout();
      if (a === 'server') { var v = (document.getElementById('srv').value || '').trim(); if (v && !/^https:\/\//.test(v)) return this.toast('Адрес должен начинаться с https://'); put('server', v); this.close(); return this.boot(); }
      if (a === 'retry') return this.boot();
      if (a === 'demo') { put('server', ''); return this.boot(); }
      if (a === 'reset') { put('demo', null); this.close(); return this.boot(); }
      if (this.def.act) this.def.act(a, el, e);
    },

    // ---------- всплывающая карточка ----------
    sheet: function (fn) { this.sheetFn = fn; this.refreshSheet(true); },
    refreshSheet: function (first) {
      if (!this.sheetFn) return;
      var html = this.sheetFn(); if (html == null) return this.close();
      var bg = document.querySelector('.sheet-bg');
      if (!bg) { bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.innerHTML = '<div class="sheet"></div>'; document.body.appendChild(bg); }
      var sh = bg.firstChild, y = sh.scrollTop;
      sh.innerHTML = '<div class="grab"></div>' + html;
      if (!first) sh.scrollTop = y;
      if (this.def.afterSheet) this.def.afterSheet();
    },
    close: function () { this.sheetFn = null; var bg = document.querySelector('.sheet-bg'); if (bg) bg.remove(); this.render(); },
    back: function () { if (this.sheetFn) { this.close(); return true; } if (this.tab) { this.tab = 0; this.render(); return true; } return false; },
    toast: function (t) {
      var el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el);
      setTimeout(function () { el.remove(); }, 3200);
    },

    settings: function () {
      var srv = Store.server();
      this.sheet(function () {
        return '<h2>Настройки</h2><div class="tile sm"><div class="row"><div class="grow"><b>' + esc(Staff.me.name) + '</b><div class="note">' + NAMES[ROLE] + ' · версия ' + esc(A ? A.version() : 'браузер') + '</div></div>' +
          '<button class="btn" data-act="logout">Выйти</button></div></div>' +
          '<div class="tile sm"><div class="row"><span class="grow"><b>Звук новых заявок</b></span><button class="toggle ' + (get('sound', true) ? 'on' : '') + '" data-act="sound" aria-label="Звук"></button></div></div>' +
          '<button class="btn block" data-act="update">Проверить обновления</button>' +
          '<div class="tile sm"><b>Сервер гостиницы</b><div class="note">Пока пусто — приложение работает в демо-режиме на примерных данных.</div>' +
          '<label class="field"><span>Адрес</span><input id="srv" inputmode="url" placeholder="https://samvan.online" value="' + esc(srv) + '"></label>' +
          '<div class="row" style="margin-top:10px"><button class="btn acc grow" data-act="server">Сохранить</button>' + (srv ? '' : '<button class="btn" data-act="reset">Новые демо-данные</button>') + '</div></div>';
      });
    },

    // ---------- вход по PIN ----------
    login: function () {
      var pin = '', self = this;
      function draw(bad) {
        var dots = ''; for (var i = 0; i < 4; i++) dots += '<i class="' + (i < pin.length ? 'on' : '') + '"></i>';
        var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
        document.getElementById('app').innerHTML = '<div class="login">' + logo(COLORS[ROLE][0], COLORS[ROLE][1]) + '<h1>SAMVAN ' + NAMES[ROLE] + '</h1><p>' +
          (Store.server() ? 'Введите свой PIN-код' : 'Демо-режим: подойдёт любой PIN из 4 цифр') + '</p><div class="pins' + (bad ? ' shake' : '') + '">' + dots + '</div><div class="pad">' +
          keys.map(function (k) { return '<button data-pin="' + k + '">' + (k === 'del' ? ic('del') : k) + '</button>'; }).join('') + '</div></div>';
      }
      draw();
      document.getElementById('app').onclick = function (e) {
        var b = e.target.closest('[data-pin]'); if (!b) return;
        var k = b.dataset.pin; if (!k) return;
        pin = k === 'del' ? pin.slice(0, -1) : (pin + k).slice(0, 4);
        draw();
        if (pin.length < 4) return;
        var done = function (me, token) { document.getElementById('app').onclick = null; self.me = me; put('me', me); if (token) put('token', token); self.boot(); };
        if (!Store.server()) return done({ name: { admin: 'Анна', owner: 'Артак', kitchen: 'Арам', courier: 'Дмитрий' }[ROLE] });
        fetch(Store.server().replace(/\/$/, '') + '/api/staff/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: ROLE, pin: pin }) })
          .then(function (r) { if (!r.ok) throw 0; return r.json(); })
          .then(function (j) { done({ name: j.name }, j.token); })
          .catch(function () { pin = ''; draw(true); });
      };
    },
    logout: function () { put('me', null); put('token', null); this.me = null; this.sheetFn = null; var bg = document.querySelector('.sheet-bg'); if (bg) bg.remove(); clearInterval(this._t); clearInterval(this._d); this.login(); }
  };
  window.Staff = Staff;
})();
