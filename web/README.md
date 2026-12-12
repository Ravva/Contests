# Интерфейс Contests

Astro генерирует статические страницы `/`, `/contests/{id}/`, `/sources/` и `404.html`. Даже без JavaScript доступны карточки, сроки и ссылки. Поиск и фильтры реализованы одним React-островом. Для публикации состояния фильтров достаточно скопировать URL: параметры `q`, `grade`, `benefit`, `university`, `profile`, `sort` восстанавливаются при открытии ссылки.

## Локальный запуск

Из корня проекта выполните [команды быстрого старта](../README.md). Для проверки именно статического HTML вместо `run dev` используйте:

```powershell
npm.cmd --prefix web run build
npm.cmd --prefix web run preview
```

Откройте <http://127.0.0.1:4381/>. Команда `run preview` только показывает содержимое `web/dist/` и не выбирает источник данных. **Режим задаётся перед сборкой**, а не при просмотре. При изменении снимка пересоберите сайт.

### Режимы данных

- Без `CONTESTS_MODE`: учебный пример из `src/demo.ts`, пометка «Демо», запрет индексации. Снимок не нужен.
- `CONTESTS_MODE=preview`: локальная проверка реальных данных, запрет индексации. Требуется готовый [публичный снимок](../scripts/catalog.d.ts) в `web/.data/catalog.json`.
- `CONTESTS_MODE=production`: тот же снимок, HTTPS-origin в `PUBLIC_SITE_URL`, canonical и sitemap. Отдельная [процедура выпуска](../docs/release.md); обычная сборка ничего на сервер не отправляет.

Индексируемые страницы не появляются в двух локальных режимах. При ошибке чтения снимка реальные режимы завершают сборку с ошибкой, не подменяют данные демо. В Git не добавляются `.data/`, `dist/`, локальные настройки и тестовые артефакты.

Список читает из снимка только короткие поля, сроки, типы льгот, названия вузов и направлений. Условные и неполные даты не интерпретируются как точные сроки, а противоречивые льготы не включаются в положительные фильтры. В подвале один раз показана последняя корректная дата сверки по каталогу, не позднее дня снимка в Москве. Время формирования снимка хранится отдельно в метаданных. Прототип не выводит на страницы служебные пояснения сборщика и не заменяет проверку по правилам организатора и вуза.

## Проверки

Нужен установленный Google Chrome. Тесты Playwright запускают собственный временный сервер на `127.0.0.1:43917`. Для скриншотов можно указать абсолютный путь к локальной папке в `CONTESTS_CAPTURE`.

```powershell
# В новом PowerShell из корня проекта, без заданного CONTESTS_MODE:
npm.cmd --prefix web run check
npm.cmd --prefix web run vendor:check
npm.cmd --prefix web test

# Для уже подготовленного локального снимка:
$env:CONTESTS_MODE = 'preview'
npm.cmd --prefix web run test -- preview.spec.ts
```

`npm test` сначала заново создаёт `web/dist/`. Не запускайте тесты поверх сборки, пока её смотрит другой человек. Для проверки готового preview без пересборки из папки `web` выполните `.\node_modules\.bin\playwright.cmd test preview.spec.ts` с тем же `CONTESTS_MODE=preview`.

## Компоненты и лицензии

Для кнопок палитры и светлого/тёмного режима в шапке используется [Glisse Button](https://glisse.kelvinzhang.com/docs/components/button) версии 1.0.2 ([MIT](public/LICENSE-Glisse.txt)). Для остальных действий и фильтров используются оригинальные GlassButton, GlassInput и GlassSelect из [Liquid Glass UI](https://liquidglass.onemorethink.dev/), с CSS-отображением при отсутствии WebGL 2. По умолчанию включена тёмная тема «Хвоя + мята». В шапке доступны три палитры и два режима, выбор сохраняется отдельно. См. [дизайн-систему](../docs/design-system.md). Исходники реестра зафиксированы в `src/components/liquid-glass/` и `design-vendor/liquid-glass/`, [MIT](public/LICENSE-Liquid-Glass.txt). Внешний CDN во время работы не нужен.

SHA-256 ответов реестра (проверка отдельных локальных файлов: `tests/verify-vendor.mjs`):

- [input.json](https://liquidglass.onemorethink.dev/r/input.json): `faccbd934c744ba26f7bf5227103ac1e4b9b20e20b2d46328de987c7d5141102`
- [select.json](https://liquidglass.onemorethink.dev/r/select.json): `d686673ba1f17bd89cf51b5d2fc708111b081a200bfccb2249caed612d7ecd86`

Manrope поставляется локально через Fontsource, [SIL Open Font License](public/LICENSE-Manrope.txt). Иллюстрации и знак Contests выполнены в SVG.
