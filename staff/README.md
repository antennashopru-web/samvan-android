# Приложения команды SAMVAN

Четыре отдельных Android-приложения из одного кода (варианты сборки в `staff/build.gradle`):

| Вариант | Приложение | Пакет | Цвет значка | Файл в релизе |
|---|---|---|---|---|
| admin | SAMVAN Админ | ru.samvan.staff.admin | фиолетовый #6A4DFF | samvan-admin.apk |
| owner | SAMVAN Хозяин | ru.samvan.staff.owner | чёрный с золотом, тёмная тема | samvan-owner.apk |
| kitchen | SAMVAN Кухня | ru.samvan.staff.kitchen | зелёный #1E9E55 | samvan-kitchen.apk |
| courier | SAMVAN Курьер | ru.samvan.staff.courier | синий #2F7BFF | samvan-courier.apk |

Дизайн — Figma, лист «Приложения персонала — макеты» (стиль «Бенто»).

- Экраны — встроенная страница `src/main/assets/www` (общая `staff.js` + `admin.js`, `owner.js`, `kitchen.js`, `courier.js`).
  Роль страница узнаёт у приложения (`SamvanStaff.role()`); в браузере — `index.html?role=kitchen`.
- Нативная часть (`StaffActivity.kt`): звук и уведомление о новой заявке, звонок, WhatsApp, экран не гаснет на кухне,
  автообновление из GitHub Releases (`Updater.kt`, файлы `samvan-<роль>-КОД.apk`, тестовые — `samvan-<роль>-test-КОД.apk`).
- Пока сервера нет, приложения работают в демо-режиме: примерные заявки хранятся на телефоне, новые приходят сами.
  Когда сервер появится, адрес вводится в настройках приложения, данные идут через `/api/staff/…` (см. `Store` в `staff.js`).

Путь заявки: гость заказал → администратор принял → кухня приготовила → курьер принёс → хозяин видит выручку.
Статусы: new → accepted → kitchen → cooking → ready → delivering → done (или cancelled).
