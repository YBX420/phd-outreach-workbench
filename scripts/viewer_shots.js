// Viewer e2e (3 screenshots for visual inspection). Run:
//   cd <any tmp dir> && npm i puppeteer-core && node "viewer_shots.js"
// Needs /usr/bin/google-chrome. Resets nothing by itself — reset data/tracking.json to {} first
// if you want the disk-write-back assertions to start clean.
const puppeteer = require('puppeteer-core');
const { spawn } = require('child_process');
const ROOT = require('path').resolve(__dirname, '..');
const PORT = 8094;
const DIR = __dirname;

(async () => {
  const srv = spawn('python3', [`${ROOT}/scripts/serve_viewer.py`, String(PORT)]);
  await new Promise(r => setTimeout(r, 800));
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox'],
    protocolTimeout: 30000,
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 950 });
  console.log('goto');
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 500));
  console.log('shot list');
  await page.screenshot({ path: `${DIR}/shot_list.png` });
  console.log('open drawer');
  await page.click('.card');
  await new Promise(r => setTimeout(r, 400));
  console.log('shot drawer');
  await page.screenshot({ path: `${DIR}/shot_drawer.png` });
  console.log('table view');
  await page.evaluate(() => document.querySelector('#vtable').click());
  await new Promise(r => setTimeout(r, 400));
  console.log('shot table');
  await page.screenshot({ path: `${DIR}/shot_table.png` });
  await browser.close();
  srv.kill();
  console.log('done');
  process.exit(0);
})().catch(e => { console.error('FAIL at last logged step:', e.message); process.exit(1); });
