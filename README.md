# Seventyfive
A daily tracker for the 75 Hard challenge. It installs to a phone's Home Screen and works offline.

- `site/` is the app. No build step.
- `server/` is accounts, syncing and reminders. Plain Node, no packages. Data lives in `DATA_DIR`.
- `test/` attacks the server and walks the app in a browser. A push to `main` runs both, then releases to Fly.

Not affiliated with the official 75 HARD program.
