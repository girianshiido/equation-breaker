import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.QA_URL ?? 'http://127.0.0.1:5204/';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
const check = () => page.locator('#fn-validate').click();
const click = action => page.locator(`[data-fn-action="${action}"]`).click();
const open = id => page.locator(`[data-function-level="${id}"]`).click();
const formula = () => page.locator('.fn-line');
const result = () => page.locator('.sys-solution');
const map = () => page.locator('#fn-map').click();

try {
    await page.goto(url + '#world-11');
    await page.getByText('11 mondes.', { exact: false }).first().waitFor();
    assert.equal(await page.locator('[data-function-level]').count(), 0);
    await page.evaluate(() => {
        const record = { stars: 1, moves: 3, time: 0, methods: [], errors: 0, hints: 0 };
        const results = {}, systems = {}, curves = {};
        for (let w = 1; w <= 6; w++) for (let n = 1; n <= 12; n++) results[`w${w}-${n}`] = record;
        for (let n = 1; n <= 42; n++) systems[`s${n}`] = record;
        for (let n = 1; n <= 12; n++) curves[`c${n}`] = record;
        localStorage.setItem('equation-breaker-v1', JSON.stringify({ version: 1, results, systems: { results: systems }, curves: { results: curves } }));
    });
    await page.reload();
    await page.goto(url + '#world-10');
    await open('w10-1');
    await click('ln');
    assert.match(await formula().innerText(), /ln/);
    await page.reload();
    await page.locator('#fn-resume').click();
    await click('move-log');
    await check();
    assert.match((await result().innerText()).replace(/\s/g, ''), /ln\(32\)/);
    await page.locator('#fn-next').click();
    assert.match(await page.locator('h1').innerText(), /retour de l’exponentielle/);
    console.log('Logarithme direct, reprise et progression validés.');

    await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('equation-breaker-v1'));
        for (let n = 2; n <= 12; n++) saved.functions.results[`w10-${n}`] = { stars: 1, moves: 3 };
        for (let n = 1; n <= 11; n++) saved.functions.results[`w11-${n}`] = { stars: 1, moves: 3 };
        localStorage.setItem('equation-breaker-v1', JSON.stringify(saved));
    });
    await page.reload();
    await open('w10-3');
    const grip = page.locator('[data-fn-grip="transpose"]');
    const at = await grip.boundingBox();
    const end = await page.locator('.fn-formula > span').last().boundingBox();
    const cdp = await context.newCDPSession(page);
    const x = at.x + at.width/2, y = at.y + at.height/2, dx = end.x + end.width/2;
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y}] });
    for (let i=1;i<=5;i++)
        await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:x+(dx-x)*i/5,y}] });
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
    await grip.waitFor({ state:'detached' });
    await click('divide');
    await click('ln');
    await click('transpose');
    await click('divide');
    await check();
    assert.equal(await page.locator('.fn-result').count(),1);
    console.log('Transposition tactile et résolution validées.');

    await page.goto(url+'#world-11');
    await open('w11-3');
    await click('normalize');
    await click('branches-0');
    assert.match(await page.locator('.sys-feedback').innerText(),/Compare z/);
    await click('branches-both');
    assert.equal(await page.locator('.branches button').count(),2);
    if (!process.env.QA_URL) await page.screenshot({path:'test-results/functions-branches-320.png',fullPage:true});
    await check();
    await check();
    assert.match(await result().innerText(),/W/);
    await map();
    await open('w11-4');
    await click('normalize');
    await click('branches-both');
    assert.equal(await page.locator('.branches button').count(),1);
    await check();
    assert.match(await result().innerText(),/−1/);
    await map();
    await open('w11-5');
    await click('normalize');
    await click('empty');
    await check();
    assert.equal(await result().innerText(),'S = ∅');
    await map();
    await open('w11-12');
    await click('normalize');
    await click('branches--1');
    await check();
    assert.match(await result().innerText(),/W−1/);
    await page.locator('#fn-next').click();
    assert.equal(await page.locator('.world-card').count(),11);
    console.log('Branches réelles, racine double comptée une fois, ensemble vide et fin de campagne validés.');

    await page.goto(url+'#laboratory');
    await page.locator('[data-train="10"]').click();
    assert.match(await page.locator('.fn-game .eyebrow').innerText(),/LABORATOIRE/);
    await page.reload();
    await page.locator('#lab-resume-function').click();
    assert.equal(await page.locator('.fn-game').count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
    assert.deepEqual(errors,[]);
    console.log('Atelier, reprise et largeur 320 px validés sans erreur JavaScript.');
} finally {
    await browser.close();
}
