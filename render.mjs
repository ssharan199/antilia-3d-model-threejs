/* Render the Antilia reel to a frame sequence.
 *
 *   node render.mjs               full render -> frames/
 *   node render.mjs --probe 0,5,12,21,26,29,33,36,38   single frames -> probe/
 *
 * Uses the installed Chrome (headful, so WebGL runs on the real GPU) and
 * steps window.FILM.renderFrame(i) one frame at a time, so output is
 * independent of wall-clock speed.
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';

// Override from the environment when reusing this in another project:
//   CHROME_PATH  path to a Chrome/Edge binary
//   FILM_URL     page exposing window.FILM
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = process.env.FILM_URL || 'http://localhost:8765/film.html';
const W = 1080, H = 1920;   // 9:16

const probeArg = argv.includes('--probe') ? argv[argv.indexOf('--probe') + 1] : null;
const outDir = probeArg ? 'probe' : 'frames';

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: false,
  protocolTimeout: 180000,
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  args: [
    `--window-size=${W},${H}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--disable-infobars',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-features=CalculateNativeWinOcclusion',
  ],
});

const page = await browser.newPage();
page.on('pageerror', e => console.error('PAGE ERROR:', e.message));
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
await page.goto(URL, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.FILM && window.FILM.ready', { timeout: 60000 });

const { FPS, totalFrames } = await page.evaluate(() => ({
  FPS: window.FILM.FPS, totalFrames: window.FILM.totalFrames,
}));
console.log(`film ready: ${totalFrames} frames @ ${FPS}fps`);

// The page composites the 3d frame and the reel furniture into one canvas and
// hands back a JPEG data URL. page.screenshot() was the original approach but it
// routes through Chrome's compositor, which throttles hard once the window is no
// longer foreground — throughput collapsed from ~2 fps to ~1 frame per 40s.
const shoot = async (i, name) => {
  const dataUrl = await page.evaluate(n => window.FILM.exportFrame(n), i);
  writeFileSync(`${outDir}/${name}`, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
};

if (probeArg) {
  // step from 0 so accumulated motion (snow, ripples, rotors) matches a real render
  const stops = probeArg.split(',').map(Number).map(s => Math.round(s * FPS));
  const maxF = Math.max(...stops);
  for (let i = 0; i <= maxF; i++) {
    if (stops.includes(i)) {
      await shoot(i, `t${(i / FPS).toFixed(1)}s.jpg`);
      console.log(`probe t=${(i / FPS).toFixed(1)}s`);
    } else {
      await page.evaluate(n => window.FILM.renderFrame(n), i);
    }
  }
} else {
  const t0 = Date.now();
  for (let i = 0; i < totalFrames; i++) {
    await shoot(i, `f${String(i).padStart(5, '0')}.jpg`);
    if (i % 60 === 0 || i === totalFrames - 1) {
      const pct = ((i + 1) / totalFrames * 100).toFixed(1);
      const el = (Date.now() - t0) / 1000;
      const eta = el / (i + 1) * (totalFrames - i - 1);
      console.log(`${pct}%  frame ${i + 1}/${totalFrames}  elapsed ${el.toFixed(0)}s  eta ${eta.toFixed(0)}s`);
    }
  }
}

await browser.close();
console.log('done ->', outDir);
