import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4'
};

const root = process.cwd();
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl']
});

const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (err) => errors.push(`PageError: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`ConsoleError: ${msg.text()}`);
  });

  // Stub external network requests (tiles/weather/soundfonts) so CI runs 100% offline & deterministic
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(baseUrl) || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  const enterBtn = page.locator('#welcomeEnterBtn'); if (await enterBtn.isVisible()) await enterBtn.click();
  await page.waitForTimeout(400);

  const canvasInfo = await page.evaluate(() => {
    const c = document.getElementById('glCanvas');
    return c ? { w: c.width, h: c.height } : null;
  });

  if (!canvasInfo || canvasInfo.w === 0 || canvasInfo.h === 0) {
    throw new Error(`WebGL canvas failed to size properly: ${JSON.stringify(canvasInfo)}`);
  }
  if (errors.length > 0) {
    throw new Error(`Browser console/page errors detected:\n${errors.join('\n')}`);
  }
  console.log(`Playwright WebGL smoke test passed (${canvasInfo.w}x${canvasInfo.h}, 0 errors)`);
} finally {
  await browser.close();
  server.close();
}
