// Viewer e2e (~50 assertions, written against the bundled sample data). Run:
//   npm i puppeteer-core && node scripts/viewer_e2e.js
// Needs Chrome at /usr/bin/google-chrome (edit executablePath otherwise).
// Reset data/tracking.json to {} first — the suite writes real tracking entries.
const puppeteer = require('puppeteer-core');
const { spawn } = require('child_process');
const fs = require('fs');

const ROOT = require('path').resolve(__dirname, '..');
const PORT = 8123;
let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✅', name); }
  else { fail++; console.log('  ❌', name, extra); }
}

(async () => {
  // start the write-back server
  const srv = spawn('python3', [`${ROOT}/scripts/serve_viewer.py`, String(PORT)]);
  srv.on('exit', c => { if (c) { console.error(`server exited ${c} — port in use? kill zombies: pkill -f serve_viewer`); process.exit(2); } });
  process.on('exit', () => { try { srv.kill(); } catch (e) {} });
  await new Promise(r => setTimeout(r, 800));

  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--window-size=1600,950'],
    protocolTimeout: 60000,
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 950 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('--- 1. load via server (write-back mode) ---');
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));
  ok('page loads, cards render', await page.$$eval('.card', c => c.length) >= 5);
  ok('default dataset = first in TAB_ORDER', await page.$eval('.dstab.active', e => e.textContent.includes('示例名单')));
  ok('empty FOCUS_REGIONS shows everything', await page.$eval('#count', e => {
    const [a, b] = e.textContent.split('/').map(s => parseInt(s.trim())); return a === b;
  }));
  ok('server sync dot on', await page.$eval('#sync', e => e.classList.contains('on')));

  console.log('--- 2. review drawer + keyboard nav ---');
  await page.click('.card');
  await new Promise(r => setTimeout(r, 250));
  ok('drawer opens', await page.$eval('#drawer', e => e.classList.contains('open')));
  const name1 = await page.$eval('#dname', e => e.textContent);
  ok('drawer has PI name', !!name1);
  ok('drawer has 套磁跟踪 section', await page.$eval('#dbody', e => e.textContent.includes('套磁跟踪')));
  await page.keyboard.press('j');
  await new Promise(r => setTimeout(r, 200));
  const name2 = await page.$eval('#dname', e => e.textContent);
  ok('j advances to next PI', name2 !== name1, `${name1} -> ${name2}`);
  await page.keyboard.press('k');
  await new Promise(r => setTimeout(r, 200));
  ok('k goes back', await page.$eval('#dname', e => e.textContent) === name1);
  ok('position indicator shows 1 / N', (await page.$eval('#dpos', e => e.textContent)).startsWith('1 /'));

  console.log('--- 3. stars via keyboard + click ---');
  await page.keyboard.press('4');
  await new Promise(r => setTimeout(r, 300));
  ok('press 4 sets favStars=4 in drawer', await page.$eval('#dbody .stars', e => e.querySelectorAll('.star.on').length === 4));
  ok('card in list shows 4 stars too', await page.$eval('.card.sel .stars', e => e.querySelectorAll('.star.on').length === 4));
  // toggle off by pressing same
  await page.keyboard.press('4');
  await new Promise(r => setTimeout(r, 300));
  ok('press 4 again clears', await page.$eval('#dbody .stars', e => e.querySelectorAll('.star.on').length === 0));
  await page.keyboard.press('3'); // leave a rating for persistence test
  await new Promise(r => setTimeout(r, 300));

  console.log('--- 4. outreach status + note ---');
  await page.evaluate(() => { [...document.querySelectorAll('.statusrow button')].find(b => b.textContent === '已发').click(); });
  await new Promise(r => setTimeout(r, 300));
  ok('status 已发 set (button active)', await page.evaluate(() =>
    [...document.querySelectorAll('.statusrow button')].find(b => b.textContent === '已发').classList.contains('active')));
  ok('card shows 已发 badge', await page.$eval('.card.sel', e => e.textContent.includes('已发')));
  await page.type('#dnote', 'test note 测试');
  await new Promise(r => setTimeout(r, 900)); // debounce 400 + server 500
  ok('status facet appears in sidebar', await page.evaluate(() =>
    [...document.querySelectorAll('.facet summary span')].some(s => s.textContent === '套磁状态')));

  console.log('--- 5. disk write-back ---');
  await new Promise(r => setTimeout(r, 800));
  const track = JSON.parse(fs.readFileSync(`${ROOT}/data/tracking.json`, 'utf8'));
  const entry = Object.values(track)[0] || {};
  ok('tracking.json written to disk', Object.keys(track).length === 1);
  ok('  contains favStars=3', entry.favStars === 3, JSON.stringify(entry));
  ok('  contains status=sent', entry.status === 'sent');
  ok('  contains note', (entry.note || '').includes('test note'));

  console.log('--- 6. filters + search ---');
  await page.keyboard.press('Escape'); // blur note field
  await page.keyboard.press('Escape'); // close drawer
  await new Promise(r => setTimeout(r, 200));
  ok('Esc closes drawer', await page.$eval('#drawer', e => !e.classList.contains('open')));
  await page.type('#q', 'ETH');
  await new Promise(r => setTimeout(r, 300));
  const c1 = await page.$eval('#count', e => parseInt(e.textContent));
  ok('search filters rows', c1 > 0 && c1 < 6, `count=${c1}`);
  await page.click('#clear');
  await new Promise(r => setTimeout(r, 200));
  ok('clear restores full count', await page.$eval('#count', e => {
    const [a, b] = e.textContent.split('/').map(s => parseInt(s.trim())); return a === b;
  }));

  console.log('--- 7. table view + column picker ---');
  await page.click('#vtable');
  await new Promise(r => setTimeout(r, 300));
  const nCols = await page.$$eval('#thead th', t => t.length);
  ok('table shows curated columns (<15, not 26+)', nCols > 5 && nCols < 15, `cols=${nCols}`);
  ok('headers use Chinese labels', await page.$$eval('#thead th', t => t.some(x => x.textContent.includes('导师'))));
  await page.click('#colbtn');
  ok('column picker opens', await page.$eval('#colpick', e => e.classList.contains('open')));
  // toggle a column off
  const before = await page.$$eval('#thead th', t => t.length);
  await page.evaluate(() => { document.querySelector('#colpick label input:checked').click(); });
  await new Promise(r => setTimeout(r, 200));
  ok('unchecking removes a column', await page.$$eval('#thead th', t => t.length) === before - 1);
  // text-selection guard still present in row click handler path
  ok('selection guard present in source', fs.readFileSync(`${ROOT}/phd_viewer.html`, 'utf8').includes("window.getSelection().toString())return"));

  console.log('--- 8. dataset switch + schools view ---');
  await page.evaluate(() => { [...document.querySelectorAll('.dstab')].find(b => b.textContent.includes('学校参考表')).click(); });
  await new Promise(r => setTimeout(r, 300));
  ok('schools dataset renders', await page.$eval('#count', e => parseInt(e.textContent.split('/')[1]) === 3));
  await page.evaluate(() => { [...document.querySelectorAll('.dstab')].find(b => b.textContent.includes('示例名单')).click(); });
  await new Promise(r => setTimeout(r, 300));
  ok('switching back renders 6 advisors', await page.$eval('#count', e => parseInt(e.textContent.split('/')[1]) === 6));

  console.log('--- 9. rating visible across datasets (same PI identity) ---');
  // the PI we rated is in master; check it also shows in wave1 if present — just verify tracking applied on this ds without errors
  ok('no JS errors so far', errors.length === 0, errors.slice(0, 3).join(' | '));

  console.log('--- 10. school blocklist + lab link ---');
  await page.click('#vlist'); // section 7 left us in table view; cards live in list view
  await new Promise(r => setTimeout(r, 300));
  // still on wave1: PI cards should show a lab homepage link
  ok('PI cards show 主页 link', await page.$$eval('.card .right a', a => a.some(x => x.textContent.includes('主页'))));
  // block ETH Zurich from the schools reference table
  await page.evaluate(() => { [...document.querySelectorAll('.dstab')].find(b => b.textContent.includes('学校参考表')).click(); });
  await new Promise(r => setTimeout(r, 300));
  await page.type('#q', 'ETH Zurich');
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => document.querySelector('.card .blockbtn').click());
  await new Promise(r => setTimeout(r, 400));
  ok('blocked school disappears immediately', await page.$$eval('.card', c => c.length) === 0);
  ok('toolbar shows 🚫 1', await page.$eval('#blockedbtn', b => b.textContent.trim().startsWith('🚫 1')));
  ok('示例名单 tab count drops (ETH has 2 PIs)', await page.evaluate(() =>
    parseInt([...document.querySelectorAll('.dstab')].find(b => b.textContent.includes('示例名单')).querySelector('small').textContent) === 4));
  await page.click('#blockedbtn'); // reveal blocked
  await new Promise(r => setTimeout(r, 300));
  ok('🚫 toggle reveals it dimmed with 恢复 button', await page.$eval('.card.blocked .blockbtn', b => b.textContent.includes('恢复')));
  await page.click('#blockedbtn'); // hide again
  // PI datasets hide that school's PIs
  await page.click('#clear');
  await page.evaluate(() => { [...document.querySelectorAll('.dstab')].find(b => b.textContent.includes('示例名单')).click(); });
  await new Promise(r => setTimeout(r, 400));
  await page.click('#clear'); // drop region focus so counts are whole-dataset
  await new Promise(r => setTimeout(r, 300));
  const cAfter = await page.$eval('#count', e => parseInt(e.textContent));
  ok('advisor list hides blocked-school PIs', cAfter === 4, `count=${cAfter}`);
  await page.click('#blockedbtn'); // show blocked temporarily
  await new Promise(r => setTimeout(r, 300));
  ok('🚫 toggle shows them again', await page.$eval('#count', e => parseInt(e.textContent) === 6));
  await page.click('#blockedbtn');
  // persisted to disk via server
  await new Promise(r => setTimeout(r, 800));
  const track2 = JSON.parse(fs.readFileSync(`${ROOT}/data/tracking.json`, 'utf8'));
  const blockedKeys = Object.keys(track2).filter(k => k.startsWith('school::') && track2[k].blocked);
  ok('school:: entry written to tracking.json', blockedKeys.length === 1, blockedKeys.join(','));
  // unblock from a PI drawer (drawer has 屏蔽此校 button)
  await page.type('#q', 'ETH Zurich');
  await page.click('#blockedbtn');
  await new Promise(r => setTimeout(r, 300));
  await page.click('.card');
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => document.querySelector('#dblock').click());
  await new Promise(r => setTimeout(r, 800));
  ok('drawer un-block clears it', await page.$eval('#blockedbtn', b => b.textContent.trim().startsWith('🚫 0')));
  const track3 = JSON.parse(fs.readFileSync(`${ROOT}/data/tracking.json`, 'utf8'));
  ok('tombstone blocked:false persisted (not deleted)', Object.keys(track3).some(k => k.startsWith('school::') && track3[k].blocked === false));
  await page.keyboard.press('Escape');
  await page.click('#blockedbtn');
  await page.click('#clear');
  await new Promise(r => setTimeout(r, 200));

  console.log('--- 11. per-PI hide + 职位不开放 status ---');
  // on master, list view, filters cleared, showBlocked off (end of section 10)
  const cBefore = await page.$eval('#count', e => parseInt(e.textContent));
  const hiddenName = await page.$eval('.card .who b', b => b.textContent);
  await page.evaluate(() => document.querySelector('.card .hidebtn').click());
  await new Promise(r => setTimeout(r, 400));
  ok('hide button removes the card', await page.$eval('.card .who b', b => b.textContent) !== hiddenName);
  ok('count drops by 1', await page.$eval('#count', e => parseInt(e.textContent)) === cBefore - 1);
  ok('toolbar shows 1人 hidden', await page.$eval('#blockedbtn', b => b.textContent.includes('1人')));
  await page.click('#blockedbtn'); // reveal
  await new Promise(r => setTimeout(r, 300));
  ok('reveal shows hidden card dimmed with 恢复', await page.$$eval('.card.blocked .hidebtn', b => b.some(x => x.textContent.includes('恢复'))));
  await page.evaluate(() => { [...document.querySelectorAll('.card.blocked .hidebtn')].find(x => x.textContent.includes('恢复')).click(); });
  await new Promise(r => setTimeout(r, 600));
  ok('un-hide restores (0人 gone from label)', await page.$eval('#blockedbtn', b => !b.textContent.includes('人')));
  await page.click('#blockedbtn'); // showBlocked off again
  await new Promise(r => setTimeout(r, 200));
  // 职位不开放 status exists in drawer and persists
  await page.click('.card');
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => { [...document.querySelectorAll('.statusrow button')].find(b => b.textContent === '职位不开放').click(); });
  await new Promise(r => setTimeout(r, 400));
  ok('职位不开放 set in drawer', await page.evaluate(() =>
    [...document.querySelectorAll('.statusrow button')].find(b => b.textContent === '职位不开放').classList.contains('active')));
  ok('card shows 职位不开放 badge', await page.$eval('.card.sel', e => e.textContent.includes('职位不开放')));
  await new Promise(r => setTimeout(r, 700));
  const track4 = JSON.parse(fs.readFileSync(`${ROOT}/data/tracking.json`, 'utf8'));
  ok('status noopen persisted to disk', Object.values(track4).some(v => v.status === 'noopen'));
  await page.keyboard.press('Escape');

  console.log('--- 12. CSV import button (server mode: persist + rebuild + reload) ---');
  const importCsv = `${require('os').tmpdir()}/e2e_import_probe.csv`;
  fs.writeFileSync(importCsv, 'institution,advisor,region,email\nTest University,"Zed Probe, Professor",Europe,zed@example.edu\n');
  const fileInput = await page.$('#csvfile');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }),
    fileInput.uploadFile(importCsv),
  ]);
  await new Promise(r => setTimeout(r, 600));
  ok('imported csv appears as a tab', await page.evaluate(() =>
    [...document.querySelectorAll('.dstab')].some(b => b.title === 'e2e_import_probe.csv')));
  ok('csv saved into data/', fs.existsSync(`${ROOT}/data/e2e_import_probe.csv`));
  ok('rebuilt viewer embeds it', fs.readFileSync(`${ROOT}/phd_viewer.html`, 'utf8').includes('e2e_import_probe.csv'));
  // cleanup: drop the probe and rebuild so the repo is left untouched
  fs.unlinkSync(`${ROOT}/data/e2e_import_probe.csv`);
  require('child_process').execSync(`python3 "${ROOT}/scripts/build_viewer.py"`);

  console.log('--- 13. file:// fallback (double-click mode) ---');
  const page2 = await browser.newPage();
  await page2.goto(`file://${ROOT.replace(/ /g, '%20')}/phd_viewer.html`, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));
  ok('file:// loads cards', await page2.$$eval('.card', c => c.length) >= 5);
  ok('file:// sync dot off (localStorage only)', await page2.$eval('#sync', e => !e.classList.contains('on')));

  await browser.close();
  srv.kill();
  console.log(`\n=== ${pass} passed, ${fail} failed ===`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
