const { chromium } = require('../engine-src/node_modules/playwright'),
  fs = require('fs'),
  assert = require('assert');
(async () => {
  let b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 814, height: 920 } });
    p.on('pageerror', console.error);
    await p.route('http://127.0.0.1:41836/', (r) =>
      r.fulfill({ contentType: 'text/html', body: fs.readFileSync('../ASCII Studio.html') }),
    );
    await p.goto('http://127.0.0.1:41836/');
    await p.context().setOffline(true);
    await p.setInputFiles('#file', require('./control-photos.cjs').wood);
    await p.waitForFunction(() => media?.naturalWidth && !focusBusy && !loading);
    const stats = () =>
      p.evaluate(() => [current.focus, !!maskWorker, $('focusStatus').textContent, g.getError()]);
    console.log('import', await stats());
    await p.evaluate((i) => $('presets').children[i].click(), 0);
    await p.click('#enhance');
    console.log('auto', await stats());
    await p.click('#export');
    await p.selectOption('#res', '2560');
    const dl = p.waitForEvent('download');
    await p.click('#png');
    await (await dl).saveAs('../check/wood-' + process.argv[2] + '.png');
    if (process.argv[2] === 'old') return;
    assert.deepEqual((await stats()).slice(0, 2), [0, false]);
    const shot = () => p.evaluate(() => $('scaled').toDataURL());
    const first = await shot();
    await p.click('#photoFocus');
    await p.waitForFunction(() => focusReady && !focusBusy);
    assert.notEqual(first, await shot());
    await p.click('#photoFocus');
    assert((await shot()) === first);
    await p.click('#photoFocus');
    await p.click('#enhance');
    assert((await shot()) === first);
    for (const i of [1, 2, 0]) {
      await p.evaluate((i) => $('presets').children[i].click(), i);
      const a = await shot();
      await p.evaluate(() => {
        mc.fillStyle = 'white';
        mc.fillRect(0, 0, maskLayer.width, maskLayer.height);
        applyMask();
      });
      assert(a === (await shot()));
      assert.equal((await stats())[0], 0);
      await p.evaluate(() => restoreMask());
    }
    await p.evaluate(() => choose(defaults()));
    assert.equal((await stats())[0], 0);
    console.log('full frame OK', await stats());
  } finally {
    await b.close();
  }
})();
