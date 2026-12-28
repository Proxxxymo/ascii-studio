const { chromium } = require('../engine-src/node_modules/playwright');
const assert = require('assert');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 814, height: 920 } });
    p.on('pageerror', (err) => console.error(err.message));
    p.on('console', (m) => {
      if (m.type() !== 'log' || m.text().includes('mask')) console.log(m.text().slice(0, 250));
    });
    await p.route('http://127.0.0.1:41836/', (r) =>
      r.fulfill({ contentType: 'text/html', body: fs.readFileSync('../ASCII Studio.html') }),
    );
    await p.goto('http://127.0.0.1:41836/');
    p.setDefaultTimeout(12000);
    const photo = require('./control-photos.cjs').portrait,
      dog = require('./control-photos.cjs').dog;
    async function loadPhoto(f) {
      await p.setInputFiles('#file', f);
      await p.waitForFunction(
        (n) => media?.naturalWidth && custom.file.name === n && !loading,
        f.split('/').pop(),
      );
    }
    await p.context().setOffline(true);
    await loadPhoto(photo);
    async function inspect(name) {
      await p.click('#photoFocus');
      await p.waitForFunction(() => !focusBusy);
      console.log(
        name,
        await p.evaluate(() => [
          focusReady,
          document.getElementById('focusStatus').textContent,
          gridSize,
          g.getError(),
        ]),
      );
      assert(await p.evaluate(() => focusReady));
      // The numbers below belong to the adaptive look. The type look makes signs smaller on the person and never on the rest.
      const typed = await p.evaluate(() => { const w = gridSize[0], n = w * (print.last.small ? 2 : 1), v = current.focus; current.focus = 0; draw(); const plain = gridSize[0]; current.focus = v; current.finish = 1; current.density = 62; sync(); draw(); return [n, plain, faces.length, w]; });
      assert(!typed[2] || (typed[0] > typed[1] * 1.7 && typed[3] <= typed[1]), String(typed));
      await p.waitForTimeout(1850);
      await p.evaluate(() => {
        overlay(true);
        tool('');
      });
      await p.locator('#box').screenshot({ path: '../check/' + name + '-mask6.png' });
      await p.evaluate(() => overlay(false));
      await p.locator('#box').screenshot({ path: '../check/' + name + '-result6.png' });
    }
    await inspect('portrait');
    assert(await p.evaluate(() => faces.length === 1 && gridSize[0] > 400));
    await p.click('#faceManual');
    await p.locator('#box').click({ position: { x: 120, y: 175 } });
    assert(await p.isVisible('#faceRadius'));
    await p.click('#faceAuto');
    assert(await p.evaluate(() => faces === autoFaces));
    await p.evaluate(() => {
      $('portrait').value = 0;
      $('portrait').oninput();
    });
    assert(await p.evaluate(() => gridSize[0] === 442));
    await p.evaluate(() => {
      $('portrait').value = 78;
      $('portrait').oninput();
    });

    for (let width of [814, 920, 1100, 1440, 390, 320]) {
      await p.setViewportSize({ width, height: 920 });
      await p.waitForTimeout(100);
      console.log(
        width,
        await p.evaluate(() => {
          let r = (s) => document.querySelector(s).getBoundingClientRect();
          return [
            r('aside').left,
            r('#viewBar').right,
            r('#full').right,
            r('#stage').right,
            document.body.scrollWidth,
            document.querySelector('aside').scrollWidth - document.querySelector('aside').clientWidth,
          ];
        }),
      );
      if (width === 814) await p.screenshot({ path: '../check/layout-' + process.argv[2] + '.png' });
    }
    await p.setViewportSize({ width: 1400, height: 1040 });
    await loadPhoto(dog);
    await inspect('dog');
    assert(await p.evaluate(() => !faces.length && gridSize[0] === 442));
    await p.screenshot({ path: '../check/studio6-photo.png' });
    const download = async (id, name) => {
      const ready = p.waitForEvent('download', { timeout: 110000 });
      await p.click('#' + id);
      let d = await ready;
      await d.saveAs('../check/' + name);
      console.log(name, fs.statSync('../check/' + name).size);
    };
    await p.click('#export');
    await p.selectOption('#res', '2560');
    await download('png', 'Beach-v6.png');
    await p.click('#export');
    await download('txt', 'Beach-v6.txt');
    const box = await p.locator('#box').boundingBox();
    const value = () => p.evaluate(() => mc.getImageData(45, 45, 1, 1).data[0]);
    const before = await value();
    await p.click('#addMask');
    await p.mouse.click(box.x + (box.width * 45) / 720, box.y + (box.height * 45) / 960);
    assert.equal(await value(), 255);
    await p.click('#undoMask');
    assert.equal(await value(), before);
    await p.click('#redoMask');
    assert.equal(await value(), 255);
    await p.click('#autoMask');
    assert.equal(await value(), before);
    console.log('brush undo redo auto OK');
    for (let i = 0; i < 3; i++) {
      await p.evaluate((i) => $('presets').children[i].click(), i);
      const n = await p.evaluate(() => {
        letters.upload(make(384, 384));
        draw();
        let a = new Uint8Array(canvas.width * canvas.height * 4);
        g.readPixels(0, 0, canvas.width, canvas.height, g.RGBA, g.UNSIGNED_BYTE, a);
        lastFont = null;
        draw();
        return [a.filter((x, k) => k % 4 !== 3 && x).length, g.getError()];
      });
      console.log('no ink', i, n);
      assert.deepEqual(n, [0, 0]);
    }
  } finally {
    await b.close();
  }
})();
