# EventSpace

Веб-платформа для оформления любых пространств и мероприятий в 2D/3D с прогулкой от первого лица. Дипломный проект.

Код лежит здесь, вне OneDrive. Документация — в папке `C:\Users\User\OneDrive\Desktop\DIPLOMA`: `PRD.md`, `SPEC.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `TASKS.md`, `TASKS-GUIDE.md`, `TESTING.md`.

## Состояние

Этап 2: каркас сайта (React + Vite), API (FastAPI) с `/api/health`, дизайн-система и тесты.

## Структура

```text
frontend/   сайт и будущий редактор (React, TypeScript, Vite, Tailwind)
backend/    API (FastAPI, SQLAlchemy, Alembic), тесты pytest
scripts/    db.ps1, dev.ps1, check.ps1
docs/       снимки экранов для проверок
```

## Требования

- Node.js 24, npm 11
- Python 3.12
- PostgreSQL 18 (базы `eventspace` и `eventspace_test`, пользователь `eventspace`)
- Chrome или Edge

Секретные ключи хранятся только в `.env` (не попадает в git); образец переменных — `.env.example`.

## База данных

PostgreSQL 18 установлен из conda-forge (официальный установщик недоступен из этой сети): программы — `C:\dev\pg`, данные — `C:\dev\pgdata`, слушает только `127.0.0.1:5432`. Это не служба Windows: после перезагрузки компьютера сервер нужно запустить.

```powershell
.\scripts\db.ps1 start
```

Остановить — `.\scripts\db.ps1 stop`, проверить — `.\scripts\db.ps1 status`. Пароли лежат в `.env`. Журнал сервера — `C:\dev\pgdata\server.log`.

## Установка с нуля

1. Скопируйте `.env.example` в `.env` и заполните пароли базы.
2. Сайт:

```powershell
cd frontend; npm ci
```

3. API (виртуальное окружение Python 3.12):

```powershell
cd backend; python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r requirements.lock -e ".[dev]"
```

## Запуск

```powershell
.\scripts\dev.ps1
```

Скрипт запускает PostgreSQL, применяет миграции и открывает два окна: API на порту 8000 и сайт на http://localhost:5173. Витрина компонентов (только при разработке) — http://localhost:5173/dev/ui.

## Проверки

```powershell
.\scripts\check.ps1
```

Типы, модульные тесты сайта, сборка и тесты API. С ключом `-E2E` добавляются браузерные проверки в установленных Chrome и Edge.

Python запускается в режиме UTF-8 (`PYTHONUTF8=1`, скрипты задают его сами): без него Windows читает русские тексты в кодировке ANSI.
