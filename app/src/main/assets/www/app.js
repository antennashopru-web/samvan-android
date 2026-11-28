// Встроенная версия SAMVAN: страницы по адресу после «#», корзина в памяти телефона.
// Без сервера бронь и заказ нельзя оплатить, поэтому заявка уходит на ресепшен звонком или SMS.
(function () {
  "use strict";

  var D = window.SAMVAN;
  var HOTEL = {
    phone: "+7 (981) 021-61-61",
    tel: "+79810216161",
    address: "Ярославская обл., Переславль-Залесский, ул. Тихонравова, 45",
    map: "https://yandex.ru/maps/org/97973045903",
    checkIn: "14:00",
    checkOut: "12:00",
    rooms: 40,
    // Мессенджеры ресепшена. WhatsApp предполагается на том же номере (ждём подтверждения от гостиницы),
    // ник Telegram пока не известен: пока он пустой, кнопка Telegram не показывается.
    wa: "79810216161",
    tg: "",
    reviews: "https://yandex.ru/maps/org/97973045903/reviews/",
    route: "https://yandex.ru/maps/?rtext=~" + encodeURIComponent("Переславль-Залесский, улица Тихонравова, 45"),
  };
  var LOGO = '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="26" fill="#FF5A1F"/><path d="M29 54 A21 21 0 0 1 71 54 Z" fill="#fff"/><path d="M20 67 q7.5 -6 15 0 t15 0 t15 0 t15 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M30 80 q5 -4.5 10 0 t10 0 t10 0 t10 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>';

  var app = document.getElementById("app");
  function t(s) { return s; }
  // Язык: тексты переводит i18n.js, здесь только переключатель.
  function langSwitch() {
    var cur = window.SAMVAN_LANG || "ru";
    return '<p class="muted small" style="margin-top:6px" translate="no">Язык · Language · Լեզու</p><div class="seg">' +
      [["ru", "Русский"], ["en", "English"], ["hy", "Հայերեն"]].map(function (o) {
        return '<button data-lang-set="' + o[0] + '"' + (cur === o[0] ? ' class="on"' : "") + ">" + o[1] + "</button>"; }).join("") + "</div>";
  }

  // ---------- помощники ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function rub(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "\u00a0₽";
  }
  function room(slug) { return D.rooms.filter(function (r) { return r.slug === slug; })[0]; }
  function item(slug) { return D.services.filter(function (s) { return s.slug === slug; })[0]; }
  function toast(text) {
    var t = document.getElementById("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function guests(n) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + " гость";
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + " гостя";
    return n + " гостей";
  }

  // ---------- корзина ----------
  var cart = {};
  try { cart = JSON.parse(localStorage.getItem("samvan-cart") || "{}") || {}; } catch (e) { cart = {}; }
  function saveCart() {
    try { localStorage.setItem("samvan-cart", JSON.stringify(cart)); } catch (e) {}
    var n = 0;
    for (var k in cart) n += cart[k];
    var b = document.getElementById("cartBadge");
    b.hidden = n === 0;
    b.textContent = n;
    updateFab();
  }
  // Плавающая кнопка корзины: видна в магазине и на карточке товара, пока в корзине что-то есть.
  function updateFab() {
    var f = document.getElementById("cartFab");
    if (!f) return;
    var page = (location.hash || "#home").slice(1).split("/")[0];
    var lines = cartLines(), n = 0;
    lines.forEach(function (l) { n += l.q; });
    f.hidden = !n || (page !== "shop" && page !== "item");
    document.body.classList.toggle("has-fab", !f.hidden);
    document.getElementById("cartFabN").textContent = n;
    document.getElementById("cartFabSum").textContent = n ? rub(total(lines)) : "";
  }
  function addToCart(slug, d) {
    cart[slug] = (cart[slug] || 0) + (d || 1);
    if (cart[slug] <= 0) delete cart[slug];
    saveCart();
  }
  function cartLines() {
    var out = [];
    for (var k in cart) { var s = item(k); if (s) out.push({ s: s, q: cart[k] }); }
    return out;
  }

  // ---------- профиль гостя и история (только в памяти этого телефона) ----------
  function load(key, def) { try { return JSON.parse(localStorage.getItem(key) || "null") || def; } catch (e) { return def; } }
  function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  var profile = load("samvan-profile", {});
  var history = load("samvan-history", []);
  function remember(entry) {
    if (history.length && history[0].text === entry.text) return; // та же заявка ещё раз
    entry.at = Date.now();
    history.unshift(entry);
    history = history.slice(0, 50);
    store("samvan-history", history);
  }
  function guestLines() {
    var t = "";
    if (profile.name) t += "\nГость: " + profile.name;
    if (profile.phone) t += "\nТелефон: " + profile.phone;
    return t;
  }

  // ---------- избранное и «с этим заказывают» ----------
  var fav = load("samvan-fav", {});
  // Тема: auto (как в телефоне), light, dark.
  var theme = load("samvan-theme", "auto");
  function applyTheme() {
    var dark = theme === "dark" || (theme === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  }
  applyTheme();
  function isFav(slug) { return !!fav[slug]; }
  function toggleFav(slug) { if (fav[slug]) delete fav[slug]; else fav[slug] = 1; store("samvan-fav", fav); }
  function heart(slug, big) {
    return '<button class="fav' + (big ? " fav-big" : "") + (isFav(slug) ? " on" : "") + '" data-fav="' + slug + '" aria-label="' + t("В избранное") + '">' +
      '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>';
  }
  // Что логично докупить к услуге.
  var PAIRS = {
    juices: ["breakfast", "fondant", "late-checkout"],
    shashlik: ["juices", "cheese-champagne", "late-checkout"],
    breakfast: ["juices", "late-checkout", "fondant"],
    "cheese-champagne": ["room-decor", "fondant", "late-checkout"],
    fondant: ["cheese-champagne", "juices", "breakfast"],
    "massage-60": ["late-checkout", "cheese-champagne", "juices"],
    "late-checkout": ["breakfast", "massage-60", "transfer"],
    "room-decor": ["cheese-champagne", "fondant", "massage-60"],
    transfer: ["late-checkout", "breakfast", "juices"],
  };
  function suggest(slugs) {
    var out = [];
    slugs.forEach(function (sl) { (PAIRS[sl] || []).forEach(function (x) { if (slugs.indexOf(x) < 0 && out.indexOf(x) < 0 && item(x)) out.push(x); }); });
    return out.slice(0, 4);
  }
  function suggestBlock(slugs) {
    var list = suggest(slugs);
    if (!list.length) return "";
    return '<p class="h2">' + t("С этим заказывают") + '</p><div class="items">' + list.map(function (x) { return itemCard(item(x)); }).join("") + "</div>";
  }
  // Пакет «Для двоих» на главной: набор услуг по обычным ценам, одним нажатием в корзину.
  var BUNDLE = ["room-decor", "cheese-champagne", "late-checkout"];

  // ---------- отправка заявки на ресепшен ----------
  function sendBlock(text) {
    var sms = "sms:" + HOTEL.tel + "?body=" + encodeURIComponent(text);
    return (
      '<div class="card pad" style="display:grid;gap:12px">' +
      '<p class="h2" style="margin:0">' + t("Отправить на ресепшен") + "</p>" +
      '<p class="muted small">' + t("Без сервера оплатить онлайн нельзя. Отправьте заявку в мессенджер, SMS или позвоните: администратор подтвердит и расскажет, как оплатить.") + "</p>" +
      '<div class="preview" id="preview">' + esc(text) + "</div>" +
      '<div class="btn-row">' +
      (HOTEL.wa ? '<a class="btn btn-wa" href="https://wa.me/' + HOTEL.wa + "?text=" + encodeURIComponent(text) + '">' + t("Отправить в WhatsApp") + "</a>" : "") +
      (HOTEL.tg ? '<a class="btn btn-tg" href="https://t.me/' + HOTEL.tg + '" data-tg>' + t("Написать в Telegram") + "</a>" : "") +
      '<a class="btn" href="' + esc(sms) + '">' + t("Отправить SMS") + "</a>" +
      '<a class="btn btn-dark" href="tel:' + HOTEL.tel + '">' + t("Позвонить") + " " + esc(HOTEL.phone) + "</a>" +
      '<button class="btn btn-outline" data-copy>' + t("Скопировать текст") + "</button>" +
      "</div></div>"
    );
  }
  function copyPreview() {
    var p = document.getElementById("preview");
    if (!p) return;
    var text = p.textContent;
    function done() { toast("Текст скопирован"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("Не удалось скопировать"); }
      ta.remove();
    }
  }

  // ---------- страницы ----------
  function home() {
    var r = D.rooms.slice().sort(function (a, b) { return a.price - b.price; })[0];
    return (
      '<div class="page">' +
      '<div class="logo">' + LOGO + "SAMVAN</div>" +
      '<div class="hero"><img src="photos/hero.jpg" alt="">' +
      '<div class="hero-text"><p class="eyebrow">Гостиница в Переславле-Залесском</p>' +
      '<h1 class="title">Вечер, который <em>хочется повторить</em></h1>' +
      '<a class="btn" href="#book">Забронировать номер</a></div></div>' +
      '<div class="grid2">' +
      '<a class="card stat" href="' + HOTEL.reviews + '"><b>5,0 ★</b><span class="muted small">' + t("рейтинг на Яндекс Картах, 119 оценок") + "</span></a>" +
      '<div class="card stat"><b>от ' + rub(r.price) + '</b><span class="muted small">за ночь</span></div>' +
      '<div class="card stat"><b>' + HOTEL.rooms + '</b><span class="muted small">номеров</span></div>' +
      '<div class="card stat"><b>24/7</b><span class="muted small">ресепшен</span></div>' +
      "</div>" +
      promoBlock() +
      '<a class="card pad info-tile" href="#info"><span class="info-ico">i</span><span><b>' + t("Гостю") + '</b><span class="muted small">' + t("Заезд, Wi-Fi, парковка, питомцы, как добраться") + "</span></span></a>" +
      '<a class="card room" href="#tour"><div class="ph" style="height:170px"><img src="hotels/samvan/real/preview.jpg" alt=""></div>' +
      '<div class="body"><p class="eyebrow">3D-тур</p><p class="h2" style="margin:0;font-size:20px">Посмотрите номера в 3D</p>' +
      '<p class="muted small">Настоящие фото 360°: осмотритесь, загляните в ванную</p></div></a>' +
      '<a class="card dark pad" href="#shop" style="display:grid;gap:6px"><p class="eyebrow">Магазин в номер</p>' +
      '<p class="h2" style="margin:0">Завтрак, соки, шашлык и массаж</p><p class="muted small">Выберите, а мы привезём в номер</p></a>' +
      '<p class="h2">Номера</p>' + D.rooms.map(roomCard).join("") +
      "</div>"
    );
  }
  function promoBlock() {
    var list = BUNDLE.map(item).filter(Boolean);
    var sum = list.reduce(function (a, x) { return a + x.price; }, 0);
    var sale = D.services.filter(function (x) { return x.oldPrice; })[0];
    return (
      '<div class="card pad promo"><p class="eyebrow">' + t("Пакет «Для двоих»") + '</p>' +
      '<p class="h2" style="margin:0">' + list.map(function (x) { return esc(x.name); }).join(" + ") + "</p>" +
      '<p class="price">' + rub(sum) + "</p>" +
      '<button class="btn" data-bundle>' + t("Добавить всё в корзину") + "</button></div>" +
      (sale ? '<a class="card pad sale" href="#item/' + sale.slug + '"><span class="sale-tag">−' + Math.round((1 - sale.price / sale.oldPrice) * 100) + '%</span><span><b>' + esc(sale.name) + "</b>" +
        '<span class="price" style="font-size:18px">' + rub(sale.price) + '<span class="old">' + rub(sale.oldPrice) + "</span></span></span></a>" : "")
    );
  }
  function infoPage() {
    var rows = [
      [t("Заезд"), t("с") + " " + HOTEL.checkIn], [t("Выезд"), t("до") + " " + HOTEL.checkOut],
      [t("Ресепшен"), t("круглосуточно")], [t("Wi-Fi"), t("бесплатно, пароль на ресепшене")],
      [t("Парковка"), t("бесплатно")], [t("Питомцы"), t("до 5 кг, платно")],
      [t("Завтрак"), t("под заказ, в магазине приложения")], [t("Номеров"), String(HOTEL.rooms)],
    ];
    return (
      '<div class="page"><p class="eyebrow">' + t("Гостю") + '</p><h1 class="title">' + t("Всё, что <em>нужно знать</em>") + "</h1>" +
      '<div class="card pad"><div class="facts">' + rows.map(function (r) { return '<div class="fact"><span>' + r[0] + "</span><b>" + r[1] + "</b></div>"; }).join("") + "</div></div>" +
      '<div class="card pad" style="display:grid;gap:10px"><p class="muted small">' + t("Адрес") + '</p><p style="font-weight:600">' + esc(t(HOTEL.address)) + "</p>" +
      '<a class="btn btn-dark" href="' + HOTEL.route + '">' + t("Построить маршрут") + "</a>" +
      '<a class="btn btn-outline" href="' + HOTEL.map + '">' + t("Открыть на карте") + "</a></div>" +
      '<div class="card pad dark" style="display:grid;gap:10px"><p class="h2" style="margin:0">' + t("Понравилось у нас?") + "</p>" +
      '<p class="muted small">' + t("Оценка на Яндекс Картах помогает другим гостям выбрать нас.") + "</p>" +
      '<a class="btn" href="' + HOTEL.reviews + '">' + t("Оценить на Яндекс Картах") + " ★</a></div>" +
      '<p class="muted small">' + t("Остальное подскажет ресепшен:") + ' <a href="tel:' + HOTEL.tel + '" style="color:var(--accent);font-weight:600">' + esc(HOTEL.phone) + "</a></p>" +
      "</div>"
    );
  }
  function roomCard(r) {
    return (
      '<a class="card room" href="#room/' + r.slug + '"><div class="ph"><img src="' + r.photo + '" alt="" loading="lazy"></div>' +
      '<div class="body"><p class="h2" style="margin:0;font-size:20px">' + esc(r.name) + "</p>" +
      '<p class="muted small">До ' + guests(r.capacity) + "</p>" +
      '<p class="price">' + rub(r.price) + " <small>за ночь</small></p></div></a>"
    );
  }
  function rooms() {
    return '<div class="page"><p class="eyebrow">Номера</p><h1 class="title">Выберите <em>номер</em></h1>' +
      '<p class="muted small">Заезд с ' + HOTEL.checkIn + ", выезд до " + HOTEL.checkOut + ". Бесплатная парковка и Wi-Fi.</p>" +
      D.rooms.map(roomCard).join("") + "</div>";
  }
  function roomPage(slug) {
    var r = room(slug);
    if (!r) return rooms();
    return (
      '<div class="page"><a class="back" href="#rooms">← Все номера</a>' +
      '<div class="detail-ph"><img src="' + r.photo + '" alt=""></div>' +
      '<div class="card pad" style="display:grid;gap:12px"><h1 class="title" style="font-size:28px">' + esc(r.name) + "</h1>" +
      '<p class="price">' + rub(r.price) + " <small>за ночь · до " + guests(r.capacity) + "</small></p>" +
      "<p>" + esc(r.description) + "</p>" +
      '<div class="chips">' + r.amenities.map(function (a) { return '<span class="chip">' + esc(a) + "</span>"; }).join("") + "</div>" +
      '<div class="btn-row"><a class="btn" href="#book/' + r.slug + '">Забронировать</a>' +
      (T.bySlug[r.slug] ? '<a class="btn btn-dark" href="#tour/' + T.bySlug[r.slug] + '">Смотреть в 3D</a>' : "") +
      "</div></div></div>"
    );
  }
  function itemCard(s) {
    return (
      '<div class="card item"><a href="#item/' + s.slug + '"><img src="' + s.photo + '" alt="" loading="lazy"></a>' +
      (s.badge ? '<span class="tag">' + esc(s.badge) + "</span>" : "") +
      '<button class="add" data-add="' + s.slug + '" aria-label="' + t("В корзину") + '">+</button>' + heart(s.slug) +
      '<a class="body" href="#item/' + s.slug + '"><span class="name">' + esc(s.name) + "</span>" +
      (s.unit ? '<span class="muted small">' + esc(s.unit) + "</span>" : "") +
      '<span class="price">' + rub(s.price) + (s.oldPrice ? '<span class="old">' + rub(s.oldPrice) + "</span>" : "") + "</span></a></div>"
    );
  }
  var shopFav = false;
  function shop() {
    var lines = cartLines();
    return (
      '<div class="page"><p class="eyebrow">Магазин в номер</p><h1 class="title">Закажите <em>в номер</em></h1>' +
      (Object.keys(fav).length ? '<div class="chips"><a class="chip' + (shopFav ? "" : " chip-on") + '" href="#shop">' + t("Все") + '</a><a class="chip' + (shopFav ? " chip-on" : "") + '" href="#shop/fav">♥ ' + t("Избранное") + " · " + Object.keys(fav).length + "</a></div>" : "") +
      '<div class="items">' + D.services.filter(function (x) { return !shopFav || isFav(x.slug); }).map(itemCard).join("") + "</div></div>"
    );
  }
  function itemPage(slug) {
    var s = item(slug);
    if (!s) return shop();
    return (
      '<div class="page"><a class="back" href="#shop">← Магазин</a>' +
      '<div class="detail-ph" style="position:relative"><img src="' + s.photo + '" alt="">' + heart(s.slug, true) + "</div>" +
      '<div class="card pad" style="display:grid;gap:14px">' +
      (s.badge ? '<p class="eyebrow">' + esc(s.badge) + "</p>" : "") +
      '<h1 class="title" style="font-size:28px">' + esc(s.name) + "</h1>" +
      '<p class="price">' + rub(s.price) + (s.oldPrice ? '<span class="old">' + rub(s.oldPrice) + "</span>" : "") +
      (s.unit ? " <small>" + esc(s.unit) + "</small>" : "") + "</p>" +
      "<p>" + esc(s.story) + "</p>" +
      '<p style="font-weight:600">Что входит</p><ul class="list">' + s.includes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<div class="facts">' + s.facts.map(function (f) { return '<div class="fact"><span>' + esc(f.label) + "</span><b>" + esc(f.value) + "</b></div>"; }).join("") + "</div>" +
      '<button class="btn" data-add="' + s.slug + '">' + t("В корзину") + "</button></div>" +
      suggestBlock([s.slug]) + "</div>"
    );
  }
  function total(lines) { return lines.reduce(function (a, l) { return a + l.s.price * l.q; }, 0); }
  function cartPage() {
    var lines = cartLines();
    if (!lines.length) {
      return '<div class="page"><a class="back" href="#shop">← Магазин</a><div class="card pad" style="display:grid;gap:12px">' +
        '<p class="h2" style="margin:0">Корзина пуста</p><p class="muted">Добавьте что-нибудь из магазина.</p>' +
        '<a class="btn" href="#shop">В магазин</a></div></div>';
    }
    var sum = total(lines);
    return (
      '<div class="page"><a class="back" href="#shop">← Магазин</a><h1 class="title">Корзина</h1>' +
      '<div class="card pad">' +
      lines.map(function (l) {
        return '<div class="line"><div class="ph"><img src="' + l.s.photo + '" alt=""></div>' +
          '<div><div style="font-weight:600;font-size:15px">' + esc(l.s.name) + '</div><div class="muted small">' + rub(l.s.price) + "</div></div>" +
          '<div class="qty"><button data-dec="' + l.s.slug + '">−</button><b>' + l.q + '</b><button data-add="' + l.s.slug + '">+</button></div></div>';
      }).join("") +
      '<div class="total" style="margin-top:12px"><span>Итого</span><span>' + rub(sum) + "</span></div></div>" +
      '<div class="card pad" style="display:grid;gap:12px">' +
      '<label class="field">Номер комнаты или имя гостя<input id="who" autocomplete="name" value="' + esc(profile.room || profile.name || "") + '"></label>' +
      '<label class="field">Когда привезти<input id="when" placeholder="например, завтра к 9:00"></label>' +
      '<label class="field">Комментарий<textarea id="note"></textarea></label></div>' +
      '<div id="send">' + sendBlock(orderText(lines)) + "</div>" +
      suggestBlock(lines.map(function (l) { return l.s.slug; })) + "</div>"
    );
  }
  function orderText(lines) {
    var v = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; };
    var t = "Заказ в номер (приложение SAMVAN)\n";
    lines.forEach(function (l) { t += "• " + l.s.name + " × " + l.q + " = " + rub(l.s.price * l.q) + "\n"; });
    t += "Итого: " + rub(total(lines));
    if (v("who")) t += "\nНомер / гость: " + v("who");
    if (v("when")) t += "\nКогда: " + v("when");
    if (v("note")) t += "\nКомментарий: " + v("note");
    return t + guestLines();
  }
  function isoDate(d) {
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function bookPage(slug) {
    var today = new Date();
    var tomorrow = new Date(today.getTime() + 864e5);
    return (
      '<div class="page"><a class="back" href="' + (slug ? "#room/" + slug : "#home") + '">← Назад</a>' +
      '<p class="eyebrow">Бронирование</p><h1 class="title">Заявка на <em>бронь</em></h1>' +
      '<div class="card pad" style="display:grid;gap:12px">' +
      '<label class="field">Номер<select id="room">' +
      D.rooms.map(function (r) { return '<option value="' + r.slug + '"' + (r.slug === slug ? " selected" : "") + ">" + esc(r.name) + " · " + rub(r.price) + "</option>"; }).join("") +
      "</select></label>" +
      '<div class="grid2"><label class="field">Заезд<input type="date" id="in" value="' + isoDate(today) + '" min="' + isoDate(today) + '"></label>' +
      '<label class="field">Выезд<input type="date" id="out" value="' + isoDate(tomorrow) + '" min="' + isoDate(tomorrow) + '"></label></div>' +
      '<label class="field">Гостей<input type="number" id="guests" min="1" max="6" value="2"></label>' +
      '<label class="field">Имя<input id="name" autocomplete="name" value="' + esc(profile.name || "") + '"></label>' +
      '<p class="muted small" id="calc"></p></div>' +
      '<div id="send"></div></div>'
    );
  }
  function bookText() {
    var v = function (id) { return (document.getElementById(id) || {}).value || ""; };
    var r = room(v("room"));
    var a = new Date(v("in") + "T00:00:00"), b = new Date(v("out") + "T00:00:00");
    var nights = Math.max(0, Math.round((b - a) / 864e5));
    var fmt = function (d) { return isNaN(d) ? "?" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }); };
    var calc = document.getElementById("calc");
    if (calc) calc.textContent = nights ? nights + " ноч. × " + rub(r.price) + " = " + rub(nights * r.price) + ". Точную цену подтвердит администратор." : "Проверьте даты: выезд позже заезда.";
    var t = "Заявка на бронь (приложение SAMVAN)\n" +
      "Номер: " + r.name + "\n" +
      "Заезд: " + fmt(a) + " с " + HOTEL.checkIn + "\n" +
      "Выезд: " + fmt(b) + " до " + HOTEL.checkOut + "\n" +
      "Гостей: " + v("guests");
    if (nights) t += "\nНочей: " + nights + ", ориентировочно " + rub(nights * r.price);
    if (v("name").trim()) t += "\nИмя: " + v("name").trim();
    if (profile.phone) t += "\nТелефон: " + profile.phone;
    return t;
  }
  function contacts() {
    return (
      '<div class="page"><p class="eyebrow">Контакты</p><h1 class="title">Мы на <em>связи</em> круглосуточно</h1>' +
      '<div class="card pad" style="display:grid;gap:14px">' +
      '<div><p class="muted small">Телефон ресепшена</p><p class="price">' + esc(HOTEL.phone) + "</p></div>" +
      '<a class="btn" href="tel:' + HOTEL.tel + '">Позвонить</a>' +
      (HOTEL.wa ? '<a class="btn btn-wa" href="https://wa.me/' + HOTEL.wa + '">' + t("Написать в WhatsApp") + "</a>" : "") +
      (HOTEL.tg ? '<a class="btn btn-tg" href="https://t.me/' + HOTEL.tg + '">' + t("Написать в Telegram") + "</a>" : "") +
      '<a class="btn btn-outline" href="sms:' + HOTEL.tel + '">' + t("Написать SMS") + "</a></div>" +
      '<a class="card pad info-tile" href="#info"><span class="info-ico">i</span><span><b>' + t("Информация для гостя") + '</b><span class="muted small">' + t("Заезд, Wi-Fi, парковка, как добраться") + "</span></span></a>" +
      '<a class="card pad info-tile" href="' + HOTEL.reviews + '"><span class="info-ico">★</span><span><b>' + t("Оценить нас") + '</b><span class="muted small">' + t("Отзыв на Яндекс Картах") + "</span></span></a>" +
      '<div class="card pad" style="display:grid;gap:10px"><p class="muted small">Адрес</p><p style="font-weight:600">' + esc(HOTEL.address) + "</p>" +
      '<a class="btn btn-dark" href="' + HOTEL.map + '">Открыть на карте</a></div>' +
      '<div class="facts">' +
      '<div class="fact"><span>Заезд</span><b>с ' + HOTEL.checkIn + "</b></div>" +
      '<div class="fact"><span>Выезд</span><b>до ' + HOTEL.checkOut + "</b></div>" +
      '<div class="fact"><span>Парковка</span><b>бесплатно</b></div>' +
      '<div class="fact"><span>Wi-Fi</span><b>бесплатно</b></div>' +
      '<div class="fact"><span>Питомцы</span><b>до 5 кг, платно</b></div>' +
      '<div class="fact"><span>Завтрак</span><b>под заказ</b></div>' +
      "</div></div>"
    );
  }

  function when(ms) {
    var d = new Date(ms);
    var loc = { en: "en-GB", hy: "hy-AM" }[window.SAMVAN_LANG] || "ru-RU";
    return d.toLocaleDateString(loc, { day: "numeric", month: "long" }) + ", " + d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  }
  function profilePage() {
    var initials = (profile.name || (window.SAMVAN_TR || t)("Гость")).trim().split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    return (
      '<div class="page"><p class="eyebrow">Профиль</p><h1 class="title">Мой <em>аккаунт</em></h1>' +
      '<div class="card pad dark profile-head"><span class="avatar">' + esc(initials) + '</span><div><p class="h2" style="margin:0;font-size:20px">' +
      esc(profile.name || "Гость SAMVAN") + '</p><p class="muted small">' + esc(profile.phone || "Заполните данные, и мы подставим их в заявки") + "</p></div></div>" +
      '<div class="card pad" style="display:grid;gap:12px" id="profileForm">' +
      '<label class="field">Имя и фамилия<input data-p="name" autocomplete="name" value="' + esc(profile.name || "") + '"></label>' +
      '<label class="field">Телефон<input data-p="phone" type="tel" autocomplete="tel" placeholder="+7" value="' + esc(profile.phone || "") + '"></label>' +
      '<label class="field">Номер комнаты (если вы уже у нас)<input data-p="room" inputmode="numeric" value="' + esc(profile.room || "") + '"></label>' +
      '<p class="muted small">Сохраняется само. Данные хранятся только на этом телефоне и никуда не отправляются, пока вы сами не отправите заявку.</p></div>' +
      '<div class="card pad" style="display:grid;gap:10px"><p class="muted small">' + t("Оформление") + "</p>" +
      '<div class="seg">' + [["auto", t("Как в телефоне")], ["light", t("Светлая")], ["dark", t("Тёмная")]].map(function (o) {
        return '<button data-theme-set="' + o[0] + '"' + (theme === o[0] ? ' class="on"' : "") + ">" + o[1] + "</button>"; }).join("") + "</div>" +
      langSwitch() + "</div>" +
      '<p class="h2">' + t("История") + "</p>" +
      (history.length ? history.map(function (h, i) {
        return '<details class="card pad hist"><summary><span class="hist-ico">' + (h.kind === "book" ? "🛏" : "🛍") + "</span>" +
          '<span class="hist-main"><b>' + esc(h.title) + '</b><span class="muted small">' + when(h.at) + "</span></span>" +
          (h.sum ? '<span class="hist-sum">' + rub(h.sum) + "</span>" : "") + "</summary>" +
          '<div class="preview" style="margin-top:12px">' + esc(h.text) + "</div>" +
          (h.items ? '<button class="btn btn-outline" style="margin-top:10px;width:100%" data-repeat="' + i + '">' + t("Повторить заказ") + "</button>" : "") +
          '<a class="btn btn-dark" style="margin-top:10px" href="' + HOTEL.reviews + '">' + t("Оценить на Яндекс Картах") + " ★</a>" +
          "</details>";
      }).join("") + '<button class="btn btn-outline" data-clear-history>Очистить историю</button>'
      : '<div class="card pad"><p class="muted">Здесь появятся ваши заявки на бронь и заказы в номер после отправки SMS или звонка.</p></div>') +
      "</div>"
    );
  }

  // ---------- 3D-тур (тот же, что на сайте: three.js + tour3d.js) ----------
  var T = window.SAMVAN_TOUR;
  var stopTour = null;
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      if (document.querySelector('script[data-src="' + src + '"]')) return ok();
      var s = document.createElement("script");
      s.src = src;
      s.setAttribute("data-src", src);
      s.onload = ok;
      s.onerror = fail;
      document.body.appendChild(s);
    });
  }
  function tourPage(start) {
    return (
      '<div class="page"><p class="eyebrow">3D-тур</p><h1 class="title">Номера <em>в 3D</em></h1>' +
      '<p class="muted small">Настоящие фото 360°: потяните, чтобы осмотреться, нажимайте на точки и на дверь в ванную. Пока это примеры номеров других гостиниц, скоро здесь будут фото SAMVAN.</p>' +
      '<div class="htour compact" id="htour"><div class="tour">' +
      '<div class="tour-list" role="tablist" id="tourList"></div>' +
      '<div class="stage" id="stage"><div class="fallback" id="tourFallback" hidden>3D не запускается на этом телефоне.</div>' +
      '<div class="hs-layer" id="hsLayer"></div><div class="ia-tip" id="iaTip" hidden></div>' +
      '<div class="doorfx" id="doorfx"><div class="leaf"></div></div>' +
      '<div class="hint" id="hint">Потяните, чтобы осмотреться · нажмите на точки и на дверь</div>' +
      '<div class="hud"><div class="tag" id="tag"><b>' + esc(T.name) + "</b>загрузка 3D…</div>" +
      '<div class="tools"><button type="button" id="btnDoor" hidden>Открыть дверь</button>' +
      '<button type="button" id="btnLight" aria-pressed="false">Вечер</button>' +
      '<button type="button" id="btnRotate" aria-pressed="true">Пауза</button>' +
      '<button type="button" id="btnFull">Во весь экран</button></div></div></div></div>' +
      '<div class="ia-chips" id="iaChips" hidden></div>' +
      '<input type="file" id="pano" accept="image/*" hidden>' +
      '<p class="upload-m"><label for="pano">Загрузить своё 360°-фото</label> — панорама 2:1 с телефона или камеры 360°.</p></div>' +
      (start && T.bySlugInv[start] ? '<a class="btn" href="#book/' + T.bySlugInv[start] + '">Забронировать этот номер</a>' : '<a class="btn" href="#book">Забронировать номер</a>') +
      "</div>"
    );
  }
  T.bySlugInv = {};
  for (var k in T.bySlug) T.bySlugInv[T.bySlug[k]] = k;
  function startTour(start) {
    var root = document.getElementById("htour");
    loadScript("tour/three.min.js").then(function () { return loadScript("tour/tour3d.js"); }).then(function () {
      if (!document.body.contains(root)) return;
      stopTour = window.ArgedaHotelTour(root, { base: T.base, rooms: T.rooms, interactive: T.interactive, baths: T.baths, start: start || undefined });
    }, function () {
      var f = document.getElementById("tourFallback");
      if (f) f.hidden = false;
    });
  }

  // ---------- маршруты ----------
  function render() {
    var h = (location.hash || "#home").slice(1).split("/");
    var page = h[0], arg = decodeURIComponent(h[1] || "");
    var html, tab = page;
    switch (page) {
      case "rooms": html = rooms(); break;
      case "room": html = roomPage(arg); tab = "rooms"; break;
      case "shop": shopFav = arg === "fav" && Object.keys(fav).length > 0; html = shop(); break;
      case "item": html = itemPage(arg); tab = "shop"; break;
      case "cart": html = cartPage(); tab = "shop"; break;
      case "book": html = bookPage(arg); tab = "rooms"; break;
      case "contacts": html = contacts(); break;
      case "profile": html = profilePage(); break;
      case "info": html = infoPage(); tab = "contacts"; break;
      case "tour": html = tourPage(arg); tab = "rooms"; break;
      default: html = home(); tab = "home";
    }
    if (stopTour) { try { stopTour(); } catch (e) {} stopTour = null; }
    app.innerHTML = html;
    window.scrollTo(0, 0);
    [].forEach.call(document.querySelectorAll(".tabs a"), function (a) { a.classList.toggle("on", a.getAttribute("data-tab") === tab); });
    if (page === "book") { fixBook(null); refreshBook(); }
    updateFab();
    if (page === "tour") startTour(arg);
  }
  // Даты и гости всегда допустимые: выезд позже заезда, гостей не больше, чем мест в номере.
  function fixBook(t) {
    var a = document.getElementById("in"), b = document.getElementById("out"), g = document.getElementById("guests");
    var r = room(document.getElementById("room").value);
    if (a && b && a.value) {
      var next = isoDate(new Date(new Date(a.value + "T00:00:00").getTime() + 864e5));
      b.min = next;
      if (!b.value || b.value < next) b.value = next;
    }
    if (g && r) {
      g.max = r.capacity;
      if (t === g && g.value === "") return;
      var n = Math.round(+g.value) || 1;
      g.value = Math.max(1, Math.min(r.capacity, n));
    }
  }
  function refreshBook() { document.getElementById("send").innerHTML = sendBlock(bookText()); }
  function refreshOrder() {
    var lines = cartLines();
    var s = document.getElementById("send");
    if (s && lines.length) s.innerHTML = sendBlock(orderText(lines));
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-add],[data-dec],[data-copy]");
    if (!t) return;
    e.preventDefault();
    if (t.hasAttribute("data-copy")) return copyPreview();
    var slug = t.getAttribute("data-add") || t.getAttribute("data-dec");
    addToCart(slug, t.hasAttribute("data-dec") ? -1 : 1);
    if (location.hash === "#cart") {
      // Пересобираем корзину, но не теряем то, что гость уже написал в полях.
      var keep = {};
      ["who", "when", "note"].forEach(function (id) { var el = document.getElementById(id); if (el) keep[id] = el.value; });
      render();
      for (var id in keep) { var el = document.getElementById(id); if (el) el.value = keep[id]; }
      refreshOrder();
    }
    else { toast("Добавлено: " + item(slug).name); if (location.hash === "#shop") render(); }
  });
  // Отправка заявки (SMS, звонок или копия текста) попадает в историю профиля.
  document.addEventListener("click", function (e) {
    var a = e.target.closest("#send a, #send [data-copy]");
    if (a) {
      var text = (document.getElementById("preview") || {}).textContent || "";
      if (location.hash === "#cart") {
        var lines = cartLines(), items = {};
        lines.forEach(function (l) { items[l.s.slug] = l.q; });
        remember({ kind: "order", title: "Заказ в номер · " + lines.length + " поз.", sum: total(lines), text: text, items: items });
      } else {
        var r = room((document.getElementById("room") || {}).value);
        var calc = (document.getElementById("calc") || {}).textContent || "";
        var m = calc.match(/= ([\d\s\u00a0]+)₽/);
        remember({ kind: "book", title: "Бронь · " + (r ? r.name : "номер"), sum: m ? +m[1].replace(/\D/g, "") : 0, text: text });
      }
      return;
    }
    var ls = e.target.closest("[data-lang-set]");
    if (ls && window.SAMVAN_SET_LANG) { window.SAMVAN_SET_LANG(ls.getAttribute("data-lang-set")); return; }
    var th = e.target.closest("[data-theme-set]");
    if (th) { theme = th.getAttribute("data-theme-set"); store("samvan-theme", theme); applyTheme(); render(); return; }
    var fv = e.target.closest("[data-fav]");
    if (fv) {
      e.preventDefault();
      toggleFav(fv.getAttribute("data-fav"));
      fv.classList.toggle("on", isFav(fv.getAttribute("data-fav")));
      if (location.hash === "#shop/fav" || (location.hash.indexOf("#shop") === 0 && Object.keys(fav).length < 2)) render();
      return;
    }
    if (e.target.closest("[data-bundle]")) {
      BUNDLE.forEach(function (x) { if (item(x)) cart[x] = (cart[x] || 0) + 1; });
      saveCart(); location.hash = "#cart"; return;
    }
    var rp = e.target.closest("[data-repeat]");
    if (rp) {
      var h = history[+rp.getAttribute("data-repeat")];
      if (h && h.items) { for (var k in h.items) if (item(k)) cart[k] = (cart[k] || 0) + h.items[k]; saveCart(); location.hash = "#cart"; }
      return;
    }
    if (e.target.closest("[data-clear-history]")) { history = []; store("samvan-history", history); render(); }
  });
  document.addEventListener("input", function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute("data-p")) {
      profile[e.target.getAttribute("data-p")] = e.target.value.trim();
      store("samvan-profile", profile);
      return;
    }
    if (location.hash.indexOf("#book") === 0) { fixBook(e.target); refreshBook(); }
    else if (location.hash === "#cart") refreshOrder();
  });
  window.addEventListener("hashchange", render);

  // Приложение передаёт ?online=1, если сайт работает: тогда плашка о недоступности не нужна.
  if (/[?&]online=1/.test(location.search)) document.getElementById("notice").hidden = true;

  saveCart();
  render();
})();
