# Contests

Каталог инженерных конкурсов для школьников. Поиск по названию, теме и вузу, фильтры по классу и льготе, отдельные страницы конкурсов и источников. Рабочий сайт: <https://contests.ravva.su/>.

## Быстрый старт

Из корня проекта в PowerShell, Node.js 22.23.4+:

```powershell
npm.cmd --prefix web ci --ignore-scripts
npm.cmd --prefix web run dev
```

Открыть <http://127.0.0.1:4381/>. По умолчанию показан **один вымышленный конкурс**. Для просмотра уже подготовленного снимка Appwrite (`web/.data/catalog.json`) остановите сервер сочетанием Ctrl+C и выполните:

```powershell
$env:CONTESTS_MODE = 'preview'
npm.cmd --prefix web run dev
```

Оба режима локальные, без индексации. Браузер не обращается к Appwrite. Чтобы вернуться к демо, остановите сервер, выполните `Remove-Item Env:CONTESTS_MODE` и запустите его заново.

- [Требования к продукту](prd.md)
- [Устройство интерфейса, режимы, тесты и лицензии](web/README.md)
- [Контракт публичного снимка](scripts/catalog.d.ts)
- [Чтение живых данных и выпуск на Appwrite Sites](docs/release.md)
