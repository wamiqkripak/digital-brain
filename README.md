# Digital Brain

A private memory app that runs on your own computer. Put in notes, photos, PDFs, videos, emails and AI chat exports, then find them again by describing what you remember. Everything is encrypted in your browser, and the search models run on your device.

![Home map](docs/map.png)

| Studio tools | Knowledge graph | Timeline |
|---|---|---|
| ![Studio](docs/studio.png) | ![Graph](docs/graph.png) | ![Timeline](docs/timeline.png) |

*Screenshots use made-up sample data.*

## Download and run

You need [Node.js](https://nodejs.org) 22 or newer and a Chromium browser (Brave, Chrome or Edge).

1. Download `digital-brain-web.zip` from [Releases](../../releases/latest) and unzip it.
2. Windows: double-click `Open Digital Brain.cmd`. Mac or Linux: run `node serve.mjs` in the folder and open <http://127.0.0.1:4182>.
3. Choose a passphrase and write down the recovery code.

No account, no `npm install`, no internet needed after the download. The search and voice models are inside the zip.

**If you lose both the passphrase and the recovery code, nobody can open your data.** Your memories live in that browser profile, so make a backup before you clear site data.

## What it does

- **Import** photos, PDFs, text, email files, short videos, and exported chats from ChatGPT, Claude, Gemini, Perplexity, Meta AI and others.
- **Search by meaning.** Describe a scene, type half-remembered words, use a reference photo, or speak.
- **Read text in images** with on-device OCR.
- **Sort by itself** into folders and photo albums. It learns when you move something.
- **Hide sensitive items** behind a second private lock.
- **Ten studio tools:** Timeline, Visual search, Memory Replay, Personal AI Context, Vaults (separate spaces for clients), Reconstruct, Upcoming, Knowledge graph, Conversation and Inheritance.
- **Browser extension** in `capture/` that sends a chat excerpt and a picture of the current tab to your open vault. Load it as an unpacked extension.

## How your data is protected

- The vault is encrypted with AES-GCM. The key comes from your passphrase through PBKDF2-SHA-256 with 600,000 rounds.
- The local server listens only on `127.0.0.1`, so other devices on your network cannot reach it.
- Nothing leaves the computer unless you connect Google or cloud backup yourself.
- Cloud backups are encrypted before upload.

This has **not** had an independent security audit. Do not make it the only copy of anything important.

## Build it yourself

On Windows, in PowerShell:

```powershell
npm ci
./fetch-models.ps1
./fetch-voice.ps1
npm run build
npm start
```

The two fetch scripts download pinned MiniLM, CLIP and Whisper models from Hugging Face and check their checksums. Then open <http://127.0.0.1:4182>.

## Optional: your own Google and cloud backup

This project ships with no accounts or keys. To use these features, copy `.env.example` to `.env.local` and fill in your own values.

**Encrypted cloud backup (Supabase)**
1. Create a new Supabase project used only for this app.
2. Run `supabase/v3.sql` in its SQL editor. It creates a private bucket where each user reaches only their own folder.
3. Put the project URL and the *publishable* key in `.env.local`. Never use a secret or `service_role` key.
4. For Google sign-in, turn on the Google provider and add `http://127.0.0.1:4182/?backup=check` to the redirect URLs.
5. Build again. These two values are built into the app, so the ready-made download cannot use cloud backup.

A backup can be up to 49 MB.

**Gmail and Drive import (read only)**
1. In Google Cloud, enable the Gmail and Drive APIs and create a *Desktop app* OAuth client.
2. Save its JSON file outside this folder and set `BRAIN_GOOGLE_DESKTOP` to its path. On Windows you must set this variable.
3. Restart the app and use **Connections → Connect Gmail and Drive**.

## Tests

The tests use Brave at its default Windows path.

```powershell
npm start             # first window
node test.mjs         # second window
```

`test.mjs` is the main one. The other `test-*.mjs` files cover one area each. Google, Supabase and the store are simulated in them. Exceptions: `test-google.mjs` and `test-authorization.mjs` open real Google pages, and `test-speech.mjs` needs your own recording at `checks/mic.wav` that includes the word "London".

## Current limits

- Built and tested mainly on Windows with Brave.
- Android and iOS projects are included as source. They have not been fully tested on phones, and Google sign-in is off on iOS.
- The paid plans screen is a preview. No real store is connected.
- Deleting or editing a memory does not remove it from your other devices.
- Conversation is guided search. It is not a chatbot.

## Code map

| Path | What is there |
|---|---|
| `src/` | React app: vault, import, search, studio tools |
| `serve.mjs` | Local web server and helpers |
| `offline-google.mjs`, `google-bridge.mjs` | Google sign-in helpers |
| `upload-relay.mjs` | Sends encrypted backups after the tab closes |
| `capture/` | Browser extension |
| `supabase/v3.sql` | Storage rules for cloud backup |
| `android/`, `ios/` | Capacitor projects |

## Licence

[MIT](LICENSE). The bundled models, fonts and libraries keep their own licences.
