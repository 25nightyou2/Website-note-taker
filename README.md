# Website Note Taker

A Chrome extension that lets you highlight text on any webpage, attach notes, ask AI questions, and export your research.

## Features

- **Highlight & annotate** — select any text on a page and attach a note
- **AI summaries** — ask Claude AI to summarize or explain highlighted content
- **Themes** — 6 visual themes (Lavender, Honey, Mint, Rose, Cyber, Pencil)
- **Opacity controls** — adjust annotation and connector line opacity
- **Export** — export all notes from a page
- **Persistent** — notes are saved locally in your browser

## Setup

1. Clone this repo
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build the extension:
   ```bash
   npm run build
   ```
4. Load in Chrome:
   - Go to `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked** → select the `dist/` folder

## Configuration

Open the extension options page to:
- Enter your **Anthropic API key** (required for AI features)
- Choose a theme
- Adjust annotation opacity

## Tech Stack

- TypeScript + esbuild
- Chrome Extension Manifest V3
- Shadow DOM for CSS isolation
- Anthropic Claude API
