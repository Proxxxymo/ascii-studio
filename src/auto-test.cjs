const { chromium } = require('../engine-src/node_modules/playwright'),
  fs = require('fs'),
  assert = require('assert');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await browser.newPage({ viewport: { width: 814, height: 920 } });
    p.on('pageerror', console.error);
    await p.route('http://127.0.0.1:41836/', (r) =>
      r.fulfill({ contentType: 'text/html', body: fs.readFileSync('../ASCII Studio.html') }),
    );
    await p.goto('http://127.0.0.1:41836/');
    await p.context().setOffline(true);
    for (const [id, path] of [
      ['dog', require('./control-photos.cjs').dog],
      ['face', require('./control-photos.cjs').portrait],
    ]) {
      await p.setInputFiles('#file', path);
      await p.waitForFunction(() => media?.naturalWidth && !focusBusy && !loading);
      const stats = () =>
        p.evaluate(() => {
          let c = make(480, 640),
            ctx = c.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(canvas, 0, 0, 480, 640);
          const a = ctx.getImageData(0, 0, 480, 640).data;
          let y = 0;
          for (let i = 0; i < a.length; i += 4) y += a[i] * 0.26 + a[i + 1] * 0.6 + a[i + 2] * 0.14;
          return [Math.round(y / 3072) / 100, gridSize, current.exposure, current.focus, g.getError()];
        });
      console.log(id, 'initial', await stats());
      if (await p.locator('#enhance').count()) {
        await p.evaluate(() => {
          current.exposure = 10;
          current.contrast = 95;
          sync();
          draw();
          commit();
        });
        await p.click('#enhance');
        console.log('auto', await stats());
        const tuned = await stats();
        await p.click('#undo');
        assert.equal((await stats())[2], 10);
        await p.click('#enhance');
        assert.deepEqual(await stats(), tuned);
        await p.waitForTimeout(2400);
        await p.screenshot({ path: '../check/studio6-' + id + '.png' });
      }
      await p.click('#export');
      await p.selectOption('#res', '2560');
      const dl = p.waitForEvent('download');
      await p.click('#png');
      await (await dl).saveAs('../check/six-auto-' + id + '.png');
      const results = [];
      await p.evaluate(() => {
        current.exposure += 6;
        sync();
        draw();
      });
      for (const i of [0, 1, 2, 0]) {
        await p.evaluate((i) => $('presets').children[i].click(), i);
        results.push(await stats());
        console.log(i, results.at(-1));
      }
      if (await p.locator('#removeFile').count()) {
        assert.deepEqual(results[0], results[3]);
        assert(results.every((r) => Math.abs(r[0] / results[0][0] - 1) < 0.05));
        assert(results.every((r) => r[2] === results[0][2] && r[4] === 0));
        await p.click('#removeFile');
        assert(
          await p.evaluate(
            () =>
              !custom && !media && !document.querySelector('#scene option[value=file]') && kind === 'cosmos',
          ),
        );
        console.log('removed');
      }
    }
  } finally {
    await browser.close();
  }
})();
