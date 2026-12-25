// node scripts/shot.mjs <path> <out> [w] [h]: screenshot a dev page
import { createRequire } from 'node:module'; const { chromium } = createRequire('/usr/lib/node_modules/')('playwright');
const [,, url, out, w = 1240, h = 480] = process.argv; const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/' + url); await p.waitForFunction('window.done', null, { timeout: 90000 }); await p.screenshot({ path: out }); await b.close();
