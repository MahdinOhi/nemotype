# Nemotype

A single-file, offline-first WYSIWYG notepad. Everything stays in your browser's `localStorage` — no server, no account, no data sent out.

## Run

Open `index.html` in a browser — `style.css` and `script.js` sit beside it. No install, no build, no dependencies.

## Features

- Rich-text WYSIWYG editor with a Notion-style `/` block menu (headings, lists, to-dos, quote, code, table, callout, date, time).
- Live Markdown shortcuts: `# …` / `## …` headings, `---` divider, `- ` / `* ` bullets, `1. ` numbered list, `- [ ] ` to-do, `> ` quote, `` ``` `` code block, plus inline `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``.
- Multiple documents with a 30-day trash, duplicate, restore, and a "today" document.
- Import `.txt` / `.md` / `.json`, export as `.md` / `.txt`, export all as a `.md` ZIP or `.json` backup.
- Share links that carry the text, including private links locked with a seed word.
- Themes: default, Rose Pine, Gruvbox, Dracula, Celestial, Palenight, Monokai — each has its own light and dark background/foreground colors; code blocks get theme-matched syntax highlighting. Default stays pure white in light mode and pure black in dark mode.
- `Ctrl+Z` undo / `Ctrl+Y` redo; `Ctrl+Shift+E` cycles themes; `Ctrl+P` → "Change theme…" opens a theme list inside the palette.
- Command palette on `Ctrl+P`; all commands have keyboard shortcuts — see `keys` in the app.
- `Ctrl` + mouse wheel resizes only the editor font; `Alt` + mouse wheel adjusts the editor line width up to the full window edge; `Ctrl++` / `Ctrl+-` zoom the whole interface. Scrollbars are hidden but all panes still scroll normally.
- `Ctrl+E` (or the top-right eye icon) toggles reader mode, which makes the page read-only with a wider reading margin; it always resets to edit mode on reload.

Fonts are loaded from Google Fonts; the app falls back to system fonts offline.
