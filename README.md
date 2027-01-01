# SUDHIT Browser

A minimal Electron desktop browser with a built-in manual AI copy/paste workspace. The browser is the product; AI helpers stay out of the way.

## v1 preview

- Browser tabs with back, forward, reload, address/search bar and new/close tab controls.
- Quick-open shortcuts for ChatGPT, Claude, Grok and Gemini.
- Built-in prompt and response panel with one-click copy controls.
- Normal manual workflow: write a prompt, copy it into an AI website, then paste the response back.
- No provider API keys, AI automation or account credentials are required.
- Browser profile storage is kept locally by Electron partitions.

## Run on Windows

Requires Node.js 22:
```bash
npm install
npm start
``

Build a Windows installer:
```bash
npm run dist:win
``

## Important notes

This is an early v1 preview. The embedded browser and tab interactions need a real Windows smoke test. Website sign-in and any verification are completed manually by the user. Use websites and accounts you are eligible and authorized to use, and follow their terms. Do not store passwords, session cookies or API keys in the repository.

The current AI panel is deliberately manual: it does not scrape, submit prompts to, or automatically collect answers from AI websites.
