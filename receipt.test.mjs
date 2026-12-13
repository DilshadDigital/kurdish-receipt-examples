import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { openChrome } from './chrome.mjs';
import { mustReadLeftToRight, sale, strings, totals } from './receipt.mjs';
import { visualOrder, wrong } from './visual-order.mjs';

const file = (name) => new URL(`receipts/${name}`, import.meta.url);
assert.ok(existsSync(file('en-a4.html')), 'Run `npm start` (or `npm run render`) first.');

let chrome;
before(async () => { chrome = await openChrome(); });
after(() => chrome?.close());

const inspect = async (name, lang) => {
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: name.includes('a4') ? 794 : 303, height: 1200, deviceScaleFactor: 1, mobile: false });
  await chrome.goto(file(`${name}.html`));
  return {
    order: await chrome.evaluate(`(${visualOrder})(${JSON.stringify(mustReadLeftToRight(lang))})`),
    fonts: await chrome.fontsUsed(),
    overflow: await chrome.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth'),
  };
};
const fallbacks = (fonts) => Object.keys(fonts).filter((name) => name.startsWith('fallback'));
const otherPdfFonts = (pdf) => {
  const fonts = [...pdf.matchAll(/\/BaseFont \/([\w+-]+)/g)].map((m) => m[1]);
  assert.ok(fonts.length, 'the PDF has no embedded font');
  return fonts.filter((name) => !name.includes('Vazirmatn'));
};

test('the sale adds up', () => {
  assert.deepEqual(totals(sale), { subtotal: 200000, discount: 10000, total: 190000, due: 55000 });
});

test('the Kurdish receipts use every extra Kurdish letter', () => {
  const text = JSON.stringify([strings.kmr, strings.ckb]);
  for (const letter of 'ڕڵێۆەگپچژڤ') assert.ok(text.includes(letter), letter);
});

for (const lang of Object.keys(strings)) {
  for (const size of ['thermal', 'a4']) {
    const name = `${lang}-${size}`;

    test(`${name}: codes, prices and phone read in order, one font, one page`, async () => {
      const { order, fonts, overflow } = await inspect(name, lang);
      assert.deepEqual(wrong(order), []);
      assert.deepEqual(fallbacks(fonts), [], 'every glyph must come from the shipped font');
      assert.ok(Object.keys(fonts).length > 0);
      assert.ok(overflow <= 0, `content is ${overflow}px wider than the paper`);
      const pdf = readFileSync(file(`${name}.pdf`), 'latin1');
      assert.equal(pdf.match(/\/Type \/Page\b/g)?.length, 1);
      assert.deepEqual(otherPdfFonts(pdf), [], 'the PDF must embed only the shipped font');
    });

    if (strings[lang].dir === 'rtl') {
      test(`${name}-broken: the same check catches the bug`, async () => {
        const { order, fonts } = await inspect(`${name}-broken`, lang);
        const seen = Object.fromEntries(wrong(order).map((r) => [r.string, r.seen[0]]));
        if (process.env.SHOW) console.log(name, seen, fonts);
        assert.equal(seen['13-HSS/DR-25'], 'HSS/DR-25-13');
        assert.equal(seen['1-13'], '13-1');
        assert.equal(seen['-10,000'], '10,000-');
        assert.equal(seen['+964 750 000 0000'], '0000000750964+');
        if (lang !== 'ar') {
          assert.ok(fallbacks(fonts).length, 'Kurdish letters should fall back to another font');
          assert.ok(otherPdfFonts(readFileSync(file(`${name}-broken.pdf`), 'latin1')).length);
        }
      });
    }
  }
}
