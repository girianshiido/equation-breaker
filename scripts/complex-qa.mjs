import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { unlockEquations } from './qa-campaign-fixture.mjs';

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const url = process.env.QA_URL ?? 'http://127.0.0.1:5204/';
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
page.setDefaultTimeout(8000);
const open = n => page.locator(`[data-complex-level="cx${n}"]`).tap();
const select = slot => page.locator(`[data-cx-select="${slot}"]`).tap();
const action = name => page.locator(`[data-cx-action="${name}"]`).tap();
const text = async selector => (await page.locator(selector).textContent()).replace(/\s/g, '');
const check = () => page.locator('#cx-validate').tap();
const map = () => page.locator('#cx-map').tap();
async function drag(slot) {
    const source = page.locator(`[data-cx-select="${slot}"]`);
    await source.scrollIntoViewIfNeeded();
    const a = await source.boundingBox(), b = await page.locator('.fn-line .fn-formula > span').last().boundingBox();
    const x = a.x+a.width/2, y = a.y+a.height/2, target = b.x+b.width/2;
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y}] });
    for(let i=1;i<=5;i++)
        await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:x+(target-x)*i/5,y}] });
    assert.equal(await text('.fn-equal-suspended'),'⋯');
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
}
async function complete() {
    await select('quadratic');
    await select('linear');
    await action('complete');
}

try {
    await page.goto(url);
    await unlockEquations(page);
    await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('equation-breaker-v1'));
        for(let i=1;i<=42;i++)save.systems.results[`s${i}`]={stars:1,moves:3,errors:0,hints:0};
        delete save.complex.results.cx21;
        localStorage.setItem('equation-breaker-v1',JSON.stringify(save));
    });
    await page.reload();
    await page.goto(url+'#world-9');
    assert.equal(await page.locator('[data-complex-level]').count(),21);
    await open(1);
    assert.equal(await text('.fn-line'),'z2+9=0');
    await select('0');
    await action('write-0');
    assert.equal(await text('.fn-line'),'z2−(3i)2=0');
    await action('factor');
    assert.equal(await text('.fn-line'),'(z−3i)(z+3i)=0');
    await page.getByRole('button',{name:/Distinguer les cas/}).tap();
    assert.equal(await text('.fn-line'),'z−3i=0');
    await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('equation-breaker-v1'));
        const events = save.complex.active.events;
        events[events.length - 1] = 'split';
        localStorage.setItem('equation-breaker-v1', JSON.stringify(save));
    });
    await page.reload();
    await page.locator('#cx-resume').tap();
    assert.equal(await text('.fn-line'),'z−3i=0');
    await drag('shift');
    assert.equal(await text('.fn-line'),'z=3i');
    await check();
    assert.equal(await text('.fn-line'),'z+3i=0');
    await drag('shift');
    assert.equal(await text('.fn-line'),'z=−3i');
    await check();
    assert.equal(await text('.sys-solution'),'S={3i;−3i}');
    await map();

    await open(4);
    await complete();
    assert.equal(await text('.fn-line'),'(z+1)2−1+5=0');
    await select('0');
    await select('1');
    await action('merge');
    await page.reload();
    await page.locator('#cx-resume').tap();
    assert.equal(await text('.fn-line'),'(z+1)2+4=0');
    await drag('0');
    assert.equal(await text('.fn-line'),'(z+1)2=−4');
    await action('split');
    for(let i=0;i<2;i++){await drag('shift');await check();}
    assert.equal(await text('.sys-solution'),'S={−1+2i;−1−2i}');
    await map();

    await open(6);
    await complete();
    await select('0'); await select('1'); await action('merge');
    await action('split');
    assert.equal(await page.locator('.branches button').count(),0);
    await page.locator('[data-cx-select="shift"]').press('Alt+ArrowRight');
    await check();
    assert.equal(await text('.sys-solution'),'S={−2}');
    await map();

    await open(21);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
    await drag('quadratic');
    await complete();
    await select('0'); await select('1'); await action('merge');
    await drag('0');
    assert.match(await text('.fn-line'),/=\(1\+i\)$/);
    await action('split');
    for(let i=0;i<2;i++){await drag('shift');await check();}
    assert.equal(await page.locator('.sys-solution .radical').count(),2);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
    await page.locator('#cx-next').tap();
    assert.match(await page.locator('.sys-heading h1').innerText(),/troisième relais/);

    await page.goto(url+'#laboratory');
    await page.locator('[data-train="8"]').tap();
    assert.match(await page.locator('.cx-game .eyebrow').innerText(),/LABORATOIRE/);
    const generated = await text('.fn-line');
    await page.reload();
    await page.locator('#lab-resume-complex').tap();
    assert.equal(await text('.fn-line'),generated);
    assert.deepEqual(errors,[]);
    console.log('Réécriture de +9, complétion, racine double, coefficients complexes, gestes et reprise vérifiés à 320 px.');
} finally {
    await browser.close();
}
