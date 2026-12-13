# Kurdish receipt examples

On a Kurdish or Arabic receipt, the product code `13-HSS/DR-25` can print as `HSS/DR-25-13`, and the phone number
`+964 750 000 0000` can print with its groups backwards. The data is right. The printed paper is wrong.

This repository shows that bug, the fix, and a check that catches it. One fictional sale is printed in Badini
Kurdish, Sorani Kurdish, Arabic and English, on an 80 mm thermal roll and on A4, as HTML, PDF and PNG.

| Broken | Fixed |
|---|---|
| ![Badini thermal receipt with reversed codes, phone number and date](receipts/kmr-thermal-broken.png) | ![The same receipt with everything in the right order](receipts/kmr-thermal.png) |

The shop, customer, phone number, products, prices and exchange rate are all invented.
**The Kurdish wording is a draft. The author, a native speaker, has not read and approved it yet.**

## Run it

You need Node.js 22 or newer and Google Chrome or Chromium. There is nothing to install.

```
npm start
```

This writes every receipt into `receipts/` and then runs the checks. If Chrome is somewhere unusual, set
`CHROME_PATH` to its binary. Running it again may change a few bytes in the PDFs, because Chrome writes dates and
internal ids into them.

Tested on macOS 27 with Node.js 24.22.3 and Chrome 157. Not tested on Windows or Linux.

## What goes wrong

This is what the check reads from the broken Badini receipt, left to right:

| Written in the data | Printed | What it is |
|---|---|---|
| `13-HSS/DR-25` | `HSS/DR-25-13` | product code |
| `7045-BK` | `BK-7045` | product code |
| `000123-T1` | `T1-000123` | receipt number |
| `+964 750 000 0000` | `0000 000 750 964+` | phone |
| `2026-01-15` | `15-01-2026` | date |
| `1-13` | `13-1` | size range inside a product name |
| `-10,000` | `10,000-` | discount |
| `5%` | `%5` | percentage |

Two codes in the same sale, `100W-LED/IP66` and `3X2.5-CU/50M`, print correctly even in the broken version. That is
why this bug gets through testing: it depends on where the digits, letters and separators fall.

## Why, and the three fixes

**1. Direction.** Browsers follow the Unicode bidirectional algorithm. After an Arabic-script letter, digits are
treated as "Arabic numbers", and the `-`, `+`, `%` or space beside them can take the right-to-left direction of the
line. The pieces on each side then swap. Isolate every code, number, date and phone from the text around it:

```html
کۆد: <bdi dir="ltr">13-HSS/DR-25</bdi>
```

Fields are wrapped whole. Product names are free text, so `isolateRuns` in `receipt.mjs` finds the Latin and number
runs inside them.

**2. Numbers.** Dinar amounts have no decimals on these receipts and dollars have two. The broken version prints
`28,000.00`, the usual result of formatting every currency the same way. Amounts are stored as whole numbers (dinars
and cents), never as fractions.

**3. Font.** Kurdish needs letters that Arabic does not have, such as ڕ ڵ ێ ۆ ە. If the font lacks them, the browser
borrows each one from another font, or shows an empty box. In the broken version the joins between letters fall
apart. These receipts ship Vazirmatn, which has them all.

The broken version limits the same font to the Arabic alphabet with `unicode-range`, so it behaves like an
Arabic-only font. Which font the missing letters come from depends on your computer.

## Check your own font

```
npm run font -- path/to/font.ttf
```

It asks Chrome which font really drew each letter. Results for some fonts that come with macOS 27:

| Font | Missing |
|---|---|
| Baghdad | ڕ ڵ ێ ۆ ە |
| DecoType Naskh | ڵ ێ ۆ ە |
| Diwan Kufi | ڵ ێ ۆ ە ک ی |
| Farah, Muna, Sana | ڕ ڵ ێ ۆ ە ک ی |
| Kufi Standard GK, Nadeem | ێ ۆ ە |
| Arial, Tahoma, Times New Roman, Geeza Pro, Damascus | none |

Check the version you ship. Other versions of these fonts may differ.

## What the tests check

- Each code, price, date and phone number is measured letter by letter on the page and must read in the order written.
- Every letter on the page, and every font inside the PDF, must come from the shipped font.
- The content fits the paper width and the PDF has one page.
- The same check must fail on the broken receipts, with the results in the table above.

## Files

| File | What it is |
|---|---|
| `sale.json`, `strings.json` | The fictional sale and the wording in four languages |
| `receipt.mjs`, `receipt.css` | The receipt, with a `broken` switch |
| `render.mjs` | Writes the HTML, PDF and PNG files |
| `visual-order.mjs`, `receipt.test.mjs` | The checks |
| `check-font.mjs` | The font check |
| `chrome.mjs` | Controls headless Chrome without a library |

## Limits

- No real printer was used. The 80 mm layout leaves 4 mm at each side, but printers differ. Many thermal printers
  need Kurdish sent as an image, and the PNG files show what that image would be.
- Order is measured on the HTML page. For PDFs, the tests check the embedded font and the page count only. Copying or
  searching text inside the PDFs was not tested.
- `isolateRuns` follows a simple pattern. A name containing a spaced range such as `5 - 10` needs its own handling.
- Digits are Western (0123), by choice. Eastern Arabic digits are not shown.
- This is an example, not a billing library. It has no tax fields. Issues are welcome, but no support is promised.

## More

- [Kurdish and Arabic websites and apps: fonts, right-to-left layout and numbers](https://dilshad.digital/blog/kurdish-arabic-rtl-websites-apps)
- [POS and ERP development](https://dilshad.digital/services/pos-erp-development)

## Licence

Code: MIT, see `LICENSE`. Font: Vazirmatn 33.003, copyright The Vazirmatn Project Authors, SIL Open Font License 1.1,
see `fonts/OFL.txt`.
