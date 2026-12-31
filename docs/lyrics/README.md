# Now Listening for iPhone

Full-screen moving lyrics on black, with an edge glow coloured from the album cover. Plain static files, no build step.

- `engine.js`: lyric timing, word layout and drawing, glow shader. Every frame depends only on song time.
- `app.js`: search, lyric lookup, sync controls, Shortcuts link (`?song=Title|Artist`).
- `icons.js`: word icons (Phosphor, MIT) and the words that trigger them.

Lyrics come from LRCLIB; song search and covers from Deezer, with iTunes as backup. Nothing is sent anywhere else.
Recent songs stay in the phone's browser storage.

Run locally: `python3 -m http.server` in this folder.

Live at https://henrygelfman-wq.github.io/now-listening/lyrics/
