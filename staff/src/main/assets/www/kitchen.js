/* SAMVAN Кухня — очередь заказов с таймером, сборка заказа, стоп-лист. Крупно, для планшета на стене. */
(function () {
  var S = window.Staff, esc = S.esc, ic = S.ic, St = S.Store;
  var filter = 'kitchen', ticks = {}, q = '', cat = 'Все';

  function list(st) { return (St.db.orders || []).filter(function (o) { return o.kind === 'food' && o.status === st; }).sort(function (a, b) { return a.at - b.at; }); }
  function since(o, st) { var t = o.at; o.hist.forEach(function (h) { if (h.st === st) t = h.at; }); return t; }
  function cookMins(o) { return Math.max.apply(null, o.items.map(function (x) { var m = S.menuItem(x.id); return m && m.cook || 15; })); }
  function timer(o) {
    var start = since(o, o.status === 'cooking' ? 'cooking' : 'kitchen'), el = Date.now() - start, lim = cookMins(o) * 60000;
    var cls = el > lim ? 'late' : el > lim * .7 ? 'warn' : '';
    return '<span class="timer ' + cls + '" data-start="' + start + '" data-lim="' + lim + '">' + ic('clock') + S.mmss(el) + '</span>';
  }
  function dishes(o) { return o.items.map(function (x) { return '<div class="dish"><span class="qty">' + x.qty + '</span><span class="nm">' + esc(x.name.split(',')[0]) + '</span></div>'; }).join(''); }

  function ticket(o) {
    var btn = o.status === 'kitchen' ? '<button class="btn block acc" data-act="cook" data-id="' + o.id + '">' + ic('arrow') + 'Начать готовить</button>'
      : o.status === 'cooking' ? '<button class="btn block dark" data-act="open" data-id="' + o.id + '">' + ic('arrow') + 'Собрать и отдать курьеру</button>'
        : '<div class="note">Готово ' + S.ago(since(o, 'ready')) + ', ждёт курьера</div>';
    return '<div class="tile sm ticket ' + (o.status === 'kitchen' ? 'hl' : '') + '"><div class="row"><span class="num">№ ' + o.room + '</span><span class="grow"></span>' + (o.status === 'ready' ? '<span class="badge done">ГОТОВ</span>' : timer(o)) + '</div>' +
      '<div class="note" style="margin:2px 0 6px">' + esc(o.when) + ' · пришёл ' + S.ago(o.at) + '</div>' + dishes(o) +
      (o.note ? '<div class="warnbox">' + ic('alert') + esc(o.note) + '</div>' : '') + btn + '</div>';
  }

  function queue() {
    var n = list('kitchen'), c = list('cooking'), r = list('ready');
    var cur = filter === 'kitchen' ? n : filter === 'cooking' ? c : r;
    var chips = [['kitchen', 'Новые ' + n.length], ['cooking', 'Готовятся ' + c.length], ['ready', 'Готовы ' + r.length]].map(function (x) {
      return '<button class="chip ' + (filter === x[0] ? (x[0] === 'kitchen' ? 'acc' : 'on') : '') + '" data-act="filter" data-f="' + x[0] + '">' + x[1] + '</button>';
    }).join('');
    return '<div class="hello"><small>Повар: ' + esc(S.me.name) + '</small><h1>Очередь</h1></div><div class="chips">' + chips + '</div>' +
      '<div class="tickets">' + (cur.length ? cur.map(ticket).join('') : '<div class="empty">Заказов нет. Новый придёт со звонком.</div>') + '</div>';
  }

  function detail(id) {
    var o = St.order(id); if (!o) return null;
    if (o.status !== 'cooking') return null;
    ticks[id] = ticks[id] || {};
    var start = since(o, 'cooking'), lim = cookMins(o) * 60000, left = lim - (Date.now() - start), p = Math.min(1, (Date.now() - start) / lim);
    var C = 2 * Math.PI * 52;
    var rows = o.items.map(function (x, i) { var on = ticks[id][i]; return '<button class="check ' + (on ? 'on' : '') + '" data-act="tick" data-id="' + id + '" data-i="' + i + '"><span class="bx">' + ic('check') + '</span><span class="nm grow">' + esc(x.name.split(',')[0]) + '</span><b>× ' + x.qty + '</b></button>'; }).join('') +
      '<button class="check ' + (ticks[id].c ? 'on' : '') + '" data-act="tick" data-id="' + id + '" data-i="c"><span class="bx">' + ic('check') + '</span><span class="nm grow">Приборы и салфетки</span></button>';
    return '<div class="tile"><div class="row"><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" stroke="var(--tile2)" stroke-width="10" fill="none"/>' +
      '<circle cx="60" cy="60" r="52" stroke="' + (left < 0 ? 'var(--red)' : 'var(--acc)') + '" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + (C * (1 - p)) + '"/></svg>' +
      '<div><b class="ring-t" data-end="' + (start + lim) + '">' + (left < 0 ? '+' : '') + S.mmss(Math.abs(left)) + '</b><small>' + (left < 0 ? 'опаздываем' : 'осталось') + '</small></div></div>' +
      '<div class="grow"><div class="huge">№ ' + o.room + '</div><div class="sub" style="margin:4px 0 8px">' + esc(o.guest) + '</div><span class="badge new">' + esc(o.when) + '</span></div></div></div>' +
      '<div class="tile sm"><h3>Собрать заказ</h3>' + rows + '</div>' + (o.note ? '<div class="warnbox">' + ic('alert') + esc(o.note) + '</div>' : '') +
      '<button class="btn block acc" data-act="ready" data-id="' + id + '">' + ic('arrow') + 'Всё готово — позвать курьера</button><div class="note" style="text-align:center">Курьер получит задание сразу</div>';
  }

  function stop() {
    var on = {}; (St.db.menu || []).forEach(function (m) { on[m.id] = m.on; });
    var cats = ['Все'], items = S.MENU.filter(function (m) { return m.kitchen; });
    items.forEach(function (m) { if (cats.indexOf(m.cat) < 0) cats.push(m.cat); });
    var shown = items.filter(function (m) { return (cat === 'Все' || m.cat === cat) && (!q || m.name.toLowerCase().indexOf(q.toLowerCase()) >= 0); });
    return '<div class="hello"><h1>Стоп-лист</h1><p>Выключили — у гостей сразу «нет в наличии»</p></div>' +
      '<div class="search">' + ic('search') + '<input id="q" placeholder="Найти блюдо" value="' + esc(q) + '"></div>' +
      '<div class="chips">' + cats.map(function (c) { return '<button class="chip ' + (c === cat ? 'on' : '') + '" data-act="cat" data-c="' + c + '">' + c + '</button>'; }).join('') + '</div>' +
      '<div class="tile sm" style="padding:6px 10px"><div class="list">' + shown.map(function (m) {
        return '<div class="li"><div class="grow"><b style="' + (on[m.id] ? '' : 'color:var(--mute)') + '">' + esc(m.name) + '</b><div class="note">' + (on[m.id] ? S.rub(m.price) : '<span style="color:var(--red);font-weight:600">нет в наличии</span>') + '</div></div>' +
          '<button class="toggle ' + (on[m.id] ? 'on' : '') + '" data-act="menu" data-id="' + m.id + '" aria-label="В наличии"></button></div>';
      }).join('') + '</div></div>';
  }

  // Таймеры идут каждую секунду без перерисовки всего экрана.
  setInterval(function () {
    document.querySelectorAll('.timer[data-start]').forEach(function (t) {
      var el = Date.now() - +t.dataset.start, lim = +t.dataset.lim;
      t.className = 'timer ' + (el > lim ? 'late' : el > lim * .7 ? 'warn' : '');
      t.lastChild.nodeValue = S.mmss(el);
    });
    var r = document.querySelector('.ring-t'); if (r && S.sheetFn && Date.now() % 5000 < 1000) S.refreshSheet();
    else if (r) { var left = +r.dataset.end - Date.now(); r.textContent = (left < 0 ? '+' : '') + S.mmss(Math.abs(left)); }
  }, 1000);

  S.role('kitchen', {
    wide: true,
    tabs: [
      { name: 'Очередь', render: queue, count: function () { return list('kitchen').length; } },
      { name: 'Готово', render: function () { var r = list('ready'); return '<div class="hello"><h1>Готово</h1><p>Ждут курьера</p></div><div class="tickets">' + (r.length ? r.map(ticket).join('') : '<div class="empty">Все заказы забрали</div>') + '</div>'; } },
      { name: 'Стоп-лист', render: stop }
    ],
    headRight: function () { var on = localStorage.getItem('staff.sound') !== 'false'; return '<button class="btn ' + (on ? 'acc' : '') + '" data-act="sound2" style="padding:9px 12px">' + ic(on ? 'sound' : 'mute') + 'Звук</button>'; },
    alertOn: function (o) { return o.kind === 'food' && o.status === 'kitchen'; },
    alertText: function (o) { return ['Новый заказ · № ' + o.room, o.items.map(function (x) { return x.qty + ' × ' + x.name.split(',')[0]; }).join(', ')]; },
    demo: function (db, mk) { return mk(db, 'kitchen', 0, { kitchen: true }); },
    after: function () {
      if (window.SamvanStaff) window.SamvanStaff.keepScreenOn(true);
      var i = document.getElementById('q');
      if (i) { S.busy = !!q; i.oninput = function () { q = i.value; S.render(); var j = document.getElementById('q'); j.focus(); j.setSelectionRange(q.length, q.length); }; }
    },
    act: function (a, el) {
      var id = el.dataset.id;
      if (a === 'filter') { filter = el.dataset.f; return S.render(); }
      if (a === 'cat') { cat = el.dataset.c; return S.render(); }
      if (a === 'sound2') { var on = localStorage.getItem('staff.sound') !== 'false'; localStorage.setItem('staff.sound', on ? 'false' : 'true'); return S.render(); }
      if (a === 'cook') return St.setStatus(id, 'cooking').then(function () { filter = 'cooking'; S.render(); S.sheet(function () { return detail(id); }); });
      if (a === 'open') return S.sheet(function () { return detail(id); });
      if (a === 'tick') { ticks[id] = ticks[id] || {}; ticks[id][el.dataset.i] = !ticks[id][el.dataset.i]; return S.refreshSheet(); }
      if (a === 'ready') return St.setStatus(id, 'ready').then(function () { S.toast('Готово! Курьер получил задание'); S.close(); });
      if (a === 'menu') { var v = !el.classList.contains('on'); return St.setMenu(id, v).then(function () { S.render(); S.toast(v ? 'Снова в меню' : 'Гости видят «нет в наличии»'); }); }
    }
  });
})();
