// Usage: npm run font -- path/to/font.ttf [more fonts]. Lists the Kurdish letters a font cannot draw.
import { readFileSync } from 'node:fs';
import { openChrome } from './chrome.mjs';

const LETTERS = [...'ڕڵێۆەگپچژڤکی'];
const files = process.argv.slice(2);
if (!files.length) files.push('fonts/Vazirmatn-Regular.ttf', 'fonts/Vazirmatn-Bold.ttf');

const chrome = await openChrome();
let failed = false;
try {
  for (const file of files) {
    await chrome.goto('about:blank');
    await chrome.evaluate(`(async () => {
      const bytes = Uint8Array.from(atob('${readFileSync(file).toString('base64')}'), (c) => c.charCodeAt(0));
      document.fonts.add(await new FontFace('Candidate', bytes).load());
      document.body.innerHTML = ${JSON.stringify(LETTERS.map((l, i) => `<p id="l${i}" style="font-family:Candidate">${l}</p>`).join(''))};
    })()`);
    const missing = [];
    for (const [i, letter] of LETTERS.entries()) {
      const fonts = Object.keys(await chrome.fontsUsed(`#l${i}`));
      if (fonts.some((name) => name.startsWith('fallback'))) missing.push(letter);
    }
    failed ||= missing.length > 0;
    console.log(`${missing.length ? `MISSING ${missing.join(' ')}` : 'ok'}\t${file}`);
  }
} finally {
  await chrome.close();
}
process.exitCode = failed ? 1 : 0;
