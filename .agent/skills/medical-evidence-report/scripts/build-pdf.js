#!/usr/bin/env node
/**
 * Print a self-contained HTML report to A4 PDF using Chrome/Chromium DevTools Protocol (CDP).
 * Zero npm dependencies; requires Node.js 22+ (built-in WebSocket & fetch) and Chrome/Chromium.
 *
 * Usage:
 *   node scripts/build-pdf.js report.html output.pdf [--chrome /path/to/chrome]
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const args = process.argv.slice(2);
let chromeOverride = null;
const positional = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--chrome' && i + 1 < args.length) {
    chromeOverride = args[++i];
  } else {
    positional.push(args[i]);
  }
}

if (positional.length < 2) {
  console.error('Usage: node build-pdf.js <input.html> <output.pdf> [--chrome <path>]');
  process.exit(1);
}

const inputHtml = path.resolve(positional[0]);
const outputPdf = path.resolve(positional[1]);

if (!fs.existsSync(inputHtml)) {
  console.error(`Error: Input file not found: ${inputHtml}`);
  process.exit(1);
}

function findChrome() {
  const candidates = [
    chromeOverride,
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  console.error('Error: Chrome/Chromium not found. Pass --chrome /path/to/chrome');
  process.exit(1);
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function waitForDevTools(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for Chrome DevTools Protocol');
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();

    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        on(event, fn) {
          if (!listeners.has(event)) listeners.set(event, []);
          listeners.get(event).push(fn);
        },
        close() {
          ws.close();
        },
      });
    });

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    });

    ws.addEventListener('error', reject);
  });
}

(async () => {
  const chromePath = findChrome();
  const port = 9222 + Math.floor(Math.random() * 1000);
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      `--remote-debugging-port=${port}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    const wsUrl = await waitForDevTools(port);
    const cdp = await createCdpClient(wsUrl);

    await cdp.send('Page.enable');
    const loaded = new Promise((resolve) => cdp.on('Page.loadEventFired', resolve));
    await cdp.send('Page.navigate', { url: `file://${inputHtml}` });
    await loaded;
    await new Promise((r) => setTimeout(r, 400));

    const { data } = await cdp.send('Page.printToPDF', {
      printBackground: true,
      preferCSSPageSize: true,
      paperWidth: 8.27,
      paperHeight: 11.69,
      marginTop: 0.55,
      marginBottom: 0.65,
      marginLeft: 0.55,
      marginRight: 0.55,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate:
        '<div style="width:100%;font-size:8px;color:#6b7280;font-family:sans-serif;padding:0 16mm;display:flex;justify-content:space-between;">' +
        '<span>宜康中醫診所｜臨床醫學實證報告</span>' +
        '<span>第 <span class="pageNumber"></span> 頁／共 <span class="totalPages"></span> 頁</span>' +
        '</div>',
    });

    fs.mkdirSync(path.dirname(outputPdf), { recursive: true });
    fs.writeFileSync(outputPdf, Buffer.from(data, 'base64'));
    console.log(`PDF written to ${outputPdf} (${fs.statSync(outputPdf).size} bytes)`);
    cdp.close();
  } finally {
    chrome.kill('SIGTERM');
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
