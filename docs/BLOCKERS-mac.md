# BLOCKERS-mac.md — тупики и отчёты Mac-агента (M39)

Отдельно от `BLOCKERS.md`, чтобы не спорить с Windows-исполнителем (TASKS.md, M39, правило 2).

## TM.1 — что на Mac пока заглушка (2026-11-30)

Сборка `decka-core` и `decka-agent` на M1 проходит; `cargo test -p decka-core` — 814 прошли, 7 отложены (ниже). Агент слушает 9247, сопряжение, сетка 7×4 и нажатие (`--dry-run`) работают. Недоступное действие отвечает `ACTION_FAILED` с текстом `Not available on Mac` (`decka_core::platform::UNAVAILABLE`), телефон и окно показывают `t("press.not_on_mac")`.

| Модуль | Что не работает на Mac | Этап |
|---|---|---|
| `actions/windows.rs` (`WindowsRunner`) | все кнопки: клавиши, запуск, сайты, система, звук, снимок экрана, вебхук | TM.2 |
| `actions/keys.rs` | таблица клавиш | TM.2 |
| `actions/process_macos.rs` | `system` (блокировка, сон, выключение…) | TM.2 |
| `installed.rs`, `icons.rs` | список программ и их значки | TM.2 |
| `dpapi.rs` | шифрование секретов (OBS, почта, ICS, вебхуки, хеши токенов устройств) — **на Mac токены пока лежат без защиты**; 4 теста отложены | TM.3 |
| `netpolicy.rs` | тип сети всегда «публичная» | TM.3 |
| `diag.rs` | проверка брандмауэра — «неизвестно» | TM.3 |
| `tray_panel.rs`, `tray_text.rs`, `src-tauri/mini.rs` | мини-панель у значка | TM.3 / этап 2 |
| `portowner.rs` | кто занял порт | TM.3 |
| `battery.rs` | батарея ПК и Bluetooth-устройств | TM.3 |
| `calendar.rs` | часовой пояс ПК для ICS (сейчас UTC) | TM.3 |
| `audio.rs` | громкость и микрофон | этап 2 |
| `media_control.rs`, `collectors/media.rs`, `lyrics_overlay.rs` | «Сейчас играет», перемотка, текст песен | этап 2 |
| `winnotif.rs` | пересылка уведомлений (на Mac не будет) | этап 2 — скрыть |
| `island.rs`, `overlay.rs`, `glass.rs`, `wintheme.rs`, `src-tauri/island.rs` | остров, окна поверх всех, стекло, тема системы | этап 2 |
| `collectors/focus.rs` | программа в фокусе, страницы по программам | этап 2 |
| `voice/*` (`mic`, `wake_host`, `piper_*`, `speak`, `duck`, `modes`, `heavy`, `winops`, `target`, `context`, `status`, `orb`) | голос, «Декка», озвучка, режимы, закрытие тяжёлых программ | этап 3 |
| `notes/record.rs` | запись заметки | этап 3 |
| `ai/hardware.rs`, `ai/supervisor.rs` (Job) | видеокарта и ограничение дочерних процессов ИИ | этап 3 |
| `voice/uia*`, `ui_snapshot.rs`, `screen.rs`, `ocr.rs`, `shot.rs` | помощь по экрану, OCR, снимок | этап 4 |

Отложенные тесты (`ignore` на не-Windows, снимаются в TM.3): `auth::tests::{devices_verify_revoke_and_never_store_the_token, an_old_token_hash_is_migrated_and_the_old_token_still_works}`, `tests/backup.rs::{a_backup_restores_everything_but_the_secrets, a_broken_or_foreign_file_changes_nothing}`. Ещё 3 `ignore` были и раньше.

Примеры `piper_say` и `guide_cpu` на Mac печатают «runs only on Windows».

## Записи

- **TM.1 — проверка Windows только в CI.** `cargo check --target x86_64-pc-windows-msvc` с Mac не проходит (`aws-lc-sys` требует MSVC). Общие файлы, правленные под `cfg`, проверяет job `check` (windows-latest) на каждый push в `mac`.
- **TM.1 → TM.3 — сетка не видна в браузере телефона на Mac (владелец, 2026-11-30).** Причина: DATA_MODEL §11.2 — тип сети не определён → `public` → статика 404, ручной код запрещён; у macOS нет категорий сетей. **Решение владельца 2026-11-30:** спрашивать про каждую сеть — при первом подключении телефона из новой сети окно спрашивает «Это домашняя сеть?», ответ запоминается для этой сети (по MAC-адресу роутера); до ответа — `public`. Делается в TM.3. Архитектору: описать хранение ответа в DATA_MODEL §11.2 (Mac-агент хранит его в отдельном файле папки конфигурации, формат `config.json` не меняется).
- **TM.1 → TM.3 — job `macos` в CI красный до TM.3.** 15 тестов падают на `DPAPI exists on Windows only` (секреты): `tests/config.rs` (2), `log_secrets.rs`, `obs.rs` (3), `report.rs`, `secure_ws.rs`, `twitch.rs`, `youtube.rs` (2) и 4 отложенных выше. Все уходят с хранилищем секретов на Связке ключей (TM.3, п. 1); тогда же снимаются `ignore`.
