// The small part of the Chrome DevTools Protocol these scripts need, so there is nothing to install.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

export async function openChrome() {
  const binary = CANDIDATES.find((path) => path && existsSync(path));
  if (!binary) throw new Error('Chrome not found. Set CHROME_PATH to a Chrome or Chromium binary.');
  const profile = mkdtempSync(join(tmpdir(), 'receipts-'));
  const chrome = spawn(binary, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });

  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    chrome.stderr.on('data', (data) => {
      log += data;
      const match = log.match(/DevTools listening on (ws:\S+)/);
      if (match) resolve(match[1]);
    });
    chrome.once('error', reject);
    chrome.once('exit', () => reject(new Error(`Chrome did not start:\n${log}`)));
  });
  const { host } = new URL(endpoint);
  const page = (await (await fetch(`http://${host}/json/list`)).json()).find((target) => target.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let lastId = 0;
  const waiting = new Map();
  const events = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method) return events.get(message.method)?.();
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
  for (const domain of ['Page', 'DOM', 'CSS']) await send(`${domain}.enable`);

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };

  return {
    send,
    evaluate,
    async goto(url) {
      const loaded = new Promise((resolve) => events.set('Page.loadEventFired', resolve));
      await send('Page.navigate', { url: String(url) });
      await loaded;
      await evaluate('document.fonts.ready.then(() => true)');
    },
    // Which fonts really drew the text, as Chrome reports it. A missing letter shows up as a second font.
    async fontsUsed(selector = 'body') {
      const { root } = await send('DOM.getDocument');
      const { nodeIds } = await send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: `${selector}, ${selector} *` });
      const glyphs = {};
      for (const nodeId of nodeIds) {
        const { fonts } = await send('CSS.getPlatformFontsForNode', { nodeId });
        for (const f of fonts) {
          const key = f.isCustomFont ? `shipped: ${f.familyName}` : `fallback: ${f.familyName}`;
          glyphs[key] = (glyphs[key] ?? 0) + f.glyphCount;
        }
      }
      return glyphs;
    },
    async close() {
      const exited = new Promise((resolve) => chrome.once('exit', resolve));
      send('Browser.close').catch(() => {});
      await exited;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
