import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

await mkdir('evidence', {recursive:true});
const server = await preview({preview:{host:'127.0.0.1', port:4173, strictPort:true}});
let browser;
try {
  browser = await chromium.launch({chromiumSandbox:true, ...(process.env.SHARELOT_BROWSER ? {executablePath:process.env.SHARELOT_BROWSER} : {})});
  const url = 'http://127.0.0.1:4173';
  for (const [label, width, height] of [['desktop',1440,1050],['mobile',390,844]]) {
    const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    assert.equal(await page.getByText('SAVED EVIDENCE', {exact:true}).count(),1);
    assert.equal(await page.getByText('Inventory conserved · 10 allocated + 0 left = 10').count(),1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await page.screenshot({path:`evidence/sharelot-${label}.png`,fullPage:true});
    await page.getByRole('button',{name:'Allocate',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:/Review allocation/}).isDisabled(),true);
    assert.deepEqual(errors,[]);
    if (label === 'desktop') {
      await page.getByRole('button',{name:'Look up',exact:true}).click();
      await page.getByRole('button',{name:/Read finalized round/}).click();
      await page.waitForFunction(() => !document.getElementById('notice').textContent.startsWith('Reading'), null, {timeout:20_000});
      console.log('Live lookup:', await page.locator('#notice').textContent());
      if (await page.getByText('LIVE FINALIZED READ',{exact:true}).count()) {
        assert.equal(await page.getByText('Inventory conserved · 10 allocated + 0 left = 10').count(),1);
        await page.screenshot({path:'evidence/sharelot-live-readback.png',fullPage:true});
      }
    }
    await page.close();
    console.log(label, 'layout and wallet gating passed');
  }
  const logo = await browser.newPage({viewport:{width:1024,height:1024},deviceScaleFactor:1});
  await logo.goto(url + '/sharelot-mark.svg');
  await logo.screenshot({path:'public/sharelot-logo-1024.png'});
  const resume = await browser.newPage();
  await resume.addInitScript(() => {
    const key = 'sharelot:61999:0xd759a2c77bfd5307718da9f86e27bb5d0f99cc0b';
    if (localStorage.getItem(key)) return;
    const rows = [
      ['sharelot-demo-02','0x2c69e699d492f0da8f16e8f64b69278b79eae6e11740037fc0842352a7c9642f'],
      ['sharelot-demo-01','0x56da6148d55536a867603e282d4009601e36e8916e8b434c3f4a6bc23eed9104'],
    ];
    localStorage.setItem(key, JSON.stringify(rows.map(([round, hash], id) => ({
      id, round, hash, method:'allocate', args:[round], phase:'submitted',
    }))));
  });
  await resume.goto(url);
  const resumed = resume.locator('#activity');
  await resumed.getByText('Committed state verified', {exact:false}).first().waitFor({timeout:30_000}).catch(async () => {
    throw new Error('Live receipt tracking did not verify committed state: ' + await resumed.innerText());
  });
  await resumed.getByText('MAJORITY_DISAGREE', {exact:true}).waitFor({timeout:20_000});
  assert.equal(await resumed.getByText('Finalized · change not verified', {exact:false}).count(),1);
  console.log('Existing live receipt tracking passed: verified commit and agreement failure');
} finally {
  await browser?.close();
  await new Promise((resolve,reject) => server.httpServer.close(error => error ? reject(error) : resolve()));
}
