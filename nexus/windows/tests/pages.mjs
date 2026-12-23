import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const cap = Number(process.env.CAP || '1');
const expectedDims = cap === 2 ? [960, 540] : [640, 360];

const browser = await chromium.launch({
 headless: true,
 args: ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-dawn-features=allow_unsafe_apis', '--disable-dev-shm-usage']
});
const context = await browser.newContext({viewport: {width: 1024, height: 800}});
const p = await context.newPage();
p.on('console', m => {
 const t = m.text();
 if (m.type() === 'error' || t.startsWith('WINE') || (m.type() === 'warning' && !t.includes('[mesa-gl]')))
  console.log('WARN', t.slice(0, 220));
});
p.on('pageerror', e => console.error(String(e).slice(0, 300)));
let counts = {};
p.on('response', r => { counts[r.status()] = (counts[r.status()] || 0) + 1; });
const status = () => p.locator('#status').textContent();

try {
 await p.addInitScript(cap => {
  if (self === top) return;
  Object.defineProperty(window, 'startSession', {
   configurable: true,
   set(fn) {
    Object.defineProperty(window, 'startSession', {
     value: async opts => {
      const idx = opts.env.findIndex(e => e.startsWith('GEX_W64_TOP='));
      if (idx >= 0) opts.env[idx] = 'GEX_W64_TOP=0x1c0000000';
      opts.env.push('MESA_EXTENSION_OVERRIDE=-GL_ARB_buffer_storage -GL_EXT_buffer_storage');
      opts.debug = {
       ...opts.debug,
       cpus: '4',
       inlinedispatch: '1',
       t1fold: '1',
       mesaenv: 'MESA_EXTENSION_OVERRIDE=-GL_ARB_buffer_storage -GL_EXT_buffer_storage'
      };
      opts.args = opts.args.filter(a => !['-disable-gpu-skinning', '-force-gfx-direct', '-force-d3d11-singlethreaded'].includes(a));
      const q = opts.args.indexOf('-screen-quality');
      if (q >= 0) opts.args.splice(q, 2);
      if (!opts.args.includes('-popupwindow')) opts.args.push('-popupwindow');
      const j = opts.args.indexOf('-job-worker-count');
      if (j >= 0) opts.args[j + 1] = '2';
      console.log('WINE_CFG', JSON.stringify({env: opts.env, debug: opts.debug, args: opts.args}));
      const h = await fn(opts);
      window.glReport = async () => {
       const d = await h.describe({pixels: false});
       return [d.frames, d.gl, performance.now()];
      };
      return h;
     }
    });
   }
  });
 }, cap);

 await p.goto('http://127.0.0.1:8756/nexus/windows/?probe=1', {waitUntil: 'domcontentloaded'});
 await p.waitForSelector('#archive:enabled', {state: 'attached', timeout: 45000});
 const cg = readFileSync('/proc/self/cgroup', 'utf8').trim().split('::').at(-1);
 await p.locator('#archive').setInputFiles(process.argv[2]);
 await p.locator('#quality:enabled').waitFor({timeout: 90000});
 await p.locator('#quality').selectOption(cap === 2 ? 'sharp' : 'fast');
 await p.locator('#start:enabled').waitFor({timeout: 45000});
 await p.locator('#start').click({timeout: 90000});
 await p.waitForSelector('#canvas iframe');
 const inner = p.frameLocator('#canvas iframe').locator('canvas');
 await inner.waitFor({state: 'attached', timeout: 65000});
 const dims = () => inner.evaluate(c => [c.width, c.height]);
 console.log('SIZE', await dims());
 assert.deepEqual(await dims(), expectedDims);

 for (let i = 1; i <= 56; i++) {
  await p.waitForTimeout(5000);
  console.log('TIME', i * 5, await status(), counts);
  if (i > 5 && p.frames()[1]) {
   console.log('GLDATA', await Promise.race([
    p.frames()[1].evaluate(async () => JSON.stringify(await window.glReport())).catch(() => ''),
    p.waitForTimeout(700)
   ]));
  }
  if (i % 5 === 0) {
   try { console.log('GROUP_MIB', Math.round(Number(readFileSync('/sys/fs/cgroup' + cg + '/memory.current', 'utf8')) / 1048576)); } catch {}
  }
  if (await p.locator('#start').isEnabled()) break;
  if ([21, 33, 38, 46, 52, 56].includes(i)) {
   const b = await p.locator('#canvas iframe').boundingBox();
   const pic = await p.screenshot({type: 'jpeg', quality: 45, timeout: 25000}).catch(() => Buffer.alloc(0));
   console.log('PIC=' + pic.toString('base64'));
   if (i === 46 || i === 52) {
    await p.keyboard.down('Space');
    await p.waitForTimeout(1300);
    await p.keyboard.up('Space');
   }
   if (i === 33 || i === 38) {
    await p.mouse.move(b.x + b.width * 0.21, b.y + b.height * 0.37, {steps: 8});
    await p.waitForTimeout(600);
    await p.mouse.down();
    await p.waitForTimeout(300);
    await p.mouse.up();
   }
   if (i === 21) {
    await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.968, {steps: 10});
    await p.waitForTimeout(600);
    await p.mouse.down();
    await p.waitForTimeout(300);
    await p.mouse.up();
   }
  }
 }
 assert.match(await status(), /Em execução/);
 assert.ok(await p.locator('#stage-overlay').isHidden());
 await p.locator('#stop').click();
 await p.waitForFunction(() => document.querySelector('#stage').hidden, null, {timeout: 12000});
 console.log('RELEASE verified');
} finally {
 console.log('FINAL_STATUS', await status(), (await p.locator('#log-output').textContent()).slice(-1200));
 await browser.close();
}
