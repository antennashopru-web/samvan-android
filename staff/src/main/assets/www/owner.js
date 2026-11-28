/* SAMVAN Хозяин — выручка, продажи, персонал, отзывы, тревоги, цены. Тёмная тема и золото. */
(function () {
  var S = window.Staff, esc = S.esc, ic = S.ic, rub = S.rub, St = S.Store;
  var period = 2; // 0 день, 1 неделя, 2 месяц, 3 год

  function done() { return (St.db.orders || []).filter(function (o) { return o.status === 'done'; }); }
  function todayRevenue() {
    // Номера (примерно: занятые × средняя цена) + заказы за сегодня.
    var rooms = (St.db.rooms || []).filter(function (r) { return r.st === 'busy' || r.st === 'out'; }).length;
    var sales = done().reduce(function (s, o) { return s + o.total; }, 0);
    return { rooms: rooms * 4200, sales: sales, total: rooms * 4200 + sales };
  }
  function alarms() {
    return (St.db.orders || []).filter(function (o) { return (o.status === 'new' && S.mins(o.at) >= 15); });
  }

  function summary() {
    var r = todayRevenue(), days = (St.db.days || []).slice(-6).concat([r.total]);
    var mx = Math.max.apply(null, days), prev = days[0] || 1, diff = Math.round((r.total - prev) * 100 / prev);
    var wd = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], d0 = new Date().getDay();
    var rooms = St.db.rooms || [], busy = rooms.filter(function (x) { return x.st === 'busy' || x.st === 'out'; }).length, load = Math.round(busy * 100 / (rooms.length || 1));
    var d = done(), paid = d.filter(function (o) { return o.total; }), avg = paid.length ? paid.reduce(function (s, o) { return s + o.total; }, 0) / paid.length : 0;
    var closeMins = d.length ? Math.round(d.reduce(function (s, o) { var e = o.hist[o.hist.length - 1].at; return s + (e - o.at) / 60000; }, 0) / d.length) : 0;
    var rv = St.db.reviews || [], rate = rv.length ? (rv.reduce(function (s, x) { return s + x.stars; }, 0) / rv.length) : 0;
    var h = new Date().getHours(), hi = h < 6 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
    return alarmTiles() + '<div class="hello"><small>Сегодня, ' + S.today() + '</small><h1>' + hi + ', ' + esc(S.me.name) + '</h1></div>' +
      '<div class="tile acc"><div class="lbl" style="font-weight:600">Выручка сегодня</div><div class="huge" style="margin-top:4px">' + rub(r.total) + '</div>' +
      '<span class="badge" style="background:#111;color:var(--acc);margin-top:10px">' + ic('up') + (diff >= 0 ? '+' : '') + diff + '% к прошлой неделе</span>' +
      '<div class="bars">' + days.map(function (v, i) { return '<i class="' + (i === 6 ? 'on' : '') + '" style="height:' + Math.max(6, v * 100 / mx) + '%;color:#111"></i>'; }).join('') + '</div>' +
      '<div class="days">' + days.map(function (v, i) { return '<span>' + wd[(d0 - 6 + i + 7) % 7] + '</span>'; }).join('') + '</div></div>' +
      '<div class="grid2"><div class="tile sm"><div class="lbl">Загрузка</div><div class="big">' + load + '%</div><div class="prog"><i style="width:' + load + '%"></i></div><div class="note">' + busy + ' из ' + rooms.length + ' номеров</div></div>' +
      '<div class="tile sm"><div class="lbl">Средний чек</div><div class="big">' + rub(avg) + '</div><div class="note">магазин и услуги</div></div>' +
      '<div class="tile sm"><div class="lbl">Заявки</div><div class="big">' + d.length + '</div><div class="note">закрыты в ср. за ' + closeMins + ' мин</div></div>' +
      '<div class="tile sm"><div class="lbl">Отзывы</div><div class="big">' + rate.toFixed(1).replace('.', ',') + ' <span style="color:var(--acc)">★</span></div><div class="note">' + rv.length + ' за последние дни</div></div></div>' +
      '<div class="note" style="margin:10px 6px">Выручка за номера считается примерно (занятые × средняя цена), пока нет данных из бронирований.</div>';
  }
  function alarmTiles() {
    var a = alarms(), bad = (St.db.reviews || []).filter(function (x) { return x.bad && !x.seen; });
    return a.map(function (o) {
      return '<div class="tile sm alarm"><div class="row">' + ic('alert') + '<b class="grow">Заявка без ответа ' + S.mins(o.at) + ' мин</b></div>' +
        '<div class="sub" style="margin:6px 0 10px">' + esc(o.title) + ' в № ' + o.room + ' · никто не принял</div>' +
        '<button class="btn red" data-act="call" data-phone="' + S.RECEPTION + '">' + ic('phone') + 'Позвонить на ресепшен</button></div>';
    }).join('') + bad.map(function (x) {
      return '<div class="tile sm alarm"><div class="row">' + ic('alert') + '<b class="grow">Жалоба гостя</b>' + S.stars(x.stars) + '</div><div class="sub" style="margin:6px 0 10px">«' + esc(x.text) + '» · ' + esc(x.who) + '</div>' +
        '<button class="btn" data-act="seen" data-who="' + esc(x.who) + '">Разобрался</button></div>';
    }).join('');
  }

  function sales() {
    var days = (St.db.days || []).concat([todayRevenue().total]);
    var v = period === 0 ? [todayRevenue().total] : period === 1 ? days.slice(-7) : days;
    var sum = v.reduce(function (s, x) { return s + x; }, 0), mx = Math.max.apply(null, v);
    var title = ['Сегодня', 'Последние 7 дней', 'Последние 28 дней', 'Год'][period];
    if (period === 3) { sum = sum * 13; }
    // Самое продаваемое — из готовых заказов.
    var top = {}; done().forEach(function (o) { o.items.forEach(function (x) { var t = top[x.id] || (top[x.id] = { name: x.name.split(',')[0], q: 0, s: 0 }); t.q += x.qty; t.s += x.qty * x.price; }); });
    var tl = Object.keys(top).map(function (k) { return top[k]; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 5);
    var td = todayRevenue(), pr = Math.round(td.rooms * 100 / (td.total || 1)), ps = 100 - pr; // доли — по сегодняшнему дню
    return '<div class="hello"><h1>Продажи</h1></div><div class="seg">' + ['День', 'Неделя', 'Месяц', 'Год'].map(function (t, i) { return '<button data-act="period" data-i="' + i + '" class="' + (i === period ? 'on' : '') + '">' + t + '</button>'; }).join('') + '</div>' +
      '<div class="tile"><div class="lbl">' + title + '</div><div class="big" style="margin-top:4px">' + rub(sum) + '</div>' +
      (v.length > 1 ? '<div class="bars thin">' + v.map(function (x, i) { return '<i class="' + (i === v.length - 1 ? 'on' : '') + '" style="height:' + Math.max(4, x * 100 / mx) + '%"></i>'; }).join('') + '</div>' : '') +
      (period === 3 ? '<div class="note">Год — оценка по последнему месяцу, пока нет полной истории.</div>' : '') + '</div>' +
      '<div class="tile"><h3>Откуда деньги</h3><div class="stack"><i style="flex:' + pr + ';background:var(--acc)"></i><i style="flex:' + ps + ';background:var(--fg)"></i></div>' +
      '<div class="legend" style="padding:0"><span><i style="background:var(--acc)"></i>Номера ' + pr + '%</span><span><i style="background:var(--fg)"></i>Магазин и услуги ' + ps + '%</span></div></div>' +
      '<div class="tile"><h3>Самое продаваемое сегодня</h3><div class="list">' + (tl.length ? tl.map(function (t, i) {
        return '<div class="li"><span class="rank ' + (i ? '' : 'on') + '">' + (i + 1) + '</span><div class="grow"><b>' + esc(t.name) + '</b><div class="note">' + t.q + ' шт</div></div><b>' + rub(t.s) + '</b></div>';
      }).join('') : '<div class="empty">Пока продаж нет</div>') + '</div></div>';
  }

  function team() {
    var st = St.db.staff || [], rv = St.db.reviews || [];
    return alarmTiles() + '<div class="hello"><h1>Персонал</h1><p>Сегодня</p></div><div class="tile sm"><div class="list">' + st.map(function (p) {
      return '<div class="li"><span class="av" style="background:' + p.c + '">' + p.ini + '</span><div class="grow"><b>' + esc(p.name) + ' · ' + esc(p.role) + '</b><div class="note">' + p.done + ' ' + S.plural(p.done, 'заявка', 'заявки', 'заявок') + ' · в среднем ' + p.avg + ' мин</div></div>' +
        '<b style="white-space:nowrap"><span style="color:var(--acc)">★</span> ' + p.rate.toFixed(1).replace('.', ',') + '</b></div>';
    }).join('') + '</div></div><h2>Отзывы гостей</h2>' + rv.map(function (x) {
      return '<div class="tile sm"><div class="row"><b class="grow">' + esc(x.who) + '</b>' + S.stars(x.stars) + '</div><div style="margin-top:8px;line-height:1.4">«' + esc(x.text) + '»</div><div class="note">' + S.ago(x.at) + '</div></div>';
    }).join('') + '<div class="note" style="margin:8px 6px">Персонал и отзывы примерные. Настоящие появятся с сервером.</div>';
  }

  function prices() {
    var p = St.db.prices || {};
    return '<div class="hello"><h1>Цены</h1><p>Изменения сразу видят гости и ресепшен</p></div><div class="tile sm"><div class="list">' + S.MENU.map(function (m) {
      var v = p[m.id] || m.price;
      return '<div class="li"><div class="grow"><b>' + esc(m.name) + '</b><div class="note">' + m.cat + '</div></div><button class="btn" data-act="price" data-id="' + m.id + '">' + rub(v) + '</button></div>';
    }).join('') + '</div></div>';
  }
  function priceSheet(id) {
    var m = S.menuItem(id), v = (St.db.prices || {})[id] || m.price;
    return '<h2>' + esc(m.name) + '</h2><label class="field"><span>Новая цена, ₽</span><input id="pr" type="number" inputmode="numeric" value="' + v + '"></label>' +
      '<button class="btn block acc" data-act="saveprice" data-id="' + id + '">Сохранить</button>';
  }

  S.role('owner', {
    tabs: [
      { name: 'Сводка', render: summary, count: function () { return alarms().length; } },
      { name: 'Продажи', render: sales }, { name: 'Персонал', render: team }, { name: 'Цены', render: prices }
    ],
    alertOn: function (o) { return (o.status === 'new' && S.mins(o.at) >= 15) || (o.status === 'done' && o.total >= 5000); },
    alertText: function (o) { return o.status === 'new' ? ['Заявка без ответа', o.title + ' · № ' + o.room] : ['Крупный заказ ' + rub(o.total), o.title + ' · № ' + o.room]; },
    demo: function (db, mk) { return mk(db, 'done', 0, { kitchen: Math.random() < .6 }); },
    act: function (a, el) {
      if (a === 'period') { period = +el.dataset.i; return S.render(); }
      if (a === 'seen') { (St.db.reviews || []).forEach(function (x) { if (x.who === el.dataset.who) x.seen = true; }); St.save(); return S.render(); }
      if (a === 'price') { var id = el.dataset.id; return S.sheet(function () { return priceSheet(id); }); }
      if (a === 'saveprice') {
        var v = +document.getElementById('pr').value; if (!(v > 0)) return S.toast('Введите цену');
        St.db.prices = St.db.prices || {}; St.db.prices[el.dataset.id] = Math.round(v); St.save();
        if (St.server()) St.call('POST', '/prices/' + el.dataset.id, { price: Math.round(v) }).catch(function (e) { S.toast(e.message); });
        S.toast('Цена сохранена'); return S.close();
      }
    }
  });
})();
