// Writes receipts/<language>-<size>.html, .pdf and .png, plus the broken versions.
import { mkdirSync, writeFileSync } from 'node:fs';
import { openChrome } from './chrome.mjs';
import { receiptHtml, strings } from './receipt.mjs';

const MM = 96 / 25.4; // CSS pixels per millimetre
const out = new URL('receipts/', import.meta.url);
mkdirSync(out, { recursive: true });

const jobs = Object.keys(strings).flatMap((lang) => ['thermal', 'a4'].flatMap((size) =>
  [false, true].filter((broken) => !broken || strings[lang].dir === 'rtl').map((broken) => ({ lang, size, broken }))));

const chrome = await openChrome();
try {
  for (const { lang, size, broken } of jobs) {
    const name = `${lang}-${size}${broken ? '-broken' : ''}`;
    writeFileSync(new URL(`${name}.html`, out), receiptHtml(lang, size, { broken }));

    const widthMm = size === 'a4' ? 210 : 80;
    const viewport = { width: Math.ceil(widthMm * MM), height: 100, deviceScaleFactor: 2, mobile: false };
    await chrome.send('Emulation.setDeviceMetricsOverride', viewport);
    await chrome.goto(new URL(`${name}.html`, out));
    const height = Math.ceil(await chrome.evaluate('document.body.getBoundingClientRect().height'));

    await chrome.send('Emulation.setDeviceMetricsOverride', { ...viewport, height });
    const png = await chrome.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(new URL(`${name}.png`, out), png.data, 'base64');

    const pdf = await chrome.send('Page.printToPDF', {
      paperWidth: widthMm / 25.4,
      paperHeight: size === 'a4' ? 297 / 25.4 : (height + 2) / 96, // a roll is as long as the receipt
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, printBackground: true,
    });
    writeFileSync(new URL(`${name}.pdf`, out), pdf.data, 'base64');
    console.log(`receipts/${name}  .html .pdf .png`);
  }
} finally {
  await chrome.close();
}
