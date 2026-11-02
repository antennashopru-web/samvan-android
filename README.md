# SAMVAN — приложение для Android

Приложение гостиницы SAMVAN: сайт [samvan.online](https://samvan.online) в полноэкранном окне.
Ссылки на сайт и оплату ЮKassa открываются внутри приложения, остальные — в браузере или других приложениях.
Сайт узнаёт приложение по `SamvanApp/<версия>` в User-Agent и показывает нижнее меню.

**Скачать последнюю версию:** https://github.com/antennashopru-web/samvan-android/releases/latest/download/samvan.apk

## Как всё устроено

| Что | Где |
| --- | --- |
| Код приложения | `app/src/main/java/ru/samvan/hotel/MainActivity.java` |
| Иконка «Солнце над озером» | `app/src/main/res/drawable/ic_fg.xml`, `mipmap-*/ic_launcher.png` |
| Проверочная сборка на каждый push | `.github/workflows/build.yml` → APK в «Artifacts» запуска |
| Выпуск версии в Releases | `.github/workflows/release.yml` |
| Создание ключа подписи (один раз) | `.github/workflows/keystore.yml` |

Ключ подписи хранится **только** в секретах GitHub (`Settings → Secrets and variables → Actions`):

- `SAMVAN_KEY_PASSWORD` — пароль ключа;
- `SAMVAN_KEYSTORE` — сам ключ (файл PKCS12 в виде текста base64).

В репозитории, на сервере и в переписке ключа нет. Во время сборки он на минуту появляется на машине GitHub и сразу удаляется.

## Выпустить новую версию

1. **Actions → «Выпустить версию» → Run workflow.**
2. Впишите номер версии, например `1.2`, и по желанию «что нового». Номер должен быть больше предыдущего.
3. Через 3–4 минуты версия появится в **Releases**, а ссылка «последняя версия» выше начнёт отдавать её.

Можно и тегом: `git tag v1.2 && git push origin v1.2`.

## Ключ подписи (один раз)

Android ставит обновление поверх, только если оно подписано тем же ключом. Поэтому ключ создаётся один раз и больше не меняется.

1. Придумайте длинный пароль (от 16 символов, лучше сгенерировать в менеджере паролей) и сохраните его у себя.
2. **Settings → Secrets and variables → Actions → New repository secret:** имя `SAMVAN_KEY_PASSWORD`, значение — пароль.
3. **Actions → «Создать ключ подписи» → Run workflow.** Дождитесь зелёной галочки.
4. Откройте этот запуск, внизу в «Artifacts» скачайте `samvan-key` и распакуйте.
5. Откройте `SAMVAN_KEYSTORE-base64.txt` в Блокноте, выделите всё (Ctrl+A) и скопируйте.
6. **New repository secret:** имя `SAMVAN_KEYSTORE`, значение — скопированный текст.
7. Сохраните папку `samvan-key` вместе с паролем в надёжном месте (флешка, менеджер паролей) — это резервная копия.
   Без неё при потере секретов новые версии придётся ставить с удалением старой.
8. Удалите запуск «Создать ключ подписи» (… → Delete workflow run), чтобы копия ключа не висела в Actions.

## Собрать у себя

Нужен Android SDK (платформа 35) и JDK 17:

```
./gradlew assembleRelease
```

Без переменных `SAMVAN_KEYSTORE_FILE` и `SAMVAN_KEY_PASSWORD` получится неподписанный APK.
