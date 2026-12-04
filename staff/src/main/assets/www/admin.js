/* SAMVAN Админ — ресепшен: заявки гостей, номера, гости, магазин. */
(function () {
  var S = window.Staff, esc = S.esc, ic = S.ic, rub = S.rub, St = S.Store;
  var filter = 'all';
  var ACTIVE = ['new', 'accepted', 'kitchen', 'cooking', 'ready', 'delivering'];
  function orders() { return St.db.orders || []; }
  function badge(o) { var s = S.STATUS[o.status]; return '<span class="badge ' + s[1] + '">' + s[0] + '</span>'; }

  function card(o) {
    var btn = '';
    if (o.status === 'new') btn = '<button class="btn acc" data-act="accept" data-id="' + o.id + '">Принять</button>';
    else if (o.status === 'accepted') btn = '<button class="btn" data-act="open" data-id="' + o.id + '">Дальше</button>';
    var desc = o.items.length ? o.items.map(function (x) { return x.name.split(',')[0] + (x.qty > 1 ? ' × ' + x.qty : ''); }).join(', ') : (o.note || 'бесплатно');
    if (o.items.length) desc += ' · ' + o.when;
    return '<div class="tile sm order ' + (o.status === 'new' ? 'hl' : '') + '" data-act="open" data-id="' + o.id + '">' +
      '<div class="h">' + badge(o) + '<span class="note" style="margin:0">' + S.ago(o.at) + '</span><span class="grow"></span><span class="badge room">№ ' + o.room + '</span></div>' +
      '<div class="t">' + esc(o.title) + '</div><div class="sub">' + esc(desc) + (o.items.length && o.note ? ' · ' + esc(o.note) : '') + '</div>' +
      '<div class="f"><b>' + (o.total ? rub(o.total) : 'бесплатно') + '</b><span class="grow"></span>' + btn + '</div></div>';
  }

  function feed() {
    var all = orders(), list = all.filter(function (o) {
      if (filter === 'new') return o.status === 'new';
      if (filter === 'work') return ACTIVE.indexOf(o.status) > 0;
      if (filter === 'done') return o.status === 'done';
      return o.status !== 'cancelled' && (ACTIVE.indexOf(o.status) >= 0 || S.mins(o.at) < 180);
    });
    function cnt(f) { return all.filter(function (o) { return f === 'new' ? o.status === 'new' : f === 'work' ? ACTIVE.indexOf(o.status) > 0 : o.status === 'done'; }).length; }
    var chips = [['all', 'Все'], ['new', 'Новые ' + cnt('new')], ['work', 'В работе ' + cnt('work')], ['done', 'Готово ' + cnt('done')]].map(function (c) {
      return '<button class="chip ' + (filter === c[0] ? (c[0] === 'new' ? 'acc' : 'on') : '') + '" data-act="filter" data-f="' + c[0] + '">' + c[1] + '</button>';
    }).join('');
    return '<div class="hello"><small>Смена: ' + esc(S.me.name) + '</small><h1>Заявки</h1></div><div class="chips">' + chips + '</div>' +
      (list.length ? list.map(card).join('') : '<div class="empty">Здесь пусто. Новые заявки появятся со звуком.</div>');
  }

  function detail(id) {
    var o = St.order(id); if (!o) return null;
    var s = S.STATUS[o.status];
    var items = o.items.length ? '<div class="tile sm items"><h3>' + esc(o.title) + '</h3>' + o.items.map(function (x) {
      return '<div class="it"><span class="n">' + esc(x.name) + '</span><span class="q">× ' + x.qty + '</span><span class="p">' + rub(x.qty * x.price) + '</span></div>';
    }).join('') + '<div class="hr"></div><div class="it"><span class="n mute">Итого · ' + esc(o.pay) + '</span><b>' + rub(o.total) + '</b></div>' +
      (o.note ? '<div class="warnbox">' + ic('alert') + esc(o.note) + '</div>' : '') + '</div>'
      : (o.note ? '<div class="tile sm"><div class="sub">' + esc(o.note) + '</div></div>' : '');
    var food = o.kind === 'food';
    var path = food ? [['accepted', 'Принято'], ['cooking', 'Кухня готовит'], ['delivering', 'Курьер несёт'], ['done', 'Доставлено']]
      : o.kind === 'shop' ? [['accepted', 'Принято'], ['delivering', 'Курьер несёт'], ['done', 'Доставлено']] : [['accepted', 'Принято'], ['done', 'Сделано']];
    var steps = '<div class="tile sm steps"><h3>Путь заявки</h3>' + path.map(function (p) {
      var h = null; o.hist.forEach(function (x) { if (x.st === p[0]) h = x; });
      return '<div class="s ' + (h ? 'on' : '') + '"><i></i>' + p[1] + (h ? '<small>' + S.hm(h.at) + (h.by ? ' · ' + esc(h.by) : '') + '</small>' : '') + '</div>';
    }).join('') + '</div>';
    var act = '';
    if (o.status === 'new') act = '<button class="btn block acc" data-act="accept" data-id="' + o.id + '">' + ic('check') + 'Принять</button>';
    else if (o.status === 'accepted' && food) act = '<button class="btn block acc" data-act="go" data-st="kitchen" data-id="' + o.id + '">' + ic('arrow') + 'Передать на кухню</button>';
    else if (o.status === 'accepted' && o.kind === 'shop') act = '<button class="btn block acc" data-act="go" data-st="ready" data-id="' + o.id + '">' + ic('arrow') + 'Передать курьеру</button>';
    else if (o.status === 'accepted') act = '<button class="btn block acc" data-act="go" data-st="done" data-id="' + o.id + '">' + ic('check') + 'Сделано</button>';
    var cancel = ['new', 'accepted'].indexOf(o.status) >= 0 ? '<button class="btn block line" data-act="go" data-st="cancelled" data-id="' + o.id + '">Отменить заявку</button>' : '';
    return '<div class="tile acc"><div class="row"><span class="huge">№ ' + o.room + '</span><span class="grow"></span><span class="badge" style="background:#fff;color:#111">' + s[0] + '</span></div>' +
      '<div style="margin-top:6px;font-weight:500">' + esc(o.guest) + ' · заявка ' + o.num + '</div><div class="lbl">' + esc(o.when) + ' · ' + S.ago(o.at) + '</div></div>' +
      items + steps +
      '<div class="row" style="margin-top:12px"><button class="btn grow" style="background:var(--tile)" data-act="call" data-phone="' + esc(o.phone) + '">' + ic('phone') + 'Позвонить</button>' +
      '<button class="btn wa grow" data-act="wa" data-phone="' + esc(o.phone) + '">' + ic('chat') + 'WhatsApp</button></div>' + act + cancel;
  }

  var ROOMST = { busy: 'занят', free: 'свободен', 'in': 'заезд', out: 'выезд', clean: 'уборка' };
  function rooms() {
    var r = St.db.rooms || [], c = function (s) { return r.filter(function (x) { return x.st === s; }).length; };
    var busy = c('busy') + c('out'), all = r.length || 1;
    var cells = r.map(function (x) {
      return '<button class="room st-' + x.st + '" data-act="room" data-n="' + x.n + '"><b>' + x.n + '</b><span>' + (x.st === 'in' ? x.time : x.st === 'out' ? 'до 12' : ROOMST[x.st]) + '</span></button>';
    }).join('');
    var arr = r.filter(function (x) { return x.st === 'in'; }).slice(0, 6).map(function (x) {
      return '<div class="li"><div class="grow"><b>' + esc(x.guest) + '</b><div class="note">№ ' + x.n + ' · ' + x.time + ' · ' + esc(x.type) + '</div></div>' +
        '<button class="btn round" data-act="call" data-phone="' + S.RECEPTION + '">' + ic('phone') + '</button></div>';
    }).join('');
    return '<div class="hello"><small>' + S.today() + '</small><h1>Номера</h1></div>' +
      '<div class="grid3"><div class="tile sm acc"><div class="big">' + busy + ' / ' + all + '</div><div class="lbl">занято · ' + Math.round(busy * 100 / all) + '%</div></div>' +
      '<div class="tile sm"><div class="big" style="color:var(--grn)">↓ ' + c('in') + '</div><div class="lbl">заезд</div></div>' +
      '<div class="tile sm"><div class="big" style="color:var(--amb)">↑ ' + c('out') + '</div><div class="lbl">выезд</div></div></div>' +
      '<div class="legend"><span><i style="background:#111"></i>занят</span><span><i style="background:#F3F3EF;box-shadow:inset 0 0 0 1px #bbb"></i>свободен</span><span><i style="background:var(--acc)"></i>заезд</span><span><i style="background:#FFC34D"></i>выезд</span><span><i style="background:#C9C9C2"></i>уборка</span></div>' +
      '<div class="tile sm"><div class="rooms">' + cells + '</div><div class="note" style="margin-top:10px">Нумерация номеров примерная — пришлите настоящую, поправим.</div></div>' +
      (arr ? '<div class="tile sm"><h3>Заезжают сегодня</h3><div class="list">' + arr + '</div></div>' : '');
  }
  function roomSheet(n) {
    var x = (St.db.rooms || []).filter(function (r) { return r.n === n; })[0]; if (!x) return null;
    var btn = function (st, t) { return '<button class="btn block ' + (x.st === st ? 'acc' : '') + '" data-act="setroom" data-n="' + n + '" data-st="' + st + '">' + t + '</button>'; };
    return '<div class="tile ' + 'acc"><div class="huge">№ ' + n + '</div><div style="margin-top:6px">' + esc(x.type) + ' · ' + x.floor + ' этаж</div><div class="lbl">' + (x.guest ? esc(x.guest) : 'гостей нет') + '</div></div>' +
      '<h2>Состояние</h2>' + btn('busy', 'Занят') + btn('free', 'Свободен, убран') + btn('clean', 'Нужна уборка') + btn('in', 'Ждём заезд') + btn('out', 'Сегодня выезд');
  }

  function guests() {
    var r = (St.db.rooms || []).filter(function (x) { return x.guest; });
    return '<div class="hello"><small>Сейчас в гостинице</small><h1>Гости</h1></div><div class="tile sm"><div class="list">' + r.map(function (x) {
      return '<div class="li"><div class="badge room">№ ' + x.n + '</div><div class="grow"><b>' + esc(x.guest) + '</b><div class="note">' + esc(x.type) + (x.st === 'in' ? ' · заезд ' + x.time : x.st === 'out' ? ' · выезд до 12:00' : '') + '</div></div>' +
        '<button class="btn round" data-act="call" data-phone="' + S.RECEPTION + '">' + ic('phone') + '</button></div>';
    }).join('') + '</div></div><div class="note" style="margin:8px 6px">Телефоны гостей появятся, когда подключим сервер с бронированиями.</div>';
  }

  function shop() {
    var on = {}; (St.db.menu || []).forEach(function (m) { on[m.id] = m.on; });
    return '<div class="hello"><small>Что видят гости в приложении</small><h1>Магазин</h1></div><div class="tile sm"><div class="list">' + S.MENU.map(function (m) {
      return '<div class="li"><div class="grow"><b style="' + (on[m.id] ? '' : 'color:var(--mute)') + '">' + esc(m.name) + '</b><div class="note">' + (on[m.id] ? rub(m.price) + ' · ' + m.cat : '<span style="color:var(--red);font-weight:600">нет в продаже</span>') + '</div></div>' +
        '<button class="toggle ' + (on[m.id] ? 'on' : '') + '" data-act="menu" data-id="' + m.id + '" aria-label="В продаже"></button></div>';
    }).join('') + '</div></div><div class="note" style="margin:8px 6px">Цены меняет хозяин в своём приложении.</div>';
  }

  S.role('admin', {
    tabs: [
      { name: 'Заявки', render: feed, count: function () { return orders().filter(function (o) { return o.status === 'new'; }).length; } },
      { name: 'Номера', render: rooms }, { name: 'Гости', render: guests }, { name: 'Магазин', render: shop }
    ],
    headRight: function () { var n = orders().filter(function (o) { return o.status === 'new'; }).length; return n ? '<button class="btn acc" data-act="tab" data-i="0" style="padding:9px 12px">' + ic('bell') + n + '</button>' : ''; },
    alertOn: function (o) { return o.status === 'new'; },
    alertText: function (o) { return ['Новая заявка · № ' + o.room, o.title + (o.total ? ' · ' + rub(o.total) : '')]; },
    demo: function (db, mk, free) { return Math.random() < .5 ? mk(db, 'new', 0, { free: free[Math.floor(Math.random() * free.length)] }) : mk(db, 'new', 0, {}); },
    act: function (a, el) {
      var id = el.dataset.id;
      if (a === 'filter') { filter = el.dataset.f; return S.render(); }
      if (a === 'open') return S.sheet(function () { return detail(id); });
      if (a === 'accept') return St.setStatus(id, 'accepted').then(function () { S.toast('Заявка принята'); S.sheetFn ? S.refreshSheet() : S.render(); });
      if (a === 'go') return St.setStatus(id, el.dataset.st).then(function () {
        S.toast({ kitchen: 'Передано на кухню', ready: 'Передано курьеру', done: 'Готово', cancelled: 'Заявка отменена' }[el.dataset.st]); S.close();
      });
      if (a === 'room') { var n = +el.dataset.n; return S.sheet(function () { return roomSheet(n); }); }
      if (a === 'setroom') return St.setRoom(+el.dataset.n, el.dataset.st).then(function () { S.close(); });
      if (a === 'menu') { var on = !el.classList.contains('on'); return St.setMenu(id, on).then(function () { S.render(); S.toast(on ? 'Снова в продаже' : 'Гости видят «нет в продаже»'); }); }
    }
  });
})();
