import { createRequire } from 'node:module'; const { chromium } = createRequire('/usr/lib/node_modules/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('ERR', e.message));
for (const s of process.argv.slice(2)) { await p.goto('http://localhost:5173/dev/pose.html?set=' + s); await p.waitForFunction('window.done', null, { timeout: 60000 }); await p.screenshot({ path: `shots/pose-${s.replace(/\W/g, '_')}.png` }); } await b.close();
