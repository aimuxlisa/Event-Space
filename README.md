# EventSpace

Веб-платформа для оформления любых пространств и мероприятий в 2D/3D с прогулкой от первого лица. Дипломный проект.

Код лежит здесь, вне OneDrive. Документация — в папке `C:\Users\User\OneDrive\Desktop\DIPLOMA`: `PRD.md`, `SPEC.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `TASKS.md`, `TASKS-GUIDE.md`, `TESTING.md`.

## Состояние

Этап 1 (окружение). Код frontend и backend появится на этапе 2; команды запуска будут добавлены сюда.

## Требования

- Node.js 24, npm 11
- Python 3.12
- PostgreSQL 18 (базы `eventspace` и `eventspace_test`, пользователь `eventspace`)
- Chrome или Edge

Секретные ключи хранятся только в `.env` (не попадает в git); образец переменных появится в `.env.example`.

## База данных

PostgreSQL 18 установлен из conda-forge (официальный установщик недоступен из этой сети): программы — `C:\dev\pg`, данные — `C:\dev\pgdata`, слушает только `127.0.0.1:5432`. Это не служба Windows: после перезагрузки компьютера сервер нужно запустить.

```powershell
.\scripts\db.ps1 start
```

Остановить — `.\scripts\db.ps1 stop`, проверить — `.\scripts\db.ps1 status`. Пароли лежат в `.env`. Журнал сервера — `C:\dev\pgdata\server.log`.
