# Tripcut

Link a short video you love and rebuild its edit from your own travel clips. Runs in the browser: clips are analysed and rendered on the device.

- `engine.js` watches clips and reference videos (cuts, beat, motion, colour, word position), plans the edit, renders a 1080 x 1920 MP4
- `app.js` is the interface, link import and Claude helpers
- `scenes.js` paints the sample trip
- `lib/` holds Mediabunny and its AAC encoder (MPL-2.0; the encoder includes FFmpeg, LGPL-2.1+) and the Overpass font (OFL)

Run locally with `python3 -m http.server` in this folder. Pasting links needs the published claude.ai version with the AI Producer by OpusClip and Higgsfield connectors; picking a saved video works anywhere.
