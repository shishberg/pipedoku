// Renders public/favicon.svg onto a solid cream square as public/apple-touch-icon.png (180x180).
// Run from apps/pipedoku: node scripts/apple-touch-icon.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const html = `<body style="margin:0;background:#fff1d6;display:grid;place-items:center;width:180px;height:180px"><div style="width:148px;height:148px">${svg.replace('<svg ', '<svg width="148" height="148" ')}</div></body>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
await page.setContent(html);
await page.screenshot({ path: new URL('../public/apple-touch-icon.png', import.meta.url).pathname });
await browser.close();
