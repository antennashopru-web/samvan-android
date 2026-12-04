/* SAMVAN Курьер — что забрать и куда нести, звонок гостю, «Проведите — доставлено», итоги смены. */
(function () {
  var S = window.Staff, esc = S.esc, ic = S.ic, rub = S.rub, St = S.Store;
  var checked = {};

  function mine() { return (St.db.orders || []).filter(function (o) { return o.status === 'ready' || o.status === 'delivering'; }).sort(function (a, b) { return (b.status === 'delivering') - (a.status === 'delivering') || a.at - b.at; }); }
  function floor(o) { return o.room <= 20 ? '1 этаж' : '2 этаж'; }
  function since(o, st) { var t = o.at; o.hist.forEach(function (h) { if (h.st === st) t = h.at; }); return t; }
  function what(o) { return o.items.length ? o.items.map(function (x) { return x.name.split(',')[0] + (x.qty > 1 ? ' × ' + x.qty : ''); }).join(', ') : o.title; }
  function from(o) { return o.kind === 'food' ? 'ЗАБРАТЬ НА КУХНЕ' : 'ВЗЯТЬ НА РЕСЕПШЕНЕ'; }

  function list() {
    var m = mine(), first = m[0], rest = m.slice(1);
    var head = '<div class="hello"><small>' + esc(S.me.name) + '</small><h1>Мои доставки</h1></div>';
    if (!first) return head + '<div class="empty">Пока доставок нет. Новая придёт со звонком.</div>';
    var big = first.status === 'delivering'
      ? '<div class="tile acc" data-act="open" data-id="' + first.id + '"><div class="row"><span class="badge white" style="background:#fff;color:var(--acc)">НЕСУ</span><span class="grow"></span><span class="lbl">в пути ' + S.mins(since(first, 'delivering')) + ' мин</span></div>' +
        '<div class="row" style="align-items:baseline;margin-top:8px"><span class="huge">№ ' + first.room + '</span><b>' + floor(first) + '</b></div><div style="margin-top:6px;font-weight:500">' + esc(what(first)) + '</div>' +
        '<button class="btn block white" data-act="open" data-id="' + first.id + '">' + ic('arrow') + 'Открыть доставку</button></div>'
      : '<div class="tile acc"><div class="row"><span class="badge" style="background:#fff;color:var(--acc)">' + from(first) + '</span><span class="grow"></span><span class="lbl">готов ' + S.ago(since(first, 'ready')) + '</span></div>' +
        '<div class="row" style="align-items:baseline;margin-top:8px"><span class="huge">№ ' + first.room + '</span><b>' + floor(first) + '</b></div><div style="margin-top:6px;font-weight:500">' + esc(what(first)) + '</div>' +
        '<button class="btn block white" data-act="take" data-id="' + first.id + '">' + ic('arrow') + 'Забрал, несу</button></div>';
    return head + big + rest.map(function (o) {
      return '<div class="tile sm" data-act="' + (o.status === 'delivering' ? 'open' : 'take') + '" data-id="' + o.id + '"><div class="row"><span class="badge ' + (o.kind === 'food' ? 'done' : 'work') + '">' + (o.status === 'delivering' ? 'НЕСУ' : from(o)) + '</span><span class="grow"></span><span class="note" style="margin:0">' + esc(o.when) + '</span></div>' +
        '<div class="row" style="margin-top:8px"><span class="big">№ ' + o.room + '</span><span class="mute grow">' + floor(o) + '</span><button class="btn round" data-act="call" data-phone="' + esc(o.phone) + '">' + ic('phone') + '</button></div>' +
        '<div class="sub" style="margin-top:4px">' + esc(what(o)) + (o.total ? ' · ' + rub(o.total) : '') + (o.note ? ' · ' + esc(o.note) : '') + '</div></div>';
    }).join('');
  }

  function detail(id) {
    var o = St.order(id); if (!o || o.status !== 'delivering') return null;
    var c = checked[id] = checked[id] || {};
    var rows = (o.items.length ? o.items.map(function (x, i) { return [i, x.name.split(',')[0] + (x.qty > 1 ? ' × ' + x.qty : '')]; }) : [[0, o.title]]);
    if (o.kind === 'food') rows.push(['c', 'Приборы и салфетки']);
    return '<div class="tile acc"><div class="lbl" style="font-weight:600">Несите в номер</div><div style="font-size:84px;font-weight:800;letter-spacing:-.05em;line-height:1">№ ' + o.room + '</div>' +
      '<div class="row" style="margin-top:8px">' + ic('pin') + '<span>' + floor(o) + '</span></div></div>' +
      '<div class="tile sm"><div class="row"><div class="grow"><b>' + esc(o.guest) + '</b><div class="note">' + esc(o.note || 'заявка ' + o.num) + '</div></div>' +
      '<button class="btn round" data-act="call" data-phone="' + esc(o.phone) + '">' + ic('phone') + '</button><button class="btn round wa" data-act="wa" data-phone="' + esc(o.phone) + '">' + ic('chat') + '</button></div></div>' +
      '<div class="tile sm"><h3>Проверьте, всё ли в пакете</h3>' + rows.map(function (r) {
        return '<button class="check ' + (c[r[0]] ? 'on' : '') + '" data-act="tick" data-id="' + id + '" data-i="' + r[0] + '"><span class="bx">' + ic('check') + '</span><span class="nm grow" style="text-decoration:none;color:var(--fg)">' + esc(r[1]) + '</span></button>';
      }).join('') + '<div class="warnbox" style="background:var(--grn-bg);color:var(--grn)">' + ic('check') + 'Деньги брать не нужно · ' + esc(o.pay) + '</div></div>' +
      '<div class="slide" id="slide" data-id="' + id + '"><div class="fill"></div><div class="lbl2">Проведите — доставлено</div><div class="knob">' + ic('arrow') + '</div></div>';
  }

  function shift() {
    var d = (St.db.orders || []).filter(function (o) { return o.status === 'done' && o.kind !== 'service'; });
    var avg = d.length ? Math.round(d.reduce(function (s, o) { var a = since(o, 'delivering'), b = since(o, 'done'); return s + (b - a) / 60000; }, 0) / d.length) : 0;
    return '<div class="hello"><small>Сегодня</small><h1>Моя смена</h1></div>' +
      '<div class="grid2"><div class="tile acc"><div class="huge">' + d.length + '</div><div class="lbl">' + S.plural(d.length, 'доставка', 'доставки', 'доставок') + '</div></div>' +
      '<div><div class="tile sm" style="margin-top:0"><div class="big">' + Math.max(1, avg) + ' мин</div><div class="note">в среднем</div></div><div class="tile sm" style="margin-top:10px"><div class="big">5,0 <span style="color:#E9B44C">★</span></div><div class="note">оценка гостей</div></div></div></div>' +
      '<div class="tile sm"><h3>Сегодня</h3><div class="list">' + d.slice(0, 12).map(function (o) {
        return '<div class="li"><span class="btn round" style="background:var(--grn-bg);color:var(--grn);width:32px;height:32px">' + ic('check') + '</span><div class="grow"><b>№ ' + o.room + ' · ' + esc(o.title) + '</b><div class="note">' + S.hm(since(o, 'done')) + '</div></div></div>';
      }).join('') + '</div></div>';
  }

  // «Проведите — доставлено»: тянем кружок вправо до конца.
  function bindSlide() {
    var s = document.getElementById('slide'); if (!s) return;
    var knob = s.querySelector('.knob'), fill = s.querySelector('.fill'), x0 = null, max = 0;
    s.onpointerdown = function (e) { x0 = e.clientX; max = s.clientWidth - knob.clientWidth - 12; s.setPointerCapture(e.pointerId); };
    s.onpointermove = function (e) { if (x0 == null) return; var dx = Math.max(0, Math.min(max, e.clientX - x0)); knob.style.left = 6 + dx + 'px'; fill.style.width = dx + 34 + 'px'; };
    s.onpointerup = s.onpointercancel = function (e) {
      if (x0 == null) return; var dx = e.clientX - x0; x0 = null;
      if (dx >= max * .85) { St.setStatus(s.dataset.id, 'done').then(function () { S.toast('Доставлено! Гость и ресепшен видят'); S.close(); }); }
      else { knob.style.left = '6px'; fill.style.width = '0'; }
    };
  }

  S.role('courier', {
    tabs: [
      { name: 'Доставки', render: list, count: function () { return mine().filter(function (o) { return o.status === 'ready'; }).length; } },
      { name: 'Моя смена', render: shift }
    ],
    afterSheet: bindSlide,
    headRight: function () { return '<span class="badge done" style="padding:9px 12px;font-size:12px">● На смене</span>'; },
    alertOn: function (o) { return o.status === 'ready'; },
    alertText: function (o) { return ['Новая доставка · № ' + o.room, (o.kind === 'food' ? 'Забрать на кухне: ' : 'Взять на ресепшене: ') + what(o)]; },
    demo: function (db, mk) { return mk(db, 'ready', 0, { kitchen: Math.random() < .6 }); },
    act: function (a, el) {
      var id = el.dataset.id;
      if (a === 'take') return St.setStatus(id, 'delivering').then(function () { S.sheet(function () { return detail(id); }); });
      if (a === 'open') return S.sheet(function () { return detail(id); });
      if (a === 'tick') { var c = checked[id] = checked[id] || {}; c[el.dataset.i] = !c[el.dataset.i]; return S.refreshSheet(); }
    }
  });
})();
