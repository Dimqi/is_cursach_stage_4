# MatchFlow Frontend

Запустите бэкенд Spring из проекта MatchFlow. Локальный порт Spring по умолчанию — 8080.

Из папки фронта в PowerShell:

~~~powershell
npm.cmd ci
npm.cmd run dev
~~~

Откройте http://localhost:5173/. Vite слушает порт 5173 и проксирует `/api`, `/media` и `/ws` на `http://localhost:8080`. Для другого адреса Spring скопируйте `.env.example` в `.env.local` и измените `MATCHFLOW_BACKEND_URL`.

## Почта и VK ID

Локальные значения по умолчанию в Spring:

| Переменная | Значение |
| --- | --- |
| `SERVER_PORT` | `8080` |
| `EMAIL_VERIFICATION_URL` | `http://localhost:5173/` |
| `VK_REDIRECT_URI` | `http://localhost` |

Если в конфигурации запуска IntelliJ заданы другие значения, удалите переопределения или обновите их. Сохраните настройки SMTP, JWT и реквизиты VK. В кабинете VK ID укажите базовый домен `localhost` и доверенный Redirect URL `http://localhost`. Локальный Vite принимает возврат из VK на порту 80 и сразу передаёт его на `5173`. Страницы и API по-прежнему открываются через `5173`. Для возврата порт 80 должен быть свободен перед запуском Vite.

## Сборка

~~~powershell
npm.cmd run build
~~~

Сборка находится в `dist`. На сервере публикации отдавайте `index.html` для маршрутов React и проксируйте `/api`, `/media` и `/ws` на Spring с поддержкой WebSocket Upgrade.
