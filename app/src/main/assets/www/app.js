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
  // «до 2 гостей»: после «до» всегда родительный падеж (1 — «гостя»).
  function upTo(n) { return "до " + n + " " + (n % 10 === 1 && n % 100 !== 11 ? "гостя" : "гостей"); }
  function cap(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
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
  // Объёмные иконки (нарисованы в kie.ai): "@имя" → ico/имя.webp, иначе текст как есть.
  function ic(v) { return v && v.charAt(0) === "@" ? '<img class="ico-img" src="ico/' + v.slice(1) + '.webp" alt="">' : v; }
  function home() {
    var r = D.rooms.slice().sort(function (a, b) { return a.price - b.price; })[0];
    return (
      '<div class="page">' +
      '<div class="logo">' + LOGO + "SAMVAN</div>" +
      '<div class="hero">' + (matchMedia("(prefers-reduced-motion: reduce)").matches ? '<img src="photos/hero.jpg" alt="">' : '<video src="photos/welcome.mp4" poster="photos/welcome.jpg" autoplay muted loop playsinline preload="auto"></video>') +
      '<div class="hero-text"><p class="eyebrow">Гостиница в Переславле-Залесском</p>' +
      '<h1 class="title">Вечер, который <em>хочется повторить</em></h1>' +
      '<a class="btn" href="#book">Забронировать номер</a></div></div>' +
      '<div class="grid2">' +
      '<a class="card stat" href="' + HOTEL.reviews + '"><b>5,0 ★</b><span class="muted small">' + t("рейтинг на Яндекс Картах, 119 оценок") + "</span></a>" +
      '<div class="card stat"><b>от ' + rub(r.price) + '</b><span class="muted small">за ночь</span></div>' +
      '<div class="card stat"><b>' + HOTEL.rooms + '</b><span class="muted small">номеров</span></div>' +
      '<div class="card stat"><b>24/7</b><span class="muted small">ресепшен</span></div>' +
      "</div>" +
      qrBanner() +
      promoBlock() +
      servicesGrid() +
      '<div class="grid2">' +
      '<a class="card pad tile" href="#info"><span class="info-ico">i</span><b>' + t("Гостю") + '</b><span class="muted small">' + t("Заезд, Wi-Fi, парковка") + "</span></a>" +
      '<a class="card pad tile" href="#nearby"><span class="info-ico">' + ic("@nearby") + '</span><b>' + t("Что рядом") + '</b><span class="muted small">' + t("Озеро, музеи, кафе, такси") + "</span></a></div>" +
      '<a class="card room" href="#tour"><div class="ph" style="height:170px"><img src="hotels/samvan/real/preview.jpg" alt=""></div>' +
      '<div class="body"><p class="eyebrow">3D-тур</p><p class="h2" style="margin:0;font-size:20px">Загляните в SAMVAN в 3D</p>' +
      '<p class="muted small">Настоящий холл и ресепшен в 360°, номера и ванные</p></div></a>' +
      '<a class="card banner" href="#shop" style="gap:6px"><img src="photos/banner-breakfast.jpg" alt=""><p class="eyebrow">Магазин в номер</p>' +
      '<p class="h2" style="margin:0">Завтрак, соки, шашлык и массаж</p><p class="muted small">Выберите, а мы привезём в номер</p></a>' +
      '<p class="h2">Номера</p>' + D.rooms.map(roomCard).join("") +
      '<button class="card pad info-tile share-tile" data-share="app"><span class="info-ico">↗</span><span><b>' + t("Поделиться приложением") + '</b><span class="muted small">' + t("Отправьте ссылку друзьям одной кнопкой") + "</span></span></button>" +
      "</div>"
    );
  }
  function promoBlock() {
    var list = BUNDLE.map(item).filter(Boolean);
    var sum = list.reduce(function (a, x) { return a + x.price; }, 0);
    var sale = D.services.filter(function (x) { return x.oldPrice; })[0];
    return (
      '<div class="card banner promo" style="min-height:220px"><img src="photos/banner-romance.jpg" alt=""><p class="eyebrow">' + t("Пакет «Для двоих»") + '</p>' +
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
      '<p class="muted small">' + cap(upTo(r.capacity)) + "</p>" +
      '<p class="price">' + rub(r.price) + " <small>за ночь</small></p></div></a>"
    );
  }
  function rooms() {
    return '<div class="page"><p class="eyebrow">Номера</p><h1 class="title">Выберите <em>номер</em></h1>' +
      '<p class="muted small">Заезд с ' + HOTEL.checkIn + ", выезд до " + HOTEL.checkOut + ". Бесплатная парковка и Wi-Fi.</p>" +
      '<a class="card pad info-tile" href="#compare"><span class="info-ico">⇄</span><span><b>' + t("Сравнить номера") + '</b><span class="muted small">' + t("Цена, места и спальные места рядом") + "</span></span></a>" +
      D.rooms.map(roomCard).join("") + "</div>";
  }
  // Фото номера: снимок с сайта и кадры из его 3D-тура (пока это примеры, не SAMVAN).
  var GALLERY = {
    double: [["g_double_1", "Двуспальная кровать"], ["g_double_2", "Большое окно и шторы"], ["g_double_3", "Телевизор и Wi‑Fi"]],
    triple: [["g_triple_1", "Двуспальная кровать"], ["g_triple_2", "Диван — ещё одно спальное место"], ["g_triple_3", "Выход на балкон"]],
    family4: [["g_family4_1", "Спальные места"], ["g_family4_2", "Гостиная с диванами"], ["g_family4_3", "Окно в сад"]],
    six: [["g_six_1", "Две большие кровати"], ["g_six_2", "Ещё одна кровать"], ["g_six_3", "Окна во всю стену"]],
  };
  function photos(r) {
    return [{ src: r.photo, t: "" }].concat((GALLERY[r.slug] || []).map(function (g) { return { src: "photos/" + g[0] + ".jpg", t: g[1], demo: 1 }; }));
  }
  function gallery(r) {
    var list = photos(r);
    return '<div class="gal" data-gal="' + r.slug + '"><div class="gal-track">' +
      list.map(function (p, i) {
        return '<figure class="gal-slide" data-zoom="' + i + '"><img src="' + p.src + '" alt="" ' + (i ? 'loading="lazy"' : "") + ">" +
          (p.t ? "<figcaption>" + esc(p.t) + (p.demo ? "<i>" + t("пример из 3D-тура") + "</i>" : "") + "</figcaption>" : "") + "</figure>";
      }).join("") + "</div>" +
      (list.length > 1 ? '<div class="gal-dots">' + list.map(function (p, i) { return "<i" + (i ? "" : ' class="on"') + "></i>"; }).join("") + "</div>" : "") +
      '<span class="gal-zoom" aria-hidden="true">⤢</span></div>';
  }
  // Просмотр фото во весь экран: листать пальцем, двойное касание или щипок — увеличить.
  var lb = null;
  function openLightbox(slug, start) {
    var r = room(slug);
    if (!r) return;
    var list = photos(r), i = start, scale = 1, tx = 0, ty = 0;
    lb = document.createElement("div");
    lb.className = "lb";
    lb.innerHTML = '<button class="lb-x" aria-label="' + t("Закрыть") + '">×</button><div class="lb-stage"><img alt=""></div><div class="lb-cap"></div>' +
      '<button class="lb-nav lb-prev" aria-label="' + t("Назад") + '">‹</button><button class="lb-nav lb-next" aria-label="' + t("Дальше") + '">›</button>';
    document.body.appendChild(lb);
    document.body.classList.add("no-scroll");
    var img = lb.querySelector("img"), cap = lb.querySelector(".lb-cap");
    function apply() { img.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")"; }
    function show(n) {
      i = (n + list.length) % list.length; scale = 1; tx = ty = 0; apply();
      img.src = list[i].src;
      cap.textContent = (i + 1) + " / " + list.length + (list[i].t ? " · " + (window.SAMVAN_TR || t)(list[i].t) : "");
    }
    show(i);
    lb.querySelector(".lb-x").onclick = closeLightbox;
    lb.querySelector(".lb-prev").onclick = function () { show(i - 1); };
    lb.querySelector(".lb-next").onclick = function () { show(i + 1); };
    var st = lb.querySelector(".lb-stage"), pts = {}, start0 = null, lastTap = 0;
    function snap() { var a = []; for (var k in pts) a.push(pts[k]); return a; }
    st.addEventListener("pointerdown", function (e) {
      st.setPointerCapture(e.pointerId);
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var a = snap();
      start0 = { a: a.map(function (p) { return { x: p.x, y: p.y }; }), scale: scale, tx: tx, ty: ty, t: Date.now() };
      if (a.length === 1) {
        var now = Date.now();
        if (now - lastTap < 300) { scale = scale > 1 ? 1 : 2.5; tx = ty = 0; img.style.transition = "transform .2s"; apply(); setTimeout(function () { img.style.transition = ""; }, 220); lastTap = 0; start0 = null; }
        else lastTap = now;
      }
    });
    st.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId] || !start0) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var a = snap(), s0 = start0.a;
      if (a.length >= 2 && s0.length >= 2) {
        var d0 = Math.hypot(s0[0].x - s0[1].x, s0[0].y - s0[1].y), d1 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        scale = Math.max(1, Math.min(4, start0.scale * d1 / (d0 || 1)));
        if (scale === 1) tx = ty = 0;
        apply();
      } else if (a.length === 1 && scale > 1) {
        tx = start0.tx + a[0].x - s0[0].x; ty = start0.ty + a[0].y - s0[0].y; apply();
      }
    });
    function up(e) {
      var p = pts[e.pointerId];
      delete pts[e.pointerId];
      if (!start0 || !p) return;
      var s0 = start0.a;
      if (s0.length === 1 && scale === 1 && Object.keys(pts).length === 0) {
        var dx = p.x - s0[0].x;
        if (Math.abs(dx) > 50) { lastTap = 0; show(i + (dx < 0 ? 1 : -1)); }
      }
      start0 = Object.keys(pts).length ? { a: snap(), scale: scale, tx: tx, ty: ty } : null;
    }
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
  }
  function closeLightbox() {
    if (!lb) return;
    lb.remove(); lb = null;
    document.body.classList.remove("no-scroll");
  }
  // Сравнение номеров: цена, места и спальные места рядом.
  function comparePage() {
    var list = D.rooms.slice().sort(function (a, b) { return a.price - b.price; });
    var best = list.slice().sort(function (a, b) { return a.price / a.capacity - b.price / b.capacity; })[0];
    var beds = function (r) { var x = T.rooms.filter(function (q) { return q.id === T.bySlug[r.slug]; })[0]; return x ? x.beds : ""; };
    return '<div class="page"><a class="back" href="#rooms">← Все номера</a><p class="eyebrow">' + t("Номера") + '</p><h1 class="title">' + t("Сравните <em>номера</em>") + "</h1>" +
      '<div class="cmp">' + list.map(function (r) {
        return '<a class="card cmp-col' + (r === best ? " cmp-best" : "") + '" href="#room/' + r.slug + '"><img src="' + r.photo + '" alt="" loading="lazy">' +
          (r === best ? '<span class="cmp-tag">' + t("выгоднее всего на гостя") + "</span>" : "") +
          '<span class="cmp-body"><b class="cmp-name">' + esc(r.name) + "</b>" +
          '<span class="cmp-row"><span class="muted small">' + t("Цена за ночь") + "</span><b>" + rub(r.price) + "</b></span>" +
          '<span class="cmp-row"><span class="muted small">' + t("Гостей") + "</span><b>" + r.capacity + "</b></span>" +
          '<span class="cmp-row"><span class="muted small">' + t("На гостя") + "</span><b>" + rub(r.price / r.capacity) + "</b></span>" +
          '<span class="cmp-row"><span class="muted small">' + t("Спальные места") + "</span><b>" + esc(beds(r)) + "</b></span>" +
          '<span class="cmp-bar"><i style="width:' + Math.round(r.price / list[list.length - 1].price * 100) + '%"></i></span></span></a>';
      }).join("") + "</div>" +
      '<p class="muted small">' + t("Цены за номер в сутки. Точную цену на ваши даты подтвердит администратор.") + "</p>" +
      '<a class="btn" href="#book">' + t("Забронировать номер") + "</a></div>";
  }
  function roomPage(slug) {
    var r = room(slug);
    if (!r) return rooms();
    return (
      '<div class="page"><a class="back" href="#rooms">← Все номера</a>' +
      gallery(r) +
      '<div class="card pad" style="display:grid;gap:12px"><div class="title-row"><h1 class="title" style="font-size:28px">' + esc(r.name) + "</h1>" + shareBtn("room/" + r.slug) + "</div>" +
      '<p class="price">' + rub(r.price) + " <small>за ночь · " + upTo(r.capacity) + "</small></p>" +
      "<p>" + esc(r.description) + "</p>" +
      '<div class="chips">' + r.amenities.map(function (a) { return '<span class="chip">' + esc(a) + "</span>"; }).join("") + "</div>" +
      '<div class="btn-row"><a class="btn" href="#book/' + r.slug + '">Забронировать</a>' +
      (T.bySlug[r.slug] ? '<a class="btn btn-dark" href="#tour/' + T.bySlug[r.slug] + '">Смотреть в 3D</a>' : "") +
      '<a class="btn btn-outline" href="#compare">' + t("Сравнить номера") + "</a>" +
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
  // Магазин: поиск и разделы. Разделы собраны из категорий data.js.
  var CATS = [
    ["all", "Все", null], ["food", "Еда", ["food", "dessert"]], ["drinks", "Напитки", ["drinks"]],
    ["services", "Услуги", ["spa", "transfer", "other"]], ["gifts", "Подарки", ["gift"]],
  ];
  var shopCat = "all", shopQ = "";
  function shopList() {
    var c = CATS.filter(function (x) { return x[0] === shopCat; })[0];
    var q = shopQ.trim().toLowerCase(), tr = window.SAMVAN_TR || t;
    return D.services.filter(function (x) {
      if (shopCat === "fav") { if (!isFav(x.slug)) return false; }
      else if (c && c[2] && c[2].indexOf(x.category) < 0) return false;
      if (!q) return true;
      var hay = [x.name, x.unit, x.story, x.badge].concat(x.includes || []).filter(Boolean);
      hay = hay.concat(hay.map(tr)).join(" ").toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  function shopGrid() {
    var list = shopList();
    return list.length ? '<div class="items">' + list.map(itemCard).join("") + "</div>"
      : '<div class="card pad empty"><p class="h2" style="margin:0">' + t("Ничего не нашлось") + '</p><p class="muted small">' + t("Попробуйте другое слово или раздел.") + "</p></div>";
  }
  function shopChips() {
    var nf = Object.keys(fav).length;
    return CATS.map(function (c) { return '<button class="chip' + (shopCat === c[0] ? " chip-on" : "") + '" data-cat="' + c[0] + '">' + t(c[1]) + "</button>"; }).join("") +
      (nf ? '<button class="chip' + (shopCat === "fav" ? " chip-on" : "") + '" data-cat="fav">♥ ' + t("Избранное") + " · " + nf + "</button>" : "");
  }
  function shop() {
    return (
      '<div class="page"><p class="eyebrow">Магазин в номер</p><h1 class="title">Закажите <em>в номер</em></h1>' +
      '<label class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>' +
      '<input id="shopQ" type="search" placeholder="' + t("Поиск: завтрак, массаж, сок…") + '" value="' + esc(shopQ) + '" autocomplete="off"></label>' +
      '<div class="chips chips-scroll" id="shopChips">' + shopChips() + "</div>" +
      '<div id="shopGrid">' + shopGrid() + "</div></div>"
    );
  }
  function refreshShop() {
    var g = document.getElementById("shopGrid"), c = document.getElementById("shopChips");
    if (g) g.innerHTML = shopGrid();
    if (c) c.innerHTML = shopChips();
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
      '<div class="field">' + t("Когда привезти") + '<div class="seg" id="whenSeg"><button data-when="now"' + (deliver.mode === "now" ? ' class="on"' : "") + ">" + t("Как можно скорее") + "</button>" +
      '<button data-when="time"' + (deliver.mode === "time" ? ' class="on"' : "") + ">" + t("Ко времени") + "</button></div>" +
      '<input type="time" id="whenTime" step="900" value="' + deliver.time + '"' + (deliver.mode === "time" ? "" : " hidden") + "></div>" +
      '<label class="field">Комментарий<textarea id="note"></textarea></label></div>' +
      '<div id="send">' + sendBlock(orderText(lines)) + "</div>" +
      suggestBlock(lines.map(function (l) { return l.s.slug; })) + "</div>"
    );
  }
  // Время доставки: «как можно скорее» или к выбранному часу (по умолчанию — через час, ровно).
  function nowHM() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return p(d.getHours()) + ":" + p(d.getMinutes()); }
  var deliver = { mode: "now", time: (function () { var h = (new Date().getHours() + 1) % 24; return (h < 10 ? "0" : "") + h + ":00"; })() };
  function orderText(lines) {
    var v = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; };
    var t = "Заказ в номер (приложение SAMVAN)\n";
    lines.forEach(function (l) { t += "• " + l.s.name + " × " + l.q + " = " + rub(l.s.price * l.q) + "\n"; });
    t += "Итого: " + rub(total(lines));
    if (v("who")) t += "\nНомер / гость: " + v("who");
    t += "\nКогда: " + (deliver.mode === "time" && deliver.time ? "к " + deliver.time + (deliver.time < nowHM() ? " (завтра)" : "") : "как можно скорее");
    if (v("note")) t += "\nКомментарий: " + v("note");
    return t + guestLines();
  }
  function isoDate(d) {
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  // Календарь брони: первое касание — заезд, второе — выезд (или провести пальцем по дням).
  var calMonth = null, calPick = "in";
  function locale() { return { en: "en-GB", hy: "hy-AM" }[window.SAMVAN_LANG] || "ru-RU"; }
  function day(iso) { return new Date(iso + "T00:00:00"); }
  function drawCal() {
    var box = document.getElementById("cal");
    if (!box) return;
    var a = document.getElementById("in").value, b = document.getElementById("out").value;
    var today = isoDate(new Date());
    if (!calMonth) calMonth = new Date(day(a).getFullYear(), day(a).getMonth(), 1);
    var m = calMonth, first = (m.getDay() + 6) % 7, dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    var title = m.toLocaleDateString(locale(), { month: "long", year: "numeric" }).replace(/\s*г\.$/, "");
    var canPrev = new Date(m.getFullYear(), m.getMonth(), 0) >= day(today).setDate(1) && isoDate(new Date(m.getFullYear(), m.getMonth(), 0)) >= today;
    var wd = "";
    for (var i = 0; i < 7; i++) wd += "<span>" + new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: "short" }).replace(".", "") + "</span>";
    var cells = "";
    for (i = 0; i < first; i++) cells += "<span></span>";
    for (var d = 1; d <= dim; d++) {
      var iso = isoDate(new Date(m.getFullYear(), m.getMonth(), d));
      var cls = iso < today ? "off" : iso === a ? "sel s" : iso === b ? "sel e" : iso > a && iso < b ? "mid" : "";
      if (iso === today) cls += " today";
      cells += '<button type="button" class="' + cls + '" data-d="' + iso + '"' + (iso < today ? " disabled" : "") + ">" + d + "</button>";
    }
    box.innerHTML = '<div class="cal-head"><button type="button" data-cal="-1"' + (canPrev ? "" : " disabled") + ' aria-label="‹">‹</button><b>' + esc(title) + '</b><button type="button" data-cal="1" aria-label="›">›</button></div>' +
      '<div class="cal-wd">' + wd + '</div><div class="cal-grid">' + cells + "</div>";
    var n = Math.round((day(b) - day(a)) / 864e5), r = room(document.getElementById("room").value);
    var f = function (x) { return day(x).toLocaleDateString(locale(), { day: "numeric", month: "short" }).replace(".", ""); };
    var nn = window.SAMVAN_LANG === "en" ? (n === 1 ? " night" : " nights") : window.SAMVAN_LANG === "hy" ? " գիշեր" : " " + nightsWord(n);
    document.getElementById("range").innerHTML = '<span class="range-d"><small>' + t("Заезд") + "</small><b>" + f(a) + '</b></span><span class="range-arrow">→</span>' +
      '<span class="range-d"><small>' + t("Выезд") + "</small><b>" + f(b) + '</b></span><span class="range-sum" translate="no"><small>' + n + nn + "</small><b>" + (r ? rub(n * r.price) : "") + "</b></span>" +
      '<p class="muted small range-hint">' + (calPick === "out" ? t("Теперь выберите день выезда") : t("Нажмите на день заезда, затем на день выезда")) + "</p>";
  }
  function nightsWord(n) {
    var m10 = n % 10, m100 = n % 100;
    return m10 === 1 && m100 !== 11 ? "ночь" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "ночи" : "ночей";
  }
  function pickDay(iso, phase) {
    var a = document.getElementById("in"), b = document.getElementById("out");
    if (phase === "drag") { if (iso > a.value) b.value = iso; }
    else if (calPick === "out" && iso > a.value) { b.value = iso; calPick = "in"; }
    else { a.value = iso; b.value = isoDate(new Date(day(iso).getTime() + 864e5)); calPick = "out"; }
    fixBook(null); drawCal(); refreshBook();
  }
  var calDrag = null;
  document.addEventListener("pointerdown", function (e) {
    var c = e.target.closest && e.target.closest("#cal [data-d]");
    if (!c || c.disabled) return;
    calDrag = { from: c.getAttribute("data-d"), moved: false };
  });
  document.addEventListener("pointermove", function (e) {
    if (!calDrag) return;
    var el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest && el.closest("#cal [data-d]");
    if (!c || c.disabled) return;
    var iso = c.getAttribute("data-d");
    if (iso === calDrag.from && !calDrag.moved) return;
    if (!calDrag.moved) { calDrag.moved = true; calPick = "in"; pickDay(calDrag.from); }
    if (iso > calDrag.from) pickDay(iso, "drag");
  });
  document.addEventListener("pointerup", function () {
    if (calDrag && calDrag.moved) { calPick = "in"; drawCal(); calDrag.done = Date.now(); }
    setTimeout(function () { calDrag = null; }, 0);
  });
  function remindCheckIn() {
    var a = (document.getElementById("in") || {}).value;
    if (!a) return;
    var at = day(a); at.setHours(10, 0, 0, 0);
    var tr = window.SAMVAN_TR || t;
    if (at.getTime() <= Date.now()) { toast(tr("Заезд уже сегодня: ждём вас с") + " " + HOTEL.checkIn); return; }
    var title = tr("Сегодня заезд в SAMVAN"), text = tr("Ждём вас с") + " " + HOTEL.checkIn + ". " + tr("Адрес: ул. Тихонравова, 45") + ". " + tr("Ресепшен") + ": " + HOTEL.phone;
    var ok = false;
    try { ok = !!(window.SamvanApp && window.SamvanApp.remind && window.SamvanApp.remind(String(at.getTime()), title, text)); } catch (e) {}
    if (ok) { profile.remind = at.getTime(); store("samvan-profile", profile); toast(tr("Напомним") + " " + when(at.getTime())); }
    else toast(tr("Напоминание работает в приложении SAMVAN для Android"));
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
      '<input type="hidden" id="in" value="' + isoDate(today) + '"><input type="hidden" id="out" value="' + isoDate(tomorrow) + '">' +
      '<div class="field">' + t("Даты") + '<div class="cal" id="cal" translate="no"></div></div>' +
      '<div class="range" id="range"></div>' +
      '<label class="field">Гостей<input type="number" id="guests" min="1" max="6" value="2"></label>' +
      '<label class="field">Имя<input id="name" autocomplete="name" value="' + esc(profile.name || "") + '"></label>' +
      '<p class="muted small" id="calc"></p>' +
      '<button class="btn btn-outline" data-remind><span aria-hidden="true">🔔</span>' + t("Напомнить в день заезда") + "</button></div>" +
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
      '<a class="card pad info-tile" href="#nearby"><span class="info-ico">' + ic("@nearby") + '</span><span><b>' + t("Что рядом") + '</b><span class="muted small">' + t("Озеро, музеи, кафе, такси — с маршрутом") + "</span></span></a>" +
      '<a class="card pad info-tile" href="#faq"><span class="info-ico">' + ic("@faq") + '</span><span><b>' + t("Частые вопросы") + '</b><span class="muted small">' + t("Заезд, оплата, питомцы, завтрак") + "</span></span></a>" +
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

  // Что рядом: только настоящие места Переславля-Залесского. Маршрут строят Яндекс Карты от гостиницы.
  var FROM = "Переславль-Залесский, улица Тихонравова, 45";
  var NEARBY = [
    ["Плещеево озеро", "Национальный парк: большое озеро рядом с центром города", "🌊", "национальный парк Плещеево озеро", "photos/lake.jpg"],
    ["Музей-усадьба «Ботик Петра I»", "Здесь Пётр I строил свою первую «потешную флотилию»", "⛵", "музей-усадьба Ботик Петра I"],
    ["Синий камень", "Древний валун-святыня на берегу Плещеева озера", "🪨", "Синий камень, Переславский район"],
    ["Горицкий монастырь", "Музей-заповедник на холме с видом на город и озеро", "⛪", "Горицкий Успенский монастырь, Переславль-Залесский", null, "audio/goritsky-ru-demo.mp3"],
    ["Спасо-Преображенский собор", "Белокаменный собор XII века на Красной площади", "🏛", "Спасо-Преображенский собор, Переславль-Залесский"],
    ["Никитский монастырь", "Один из старейших монастырей России", "⛪", "Никитский монастырь, Переславль-Залесский"],
    ["Троицкий Данилов монастырь", "Монастырь XVI века в центре города", "⛪", "Троицкий Данилов монастырь, Переславль-Залесский"],
    ["Феодоровский монастырь", "Женский монастырь XVI века", "⛪", "Феодоровский монастырь, Переславль-Залесский"],
    ["Музей утюга", "Частный музей: сотни старинных утюгов", "🧺", "Музей утюга, Переславль-Залесский"],
    ["Музей чайника", "Самовары и чайники разных эпох", "🫖", "Музей чайника, Переславль-Залесский"],
  ];
  var DAILY = [
    ["Кафе и рестораны", "🍽", "кафе"], ["Аптеки", "💊", "аптека"], ["Продукты", "🛒", "продукты"], ["Банкоматы", "🏧", "банкомат"],
  ];
  function mapsRoute(to) { return "https://yandex.ru/maps/?rtext=" + encodeURIComponent(FROM) + "~" + encodeURIComponent(to) + "&rtt=auto"; }
  function mapsNear(q) { return "https://yandex.ru/maps/?text=" + encodeURIComponent(q + ", Переславль-Залесский"); }
  function nearbyPage() {
    return '<div class="page"><a class="back" href="#contacts">← Контакты</a><p class="eyebrow">' + t("Переславль-Залесский") + '</p><h1 class="title">' + t("Что <em>рядом</em>") + "</h1>" +
      '<p class="muted small">' + t("Нажмите «Маршрут» — Яндекс Карты построят путь от гостиницы. Часы работы уточняйте на карте.") + "</p>" +
      NEARBY.map(function (p, i) {
        return '<div class="card near' + (p[4] ? " near-ph" : "") + '">' + (p[4] ? '<img src="' + p[4] + '" alt="" loading="lazy">' : "") +
          '<div class="near-body"><span class="near-ico">' + p[2] + '</span><span class="near-txt"><b>' + esc(p[0]) + '</b><span class="muted small">' + esc(p[1]) + "</span></span>" +
          '<a class="btn btn-sm" href="' + mapsRoute(p[3]) + '">' + t("Маршрут") + "</a></div>" +
          (p[5] ? '<div class="near-audio"><button class="btn btn-sm btn-outline" data-audio="' + p[5] + '">▶ ' + t("Слушать") + '</button>' +
            '<span class="muted small">' + t("Аудиогид, демо: начало рассказа, 12 секунд, по-русски. Полная версия скоро.") + "</span></div>" : "") +
          "</div>";
      }).join("") +
      '<p class="h2">' + t("На каждый день") + '</p><div class="grid2">' +
      DAILY.map(function (d) { return '<a class="card pad daily" href="' + mapsNear(d[2]) + '"><span class="near-ico">' + d[1] + "</span><b>" + t(d[0]) + "</b></a>"; }).join("") +
      '<a class="card pad daily" href="https://go.yandex/"><span class="near-ico">🚕</span><b>' + t("Такси") + "</b></a>" +
      '<a class="card pad daily" href="' + HOTEL.route + '"><span class="near-ico">📍</span><b>' + t("Как добраться к нам") + "</b></a></div></div>";
  }

  // «Поделиться»: в приложении — системное меню Android, в браузере — navigator.share или копия текста.
  var APP_LINK = "https://github.com/antennashopru-web/samvan-android/releases";
  function shareBtn(what) {
    return '<button class="share" data-share="' + what + '" aria-label="' + t("Поделиться") + '"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg></button>';
  }
  function shareText(what) {
    var tr = window.SAMVAN_TR || t, p = what.split("/");
    var r = p[0] === "room" && room(p[1]);
    var head = r ? tr("Номер") + " «" + tr(r.name) + "» " + tr("в гостинице SAMVAN, Переславль-Залесский") + ": " + rub(r.price) + " " + tr("за ночь") + ", " + tr(upTo(r.capacity)) + "."
      : tr("Гостиница SAMVAN в Переславле-Залесском: номера, 3D-тур и заказ в номер в одном приложении.");
    return head + "\n" + tr("Приложение для Android") + ": " + APP_LINK + "\n" + tr("Ресепшен") + ": " + HOTEL.phone;
  }
  function doShare(what) {
    var text = shareText(what);
    try { if (window.SamvanApp && window.SamvanApp.share) { window.SamvanApp.share(text); return; } } catch (e) {}
    if (navigator.share) { navigator.share({ text: text }).catch(function () {}); return; }
    var ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("Текст скопирован"); } catch (e) {}
    ta.remove();
  }

  // Приветствие при первом запуске: три коротких экрана и выбор языка.
  function welcome(force) {
    if (!force && load("samvan-welcome", 0)) return;
    var slides = [
      ["photos/welcome.jpg", "Добро пожаловать в SAMVAN", "Гостиница у Плещеева озера в Переславле-Залесском. Приложение работает даже без интернета.", "photos/welcome.mp4"],
      ["photos/standard.jpg", "Бронь в пару касаний", "Выберите номер, отметьте даты в календаре и отправьте заявку на ресепшен."],
      ["photos/breakfast.jpg", "Заказ в номер", "Завтрак, напитки, массаж и подарки — добавьте в корзину, и мы привезём."],
    ];
    var w = document.createElement("div"), i = 0;
    w.className = "welcome";
    w.innerHTML = '<div class="w-track">' + slides.map(function (sl, n) {
      return '<section class="w-slide"><div class="w-ph">' + (sl[3] && !matchMedia("(prefers-reduced-motion: reduce)").matches ? '<video src="' + sl[3] + '" poster="' + sl[0] + '" autoplay muted loop playsinline preload="auto"></video>' : '<img src="' + sl[0] + '" alt="">') + '</div><div class="w-txt">' + (n === 0 ? '<div class="logo">' + LOGO + "SAMVAN</div>" : "") +
        '<h2 class="title">' + t(sl[1]) + '</h2><p class="muted">' + t(sl[2]) + "</p>" + (n === 0 ? langSwitch() : "") + "</div></section>";
    }).join("") + '</div><div class="w-foot"><div class="gal-dots">' + slides.map(function (x, n) { return "<i" + (n ? "" : ' class="on"') + "></i>"; }).join("") + "</div>" +
      '<button class="btn btn-outline" data-w="skip">' + t("Пропустить") + '</button><button class="btn" data-w="next">' + t("Дальше") + "</button></div>";
    document.body.appendChild(w);
    document.body.classList.add("no-scroll");
    var track = w.querySelector(".w-track");
    function go(n) {
      if (n >= slides.length) return done();
      i = n;
      track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
    }
    function sync() {
      i = Math.round(track.scrollLeft / track.clientWidth);
      [].forEach.call(w.querySelectorAll(".gal-dots i"), function (d, n) { d.classList.toggle("on", n === i); });
      w.querySelector('[data-w="next"]').textContent = (window.SAMVAN_TR || t)(i === slides.length - 1 ? "Начать" : "Дальше");
    }
    function done() { store("samvan-welcome", 1); w.classList.add("bye"); document.body.classList.remove("no-scroll"); setTimeout(function () { w.remove(); }, 300); }
    track.addEventListener("scroll", function () { clearTimeout(sync.t); sync.t = setTimeout(sync, 60); });
    w.addEventListener("click", function (e) {
      var b = e.target.closest("[data-w]");
      if (!b) return;
      if (b.getAttribute("data-w") === "skip") done(); else go(i + 1);
    });
  }

  // ================= Третий круг: сервисы без сервера =================
  var TR = function (s) { return (window.SAMVAN_TR || t)(s); };
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; }
  function roomField() {
    return '<label class="field">' + t("Номер комнаты") + '<input data-p="room" id="roomNo" inputmode="numeric" placeholder="' + t("например, 12") + '" value="' + esc(profile.room || "") + '"></label>';
  }
  function roomLine() { return profile.room ? "\nНомер: " + profile.room : ""; }
  function setRoom(no) {
    profile.room = String(no).slice(0, 8);
    store("samvan-profile", profile);
    toast(TR("Номер комнаты сохранён:") + " " + profile.room);
  }
  // QR-код с таблички: https://samvan.online/r/12 (приложение сканирует камерой).
  window.SAMVAN_QR = function (text) {
    var m = String(text || "").match(/samvan\.online\/r\/([0-9A-Za-zА-Яа-я-]{1,8})/i);
    if (!m) { toast(TR("Это не QR-код SAMVAN")); return; }
    setRoom(m[1]);
    if (location.hash === "#service") render(); else location.hash = "#service";
  };
  function canUpdate() { return !!(window.SamvanApp && window.SamvanApp.checkUpdate); }
  function appVersion() { try { return window.SamvanApp.version() || ""; } catch (e) { return ""; } }
  function canScan() { return !!(window.SamvanApp && window.SamvanApp.scan); }
  function qrBanner() {
    return '<div class="card pad qr-card"><span class="qr-ico"><svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/></svg></span>' +
      '<span class="qr-txt"><b>' + (profile.room ? t("Вы в номере") + ' <span translate="no">' + esc(profile.room) + "</span>" : t("Вы уже в номере?")) + '</b><span class="muted small">' +
      t("Отсканируйте QR-код на табличке, и номер комнаты сам подставится в заказы и заявки.") + "</span></span>" +
      (canScan() ? '<button class="btn btn-sm" data-scan>' + t("Сканировать") + "</button>" : "") + "</div>";
  }
  function servicesGrid() {
    var tiles = [
      ["#service", "@service", "Сервис в номер", "Уборка, полотенца, будильник"],
      ["#party", "@party", "Праздник", "День рождения, годовщина, предложение"],
      ["#gift", "@gift", "Сертификат", "Подарок с картинкой"],
      ["#extras", "@leisure", "Досуг", "Баня, мангал, прокат, экскурсии"],
      ["#weather", "@weather", "Погода и афиша", "На дни вашего отдыха"],
      ["#faq", "@faq", "Вопросы", "Короткие ответы"],
    ];
    return '<p class="h2">' + t("Сервисы") + '</p><div class="grid2">' + tiles.map(function (x) {
      return '<a class="card pad tile" href="' + x[0] + '"><span class="info-ico">' + ic(x[1]) + "</span><b>" + t(x[2]) + '</b><span class="muted small">' + t(x[3]) + "</span></a>";
    }).join("") + "</div>";
  }

  // ---------- заявки на сервис ----------
  var SVC = [
    ["clean", "@cleaning", "Уборка номера"], ["towels", "@towels", "Свежие полотенца"], ["dnd", "@dnd", "Не беспокоить"],
    ["repair", "@repair", "Сообщить о поломке"], ["alarm", "@alarm", "Звонок-будильник"],
  ];
  var svc = { sel: {}, alarm: "07:00" };
  function servicePage() {
    return '<div class="page"><a class="back" href="#home">← Главная</a><p class="eyebrow">' + t("Сервис") + '</p><h1 class="title">' + t("Что <em>сделать</em>?") + "</h1>" +
      qrBanner() +
      '<div class="svc">' + SVC.map(function (x) {
        return '<button class="card svc-tile' + (svc.sel[x[0]] ? " on" : "") + '" data-svc="' + x[0] + '"><span class="svc-ico">' + ic(x[1]) + "</span><b>" + t(x[2]) + '</b><span class="svc-check">✓</span></button>';
      }).join("") + "</div>" +
      '<div class="card pad" style="display:grid;gap:12px">' + roomField() +
      '<label class="field" id="alarmBox"' + (svc.sel.alarm ? "" : " hidden") + ">" + t("Разбудить в") + '<input type="time" id="alarmAt" value="' + svc.alarm + '"></label>' +
      '<label class="field" id="repairBox"' + (svc.sel.repair ? "" : " hidden") + ">" + t("Что сломалось") + '<input id="repairWhat" placeholder="' + t("например, не работает кондиционер") + '"></label>' +
      '<label class="field">' + t("Комментарий") + '<textarea id="svcNote"></textarea></label>' +
      '<p class="muted small">' + t("Ресепшен подтвердит заявку. Срочно — звоните:") + ' <a href="tel:' + HOTEL.tel + '" style="color:var(--accent);font-weight:600">' + esc(HOTEL.phone) + "</a></p></div>" +
      '<div id="send">' + reqSend() + "</div></div>";
  }
  function serviceText() {
    var keys = SVC.filter(function (x) { return svc.sel[x[0]]; });
    if (!keys.length) return "";
    var s = "Заявка на сервис (приложение SAMVAN)" + roomLine();
    keys.forEach(function (x) {
      s += "\n• " + x[2];
      if (x[0] === "alarm") s += ": " + (val("alarmAt") || svc.alarm);
      if (x[0] === "repair" && val("repairWhat")) s += ": " + val("repairWhat");
    });
    if (val("svcNote")) s += "\nКомментарий: " + val("svcNote");
    return s + guestLines();
  }

  // ---------- конструктор праздника ----------
  var OCC = ["День рождения", "Годовщина", "Предложение руки и сердца", "Другой повод"];
  var PARTY_SHOP = ["room-decor", "cheese-champagne", "fondant"];
  var PARTY_ASK = [["cake", "🎂", "Торт"], ["flowers", "💐", "Цветы"]];
  var party = { occ: 0, sel: {} };
  function partyPage() {
    var today = isoDate(new Date());
    return '<div class="page"><a class="back" href="#home">← Главная</a><p class="eyebrow">' + t("Праздник") + '</p><h1 class="title">' + t("Устроим <em>сюрприз</em>") + "</h1>" +
      '<div class="chips chips-scroll">' + OCC.map(function (o, i) { return '<button class="chip' + (party.occ === i ? " chip-on" : "") + '" data-occ="' + i + '">' + t(o) + "</button>"; }).join("") + "</div>" +
      '<p class="h2">' + t("Что подготовить") + '</p><div class="party">' +
      PARTY_SHOP.map(item).filter(Boolean).map(function (s) {
        return '<button class="card party-opt' + (party.sel[s.slug] ? " on" : "") + '" data-party="' + s.slug + '"><img src="' + s.photo + '" alt="" loading="lazy"><span class="party-body"><b>' + esc(s.name) + "</b><span>" + rub(s.price) + '</span></span><span class="svc-check">✓</span></button>';
      }).join("") +
      PARTY_ASK.map(function (x) {
        return '<button class="card party-opt party-ask' + (party.sel[x[0]] ? " on" : "") + '" data-party="' + x[0] + '"><span class="party-emo">' + x[1] + '</span><span class="party-body"><b>' + t(x[2]) + '</b><span class="muted small">' + t("цену уточнит ресепшен") + '</span></span><span class="svc-check">✓</span></button>';
      }).join("") + "</div>" +
      '<div class="card pad" style="display:grid;gap:12px">' +
      '<div class="grid2"><label class="field">' + t("Дата") + '<input type="date" id="partyDate" min="' + today + '" value="' + today + '"></label>' +
      '<label class="field">' + t("К какому времени") + '<input type="time" id="partyTime" value="19:00"></label></div>' +
      roomField() +
      '<label class="field">' + t("Пожелания") + '<textarea id="partyNote" placeholder="' + t("цвет шаров, надпись на торте, любимые цветы…") + '"></textarea></label>' +
      '<p class="muted small" id="partySum"></p></div>' +
      '<div id="send">' + reqSend() + "</div></div>";
  }
  function partyText() {
    var chosen = PARTY_SHOP.filter(function (s) { return party.sel[s] && item(s); }).map(item);
    var ask = PARTY_ASK.filter(function (x) { return party.sel[x[0]]; });
    var sum = chosen.reduce(function (a, s) { return a + s.price; }, 0);
    var ps = document.getElementById("partySum");
    if (ps) ps.textContent = (chosen.length ? TR("По ценам магазина:") + " " + rub(sum) + ". " : "") + (ask.length ? TR("Торт и цветы: цену уточнит ресепшен.") : "");
    if (!chosen.length && !ask.length) return "";
    var d = val("partyDate"), dd = d ? new Date(d + "T00:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
    var s = "Праздник в номере (приложение SAMVAN)\nПовод: " + OCC[party.occ] + (dd ? "\nДата: " + dd + (val("partyTime") ? ", к " + val("partyTime") : "") : "") + roomLine();
    chosen.forEach(function (x) { s += "\n• " + x.name + " — " + rub(x.price); });
    ask.forEach(function (x) { s += "\n• " + x[2] + " (цену уточнить)"; });
    if (chosen.length) s += "\nПо ценам магазина: " + rub(sum);
    if (val("partyNote")) s += "\nПожелания: " + val("partyNote");
    return s + guestLines();
  }

  // ---------- подарочный сертификат ----------
  var gift = { amount: 5000 };
  function giftPage() {
    return '<div class="page"><a class="back" href="#home">← Главная</a><p class="eyebrow">' + t("Подарок") + '</p><h1 class="title">' + t("Подарочный <em>сертификат</em>") + "</h1>" +
      '<div class="gift-prev"><img id="giftImg" alt=""></div>' +
      '<div class="card pad" style="display:grid;gap:12px">' +
      '<div class="field">' + t("Сумма") + '<div class="seg" id="giftSeg">' + [3000, 5000, 10000].map(function (a) {
        return '<button data-amount="' + a + '"' + (gift.amount === a ? ' class="on"' : "") + ">" + rub(a) + "</button>"; }).join("") + "</div>" +
      '<input id="giftOther" type="number" min="500" step="500" inputmode="numeric" placeholder="' + t("или своя сумма, ₽") + '"><p class="muted small" id="giftHint" style="color:var(--accent)" hidden>' + t("Минимальная сумма сертификата — 500 ₽") + "</p></div>" +
      '<div class="grid2"><label class="field">' + t("Кому") + '<input id="giftTo" maxlength="28"></label>' +
      '<label class="field">' + t("От кого") + '<input id="giftFrom" maxlength="28" value="' + esc(profile.name || "") + '"></label></div>' +
      '<label class="field">' + t("Пожелание") + '<input id="giftMsg" maxlength="60" placeholder="' + t("С днём рождения!") + '"></label>' +
      '<button class="btn btn-dark" data-gift-share><span aria-hidden="true">↗</span>' + t("Поделиться картинкой") + "</button>" +
      '<p class="muted small">' + t("Сертификат начинает действовать после оплаты на ресепшене. Отправьте заявку: администратор подтвердит и расскажет, как оплатить.") + "</p></div>" +
      '<div id="send">' + reqSend() + "</div></div>";
  }
  function giftAmount() { var o = Math.round(+val("giftOther")); return o >= 500 ? o : gift.amount; }
  // Своя сумма меньше 500 ₽: не подменяем её молча, а просим исправить.
  function giftTooSmall() { var v = val("giftOther"); return v !== "" && Math.round(+v) < 500; }
  function drawGift() {
    var img = document.getElementById("giftImg");
    if (!img) return;
    var c = document.createElement("canvas"), W = 1200, H = 750;
    c.width = W; c.height = H;
    var g = c.getContext("2d"), F = '"Golos Text", Roboto, "Noto Sans Armenian", system-ui, sans-serif';
    function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    g.fillStyle = "#111111"; rr(0, 0, W, H, 56); g.fill();
    var gr = g.createRadialGradient(W - 120, 80, 20, W - 120, 80, 620);
    gr.addColorStop(0, "rgba(255,90,31,.55)"); gr.addColorStop(1, "rgba(255,90,31,0)");
    g.fillStyle = gr; rr(0, 0, W, H, 56); g.fill();
    // логотип: солнце над озером
    g.fillStyle = "#FF5A1F"; rr(70, 64, 84, 84, 22); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(112, 110, 18, Math.PI, 0); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineCap = "round";
    [[118, 0], [131, 6]].forEach(function (w) { g.beginPath(); for (var x = 0; x <= 52; x += 2) { var px = 86 + x + w[1], py = w[0] + Math.sin(x / 6.5) * 3; if (x) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); });
    g.fillStyle = "#f6f6f3"; g.font = "700 40px " + F; g.fillText("SAMVAN", 176, 122);
    g.fillStyle = "#FF8A5B"; g.font = "600 32px " + F; g.fillText(TR("ПОДАРОЧНЫЙ СЕРТИФИКАТ"), 70, 250);
    g.fillStyle = "#ffffff"; g.font = "700 140px " + F; g.fillText(giftTooSmall() ? "— ₽" : rub(giftAmount()), 64, 400);
    g.font = "500 46px " + F; g.fillStyle = "rgba(255,255,255,.88)";
    var y = 490;
    if (val("giftTo")) { g.fillText(TR("Для") + ": " + val("giftTo"), 70, y); y += 62; }
    if (val("giftFrom")) { g.fillText(TR("От") + ": " + val("giftFrom"), 70, y); y += 62; }
    if (val("giftMsg")) { g.font = "italic 500 42px " + F; g.fillStyle = "#FF8A5B"; g.fillText("«" + val("giftMsg") + "»", 70, y); }
    g.fillStyle = "rgba(255,255,255,.62)"; g.font = "400 28px " + F;
    g.fillText(TR("Гостиница SAMVAN · Переславль-Залесский") + " · " + HOTEL.phone, 70, H - 78);
    g.font = "400 24px " + F; g.fillStyle = "rgba(255,255,255,.45)";
    g.fillText(TR("Действует после оплаты на ресепшене"), 70, H - 38);
    img.src = c.toDataURL("image/png");
  }
  function giftText() {
    var hint = document.getElementById("giftHint");
    if (hint) hint.hidden = !giftTooSmall();
    if (giftTooSmall()) return "";
    var s = "Заявка на подарочный сертификат (приложение SAMVAN)\nСумма: " + rub(giftAmount());
    if (val("giftTo")) s += "\nКому: " + val("giftTo");
    if (val("giftFrom")) s += "\nОт кого: " + val("giftFrom");
    if (val("giftMsg")) s += "\nПожелание: " + val("giftMsg");
    return s + guestLines();
  }
  function shareGift() {
    var img = document.getElementById("giftImg");
    if (!img || !img.src) return;
    var text = TR("Подарочный сертификат гостиницы SAMVAN") + " — " + rub(giftAmount());
    try { if (window.SamvanApp && window.SamvanApp.shareImage) { window.SamvanApp.shareImage(img.src, text); return; } } catch (e) {}
    fetch(img.src).then(function (r) { return r.blob(); }).then(function (b) {
      var f = new File([b], "samvan-certificate.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], text: text });
      var a = document.createElement("a"); a.href = img.src; a.download = "samvan-certificate.png"; document.body.appendChild(a); a.click(); a.remove();
    }).catch(function () {});
  }

  // ---------- досуг: баня, мангал, прокат, экскурсии ----------
  // Есть ли это в гостинице, пока не известно: всё — заявка «уточнить на ресепшене», без цен.
  // Чтобы убрать раздел, поставьте on: false.
  var EXTRAS = [
    { id: "banya", on: true, group: 0, ico: "@banya", name: "Баня" },
    { id: "grill", on: true, group: 0, ico: "@grill", name: "Мангал" },
    { id: "gazebo", on: true, group: 0, ico: "@gazebo", name: "Беседка" },
    { id: "boat", on: true, group: 1, ico: "@leisure", name: "Прокат лодки" },
    { id: "bike", on: true, group: 1, ico: "@bike", name: "Прокат велосипеда" },
    { id: "guide", on: true, group: 1, ico: "@guide", name: "Экскурсия с гидом по Переславлю-Залесскому" },
  ];
  var extra = { id: "" };
  function extrasPage() {
    var list = EXTRAS.filter(function (x) { return x.on; });
    if (!extra.id && list.length) extra.id = list[0].id;
    var today = isoDate(new Date());
    var group = function (g, title) {
      var xs = list.filter(function (x) { return x.group === g; });
      return xs.length ? '<p class="h2">' + t(title) + '</p><div class="svc">' + xs.map(function (x) {
        return '<button class="card svc-tile' + (extra.id === x.id ? " on" : "") + '" data-extra="' + x.id + '"><span class="svc-ico">' + ic(x.ico) + "</span><b>" + t(x.name) + '</b><span class="svc-check">✓</span></button>';
      }).join("") + "</div>" : "";
    };
    return '<div class="page"><a class="back" href="#home">← Главная</a><p class="eyebrow">' + t("Досуг") + '</p><h1 class="title">' + t("Отдых <em>по-своему</em>") + "</h1>" +
      '<div class="banner" style="min-height:160px"><img src="photos/banner-banya.jpg" alt=""><p class="h2" style="color:#fff">' + t("Баня, мангал и озеро рядом") + "</p></div>" +
      '<div class="card pad ask-note"><span class="info-ico">i</span><span class="muted small">' + t("Наличие, время и цену уточнит ресепшен. Отправьте заявку — администратор перезвонит или напишет.") + "</span></div>" +
      group(0, "У гостиницы") + group(1, "Прогулки и экскурсии") +
      '<div class="card pad" style="display:grid;gap:12px">' +
      '<div class="grid2"><label class="field">' + t("Дата") + '<input type="date" id="exDate" min="' + today + '" value="' + today + '"></label>' +
      '<label class="field">' + t("Время") + '<input type="time" id="exTime" value="12:00"></label></div>' +
      '<label class="field">' + t("Сколько человек") + '<input type="number" id="exPeople" min="1" max="30" value="2"></label>' +
      '<label class="field">' + t("Комментарий") + '<textarea id="exNote"></textarea></label></div>' +
      '<div id="send">' + reqSend() + "</div>" +
      '<a class="card pad info-tile" href="#nearby"><span class="info-ico">' + ic("@nearby") + '</span><span><b>' + t("Что рядом") + '</b><span class="muted small">' + t("Озеро, музеи, кафе, такси — с маршрутом") + "</span></span></a></div>";
  }
  function extrasText() {
    var x = EXTRAS.filter(function (e) { return e.id === extra.id && e.on; })[0];
    if (!x) return "";
    var d = val("exDate"), dd = d ? new Date(d + "T00:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
    var s = "Заявка: " + x.name + " (приложение SAMVAN)\nПрошу уточнить наличие и цену.";
    if (dd) s += "\nКогда: " + dd + (val("exTime") ? ", " + val("exTime") : "");
    if (val("exPeople")) s += "\nЧеловек: " + val("exPeople");
    s += roomLine();
    if (val("exNote")) s += "\nКомментарий: " + val("exNote");
    return s + guestLines();
  }

  // ---------- погода (Open-Meteo, нужен интернет) и афиша ----------
  var GEO = { lat: 56.7366, lon: 38.8543 }; // Переславль-Залесский
  var WMO = [[0, "☀️", "Ясно"], [2, "🌤", "Переменная облачность"], [3, "☁️", "Пасмурно"], [48, "🌫", "Туман"], [57, "🌦", "Морось"], [67, "🌧", "Дождь"], [77, "🌨", "Снег"], [82, "🌧", "Ливень"], [86, "🌨", "Снегопад"], [99, "⛈", "Гроза"]];
  function wmo(code) { for (var i = 0; i < WMO.length; i++) if (code <= WMO[i][0]) return WMO[i]; return WMO[WMO.length - 1]; }
  function weatherPage() {
    var st = profile.stay;
    var q = encodeURIComponent("афиша Переславль-Залесский" + (st ? " " + day(st.in).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : ""));
    return '<div class="page"><a class="back" href="#home">← Главная</a><p class="eyebrow">' + t("Переславль-Залесский") + '</p><h1 class="title">' + t("Погода и <em>афиша</em>") + "</h1>" +
      '<p class="muted small">' + (st ? t("На даты вашей брони:") + " " + when2(st.in) + " — " + when2(st.out) : t("Прогноз на ближайшие дни. Отправьте заявку на бронь — и здесь будут ваши даты.")) + "</p>" +
      '<div id="wx" class="wx"><div class="card pad muted">' + t("Загружаю прогноз…") + "</div></div>" +
      '<p class="h2">' + t("Афиша") + "</p>" +
      '<a class="card pad info-tile" href="https://yandex.ru/search/?text=' + q + '"><span class="info-ico">🎭</span><span><b>' + t("События в Переславле") + '</b><span class="muted small">' + t("Концерты, выставки и праздники — поиск в Яндексе") + "</span></span></a>" +
      '<a class="card pad info-tile" href="#nearby"><span class="info-ico">' + ic("@nearby") + '</span><span><b>' + t("Что рядом") + '</b><span class="muted small">' + t("Озеро, музеи, кафе, такси — с маршрутом") + "</span></span></a></div>";
  }
  function when2(iso) { return day(iso).toLocaleDateString(locale(), { day: "numeric", month: "long" }); }
  function loadWeather() {
    var box = document.getElementById("wx");
    if (!box) return;
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + GEO.lat + "&longitude=" + GEO.lon +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FMoscow&forecast_days=16";
    function show(data, cached) {
      var d = data.daily, st = profile.stay, rows = [];
      for (var i = 0; i < d.time.length; i++) {
        var iso = d.time[i];
        if (st && st.in && (iso < st.in || iso > st.out)) continue;
        if (iso < isoDate(new Date())) continue;
        rows.push(i);
      }
      var note = "";
      if (st && !rows.length) { note = '<p class="muted small">' + t("Ваши даты пока дальше, чем прогноз (16 дней). Вот ближайшие дни:") + "</p>"; rows = [0, 1, 2, 3, 4, 5, 6]; }
      if (!st) rows = rows.slice(0, 7);
      box.innerHTML = note + rows.map(function (i) {
        var w = wmo(d.weather_code[i]);
        return '<div class="card wx-day"><span class="wx-d"><b>' + day(d.time[i]).toLocaleDateString(locale(), { weekday: "short" }).replace(".", "") + '</b><span class="muted small">' + when2(d.time[i]) + '</span></span>' +
          '<span class="wx-ico">' + w[1] + '</span><span class="wx-t"><b>' + Math.round(d.temperature_2m_max[i]) + '°</b> <span class="muted">' + Math.round(d.temperature_2m_min[i]) + "°</span></span>" +
          '<span class="muted small wx-p">' + t(w[2]) + (d.precipitation_probability_max[i] != null ? " · " + d.precipitation_probability_max[i] + "%" : "") + "</span></div>";
      }).join("") + (cached ? '<p class="muted small">' + t("Нет интернета: показан прогноз от") + ' <span translate="no">' + when(cached) + "</span></p>" : '<p class="muted small">' + t("Данные: Open-Meteo") + "</p>");
    }
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      if (!data.daily) throw 0;
      store("samvan-wx", { at: Date.now(), data: data });
      if (document.getElementById("wx")) show(data);
    }).catch(function () {
      var c = load("samvan-wx", null), b = document.getElementById("wx");
      if (!b) return;
      if (c) show(c.data, c.at);
      else b.innerHTML = '<div class="card pad"><p style="font-weight:600">' + t("Нужен интернет") + '</p><p class="muted small">' + t("Прогноз погоды загружается из интернета. Подключитесь к сети и откройте страницу ещё раз.") + "</p></div>";
    });
  }

  // ---------- частые вопросы (только проверенные факты) ----------
  function faqPage() {
    var qa = [
      ["Во сколько заезд и выезд?", t("Заезд с") + " " + HOTEL.checkIn + ", " + t("выезд до") + " " + HOTEL.checkOut + "."],
      ["Можно выехать позже?", t("Да, поздний выезд можно заказать в магазине приложения.") + ' <a href="#item/late-checkout">' + t("Заказать") + " <span>→</span></a>"],
      ["Есть ли парковка?", t("Да, бесплатная.")],
      ["Есть ли Wi-Fi?", t("Да, бесплатный. Пароль подскажут на ресепшене.")],
      ["Можно с питомцем?", t("Да, с питомцем до 5 кг, за доплату. Стоимость уточните на ресепшене.")],
      ["Входит ли завтрак?", t("Питание в стоимость не входит. Завтрак можно заказать в номер в магазине приложения.") + ' <a href="#item/breakfast">' + t("Заказать") + " <span>→</span></a>"],
      ["Как оплатить?", t("Онлайн-оплата пока не работает. Отправьте заявку: администратор подтвердит и расскажет, как оплатить.")],
      ["Ресепшен работает ночью?", t("Да, круглосуточно.")],
      ["Как изменить или отменить бронь?", t("Позвоните на ресепшен:") + ' <a href="tel:' + HOTEL.tel + '">' + esc(HOTEL.phone) + "</a>"],
      ["Как добраться?", "<span>" + esc(HOTEL.address) + '</span>. <a href="' + HOTEL.route + '">' + t("Построить маршрут") + " <span>→</span></a>"],
    ];
    return '<div class="page"><a class="back" href="#home">← Главная</a><p class="eyebrow">' + t("Вопросы") + '</p><h1 class="title">' + t("Частые <em>вопросы</em>") + "</h1>" +
      qa.map(function (x) { return '<details class="card pad faq"><summary><b>' + t(x[0]) + '</b><span class="faq-plus">+</span></summary><p>' + x[1] + "</p></details>"; }).join("") +
      '<div class="card pad dark" style="display:grid;gap:10px"><p class="h2" style="margin:0">' + t("Не нашли ответ?") + '</p><a class="btn" href="tel:' + HOTEL.tel + '">' + t("Позвонить") + " " + esc(HOTEL.phone) + "</a></div></div>";
  }

  // ---------- общая часть заявок ----------
  var REQ = { service: serviceText, party: partyText, gift: giftText, extras: extrasText };
  var REQ_TITLE = { service: "Сервис в номер", party: "Праздник", gift: "Подарочный сертификат", extras: "Досуг" };
  function curPage() { return (location.hash || "#home").slice(1).split("/")[0]; }
  function reqSend() {
    var f = REQ[curPage()], text = f ? f() : "";
    return text ? sendBlock(text) : '<div class="card pad muted small">' + t("Выберите, что нужно, и здесь появится заявка для ресепшена.") + "</div>";
  }
  function refreshReq() {
    var p = curPage();
    if (!REQ[p]) return;
    if (p === "gift") drawGift();
    var s = document.getElementById("send");
    if (s) s.innerHTML = reqSend();
  }

  function when(ms) {
    var d = new Date(ms);
    var loc = { en: "en-GB", hy: "hy-AM" }[window.SAMVAN_LANG] || "ru-RU";
    return d.toLocaleDateString(loc, { day: "numeric", month: "long" }) + ", " + d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  }
  function initialsOf() { return (profile.name || (window.SAMVAN_TR || t)("Гость")).trim().split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase(); }
  // Шапка профиля меняется сразу, пока гость печатает имя и телефон.
  function updateProfileHead() {
    var h = document.querySelector(".profile-head");
    if (!h) return;
    var tr = window.SAMVAN_TR || t;
    h.querySelector(".avatar").textContent = initialsOf();
    h.querySelector(".h2").textContent = profile.name || tr("Гость SAMVAN");
    h.querySelector(".muted").textContent = profile.phone || tr("Заполните данные, и мы подставим их в заявки");
  }
  function profilePage() {
    var initials = initialsOf();
    return (
      '<div class="page"><p class="eyebrow">Профиль</p><h1 class="title">Мой <em>аккаунт</em></h1>' +
      '<div class="card pad dark profile-head"><span class="avatar">' + esc(initials) + '</span><div><p class="h2" style="margin:0;font-size:20px">' +
      esc(profile.name || "Гость SAMVAN") + '</p><p class="muted small">' + esc(profile.phone || "Заполните данные, и мы подставим их в заявки") + "</p></div></div>" +
      '<div class="card pad" style="display:grid;gap:12px" id="profileForm">' +
      '<label class="field">Имя и фамилия<input data-p="name" autocomplete="name" value="' + esc(profile.name || "") + '"></label>' +
      '<label class="field">Телефон<input data-p="phone" type="tel" autocomplete="tel" placeholder="+7" value="' + esc(profile.phone || "") + '"></label>' +
      '<label class="field">Номер комнаты (если вы уже у нас)<input data-p="room" inputmode="numeric" value="' + esc(profile.room || "") + '"></label>' +
      (canScan() ? '<button class="btn btn-outline" data-scan>' + t("Сканировать QR-код в номере") + "</button>" : "") +
      '<p class="muted small">Сохраняется само. Данные хранятся только на этом телефоне и никуда не отправляются, пока вы сами не отправите заявку.</p></div>' +
      '<div class="card pad" style="display:grid;gap:10px"><p class="muted small">' + t("Оформление") + "</p>" +
      '<div class="seg">' + [["auto", t("Как в телефоне")], ["light", t("Светлая")], ["dark", t("Тёмная")]].map(function (o) {
        return '<button data-theme-set="' + o[0] + '"' + (theme === o[0] ? ' class="on"' : "") + ">" + o[1] + "</button>"; }).join("") + "</div>" +
      langSwitch() + "</div>" +
      (profile.remind && profile.remind > Date.now() ? '<div class="card pad info-tile"><span class="info-ico">' + ic("@alarm") + '</span><span><b>' + t("Напоминание о заезде") + '</b><span class="muted small">' + when(profile.remind) + "</span></span></div>" : "") +
      '<button class="card pad info-tile share-tile" data-welcome><span class="info-ico">▶</span><span><b>' + t("Показать приветствие") + '</b><span class="muted small">' + t("Видео-заставка и первые экраны приложения") + "</span></span></button>" +
      '<button class="card pad info-tile share-tile" data-share="app"><span class="info-ico">↗</span><span><b>' + t("Поделиться приложением") + '</b><span class="muted small">' + t("Отправьте ссылку друзьям одной кнопкой") + "</span></span></button>" +
      (canUpdate() ? '<button class="card pad info-tile share-tile" data-update><span class="info-ico">⟳</span><span><b>' + t("Проверить обновления") + '</b><span class="muted small">' + t("Версия") + " " + esc(appVersion()) + " · " + t("новые версии приходят сами") + "</span></span></button>" : "") +
      '<p class="h2">' + t("История") + "</p>" +
      (history.length ? history.map(function (h, i) {
        return '<details class="card pad hist"><summary><span class="hist-ico">' + ic({ book: "@rooms", order: "@shop" }[h.kind] || "@service") + "</span>" +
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
      '<p class="muted small">Потяните, чтобы осмотреться, нажимайте на точки и на дверь в ванную. «Холл и ресепшен» — настоящая панорама SAMVAN. Номера пока показаны на примерах других гостиниц, скоро здесь будут фото SAMVAN.</p>' +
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
      case "shop": if (arg === "fav" && Object.keys(fav).length) shopCat = "fav"; else if (shopCat === "fav" && !Object.keys(fav).length) shopCat = "all"; html = shop(); break;
      case "compare": html = comparePage(); tab = "rooms"; break;
      case "nearby": html = nearbyPage(); tab = "contacts"; break;
      case "qr": setRoom(arg); location.replace("#service"); return;
      case "service": html = servicePage(); tab = "home"; break;
      case "party": html = partyPage(); tab = "home"; break;
      case "gift": html = giftPage(); tab = "home"; break;
      case "extras": html = extrasPage(); tab = "home"; break;
      case "weather": html = weatherPage(); tab = "home"; break;
      case "faq": html = faqPage(); tab = "contacts"; break;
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
    closeLightbox();
    app.classList.toggle("still", render.last === page + "/" + arg);
    render.last = page + "/" + arg;
    app.innerHTML = html;
    window.scrollTo(0, 0);
    [].forEach.call(document.querySelectorAll(".tabs a"), function (a) { a.classList.toggle("on", a.getAttribute("data-tab") === tab); });
    if (page === "book") { calMonth = null; calPick = "in"; fixBook(null); drawCal(); refreshBook(); }
    updateFab();
    if (page === "tour") startTour(arg);
    if (REQ[page]) refreshReq();
    if (page === "weather") loadWeather();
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

  // Аудиогид: запись лежит внутри приложения, интернет не нужен. Повторное нажатие — пауза.
  var guide = null, guideBtn = null;
  function guideLabel(b, playing) { b.textContent = (playing ? "❚❚ " : "▶ ") + (window.SAMVAN_TR || t)(playing ? "Пауза" : "Слушать"); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-audio]");
    if (!b) return;
    e.preventDefault();
    var src = b.getAttribute("data-audio");
    if (guide && guideBtn === b && !guide.paused) { guide.pause(); guideLabel(b, false); return; }
    if (!guide || guide.getAttribute("data-src") !== src) {
      if (guide) { guide.pause(); if (guideBtn) guideLabel(guideBtn, false); }
      guide = new Audio(src); guide.setAttribute("data-src", src);
      guide.onended = function () { if (guideBtn) guideLabel(guideBtn, false); };
    }
    guideBtn = b;
    guide.play().then(function () { guideLabel(b, true); }).catch(function () { toast("Не удалось включить звук"); });
  });
  window.addEventListener("hashchange", function () { if (guide) { guide.pause(); guide = null; guideBtn = null; } });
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
      ["who", "note"].forEach(function (id) { var el = document.getElementById(id); if (el) keep[id] = el.value; });
      render();
      for (var id in keep) { var el = document.getElementById(id); if (el) el.value = keep[id]; }
      refreshOrder();
    }
    else toast("Добавлено: " + item(slug).name);
  });
  // Отправка заявки (SMS, звонок или копия текста) попадает в историю профиля.
  document.addEventListener("click", function (e) {
    var a = e.target.closest("#send a, #send [data-copy]");
    if (a) {
      var text = (document.getElementById("preview") || {}).textContent || "";
      if (REQ[curPage()]) {
        remember({ kind: "req", title: REQ_TITLE[curPage()], text: text });
      } else if (location.hash === "#cart") {
        var lines = cartLines(), items = {};
        lines.forEach(function (l) { items[l.s.slug] = l.q; });
        remember({ kind: "order", title: "Заказ в номер · " + lines.length + " поз.", sum: total(lines), text: text, items: items });
      } else {
        var r = room((document.getElementById("room") || {}).value);
        var calc = (document.getElementById("calc") || {}).textContent || "";
        var m = calc.match(/= ([\d\s\u00a0]+)₽/);
        remember({ kind: "book", title: "Бронь · " + (r ? r.name : "номер"), sum: m ? +m[1].replace(/\D/g, "") : 0, text: text });
        profile.stay = { in: (document.getElementById("in") || {}).value, out: (document.getElementById("out") || {}).value };
        store("samvan-profile", profile);
      }
      return;
    }
    if (e.target.closest("[data-update]")) { try { window.SamvanApp.checkUpdate(); } catch (er) {} return; }
    if (e.target.closest("[data-scan]")) { try { window.SamvanApp.scan(); } catch (er) {} return; }
    var sv = e.target.closest("[data-svc]");
    if (sv) {
      var k = sv.getAttribute("data-svc");
      if (svc.sel[k]) delete svc.sel[k]; else svc.sel[k] = 1;
      sv.classList.toggle("on", !!svc.sel[k]);
      document.getElementById("alarmBox").hidden = !svc.sel.alarm;
      document.getElementById("repairBox").hidden = !svc.sel.repair;
      refreshReq(); return;
    }
    var oc = e.target.closest("[data-occ]");
    if (oc) { party.occ = +oc.getAttribute("data-occ"); [].forEach.call(document.querySelectorAll("[data-occ]"), function (b) { b.classList.toggle("chip-on", b === oc); }); refreshReq(); return; }
    var po = e.target.closest("[data-party]");
    if (po) { var pk = po.getAttribute("data-party"); if (party.sel[pk]) delete party.sel[pk]; else party.sel[pk] = 1; po.classList.toggle("on", !!party.sel[pk]); refreshReq(); return; }
    var am = e.target.closest("[data-amount]");
    if (am) { gift.amount = +am.getAttribute("data-amount"); document.getElementById("giftOther").value = ""; [].forEach.call(document.querySelectorAll("[data-amount]"), function (b) { b.classList.toggle("on", b === am); }); refreshReq(); return; }
    if (e.target.closest("[data-gift-share]")) { shareGift(); return; }
    var ex = e.target.closest("[data-extra]");
    if (ex) { extra.id = ex.getAttribute("data-extra"); [].forEach.call(document.querySelectorAll("[data-extra]"), function (b) { b.classList.toggle("on", b === ex); }); refreshReq(); return; }
    var sh = e.target.closest("[data-share]");
    if (sh) { e.preventDefault(); doShare(sh.getAttribute("data-share")); return; }
    if (e.target.closest("[data-welcome]")) { e.preventDefault(); welcome(true); return; }
    var ct = e.target.closest("[data-cat]");
    if (ct) { shopCat = ct.getAttribute("data-cat"); refreshShop(); return; }
    var wn = e.target.closest("[data-when]");
    if (wn) {
      deliver.mode = wn.getAttribute("data-when");
      [].forEach.call(document.querySelectorAll("[data-when]"), function (b) { b.classList.toggle("on", b === wn); });
      var ti = document.getElementById("whenTime");
      if (ti) { ti.hidden = deliver.mode !== "time"; if (!ti.hidden) ti.focus(); }
      refreshOrder(); return;
    }
    var cd = e.target.closest("#cal [data-d]");
    if (cd) { if (!calDrag || !calDrag.moved) pickDay(cd.getAttribute("data-d")); return; }
    var cm = e.target.closest("[data-cal]");
    if (cm) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + +cm.getAttribute("data-cal"), 1); drawCal(); return; }
    if (e.target.closest("[data-remind]")) { remindCheckIn(); return; }
    var gz = e.target.closest("[data-zoom]");
    if (gz) { openLightbox(gz.closest("[data-gal]").getAttribute("data-gal"), +gz.getAttribute("data-zoom")); return; }
    var ls = e.target.closest("[data-lang-set]");
    if (ls && window.SAMVAN_SET_LANG) { window.SAMVAN_SET_LANG(ls.getAttribute("data-lang-set")); return; }
    var th = e.target.closest("[data-theme-set]");
    if (th) { theme = th.getAttribute("data-theme-set"); store("samvan-theme", theme); applyTheme(); render(); return; }
    var fv = e.target.closest("[data-fav]");
    if (fv) {
      e.preventDefault();
      toggleFav(fv.getAttribute("data-fav"));
      fv.classList.toggle("on", isFav(fv.getAttribute("data-fav")));
      if (location.hash.indexOf("#shop") === 0) { if (shopCat === "fav" && !Object.keys(fav).length) shopCat = "all"; refreshShop(); }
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
  // Точки под галереей следят за пролистыванием.
  document.addEventListener("scroll", function (e) {
    var tr = e.target;
    if (!tr.classList || !tr.classList.contains("gal-track")) return;
    var n = Math.round(tr.scrollLeft / tr.clientWidth);
    [].forEach.call(tr.parentNode.querySelectorAll(".gal-dots i"), function (d, k) { d.classList.toggle("on", k === n); });
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLightbox(); });
  document.addEventListener("input", function (e) {
    if (e.target.id === "shopQ") { shopQ = e.target.value; var g = document.getElementById("shopGrid"); if (g) g.innerHTML = shopGrid(); return; }
    if (e.target.id === "whenTime") { deliver.time = e.target.value; refreshOrder(); return; }
    // Поля профиля (имя, телефон, номер комнаты) запоминаем на любой странице, в том числе в заявках.
    if (e.target.hasAttribute && e.target.hasAttribute("data-p")) {
      profile[e.target.getAttribute("data-p")] = e.target.value.trim();
      store("samvan-profile", profile);
      if (location.hash === "#profile") updateProfileHead();
    }
    if (REQ[curPage()]) {
      if (e.target.id === "giftOther" && e.target.value) [].forEach.call(document.querySelectorAll("[data-amount]"), function (b) { b.classList.remove("on"); });
      if (e.target.id === "alarmAt") svc.alarm = e.target.value;
      refreshReq(); return;
    }
    if (e.target.hasAttribute && e.target.hasAttribute("data-p")) return;
    if (location.hash.indexOf("#book") === 0) {
      if (e.target.id === "name") { profile.name = e.target.value.trim(); store("samvan-profile", profile); }
      fixBook(e.target); drawCal(); refreshBook();
    }
    else if (location.hash === "#cart") {
      // «Номер комнаты или имя гостя»: цифры запоминаем как номер комнаты.
      if (e.target.id === "who" && /^\d{1,4}$/.test(e.target.value.trim())) { profile.room = e.target.value.trim(); store("samvan-profile", profile); }
      refreshOrder();
    }
  });
  window.addEventListener("hashchange", render);

  // Приложение передаёт ?online=1, если сайт работает: тогда плашка о недоступности не нужна.
  if (/[?&]online=1/.test(location.search)) document.getElementById("notice").hidden = true;

  saveCart();
  render();
  welcome();
})();
