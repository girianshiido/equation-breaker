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
const cdp = await context.newCDPSession(page);
const members = () => page.locator('.fn-line .fn-formula > span');
const equation = async () => {
    await page.locator('.fn-game[aria-busy=false]').waitFor();
    return (await members().allTextContents()).map(text => text.trim()).join('');
};
async function drag(action, toRight, flippedSign, carried) {
    const grip = page.locator(`[data-fn-grip="${action}"]`);
    await grip.scrollIntoViewIfNeeded();
    const at = await grip.boundingBox();
    const end = await (toRight ? members().last() : members().first()).boundingBox();
    const x = at.x + at.width/2, y = at.y + at.height/2, dx = end.x + end.width/2;
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y}] });
    if (carried) {
        await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x,y:y-12}] });
        assert.equal(await page.locator('.fn-ghost').textContent(), carried);
    }
    for (let i=1;i<=5;i++)
        await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:x+(dx-x)*i/5,y}] });
    assert.equal(await page.locator('.fn-equal-suspended').textContent(),'⋯');
    if (flippedSign) assert.equal((await page.locator('.fn-ghost.changed-sign').textContent())[0],flippedSign);
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
}

try {
    await page.goto(url + '#world-12');
    await page.getByText('12 mondes.', { exact: false }).first().waitFor();
    assert.equal(await page.locator('[data-function-level]').count(), 0);
    await page.evaluate(() => {
        const record = { stars: 1, moves: 3, time: 0, methods: [], errors: 0, hints: 0 };
        const results = {}, systems = {}, curves = {}, complex = {};
        for (let w = 1; w <= 6; w++) for (let n = 1; n <= 12; n++) results[`w${w}-${n}`] = record;
        for (let n = 1; n <= 42; n++) systems[`s${n}`] = record;
        for (let n = 1; n <= 12; n++) curves[`c${n}`] = record;
        for (let n = 1; n <= 21; n++) complex[`cx${n}`] = record;
        localStorage.setItem('equation-breaker-v1', JSON.stringify({ version: 1, results, systems: { results: systems }, curves: { results: curves }, complex: { results: complex } }));
    });
    await page.reload();
    await page.goto(url + '#world-8');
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
        for (let n = 2; n <= 21; n++) saved.functions.results[`w10-${n}`] = { stars: 1, moves: 3 };
        for (let n = 1; n <= 20; n++) saved.functions.results[`w11-${n}`] = { stars: 1, moves: 3 };
        localStorage.setItem('equation-breaker-v1', JSON.stringify(saved));
    });
    await page.reload();
    await open('w10-3');
    const grip = page.locator('[data-fn-grip="transpose"]');
    await drag('transpose', true);
    await grip.waitFor({ state:'detached' });
    await click('divide');
    await click('ln');
    await click('transpose');
    await click('divide');
    await check();
    assert.equal(await page.locator('.fn-result').count(),1);
    console.log('Transposition tactile et résolution validées.');

    await map();
    await open('w10-6');
    await click('exp');
    await click('transpose');
    await click('divide');
    assert.equal(await equation(), 'x=4−e−2');
    assert.equal(await formula().locator('.fraction').count(),0);
    await check();
    assert.equal((await result().innerText()).replace(/\s/g,''),'S={4−e−2}');

    await map();
    await open('w10-16');
    for (const action of ['transpose','divide','exp','transpose','divide']) await click(action);
    await equation();
    assert.deepEqual((await formula().locator('.fraction > span').allTextContents()).map(text=>text.trim()),['5−e−2','2']);
    await check();
    assert.deepEqual((await result().locator('.fraction > span').allTextContents()).map(text=>text.trim()),['5−e−2','2']);

    await map();
    await open('w10-9');
    await click('ln');
    assert.equal(await equation(), '3x−1=x+4');
    assert.equal(await page.locator('[data-fn-action="gather"]').count(), 0);
    await drag('move-right-x', false, '−');
    assert.equal(await equation(), '2x−1=4');
    await drag('move-left-constant', true, '+');
    assert.equal(await equation(), '2x=5');
    await page.reload();
    await page.locator('#fn-resume').click();
    assert.equal(await equation(), '2x=5');
    const coefficientTerm=page.locator('[data-fn-factor]');
    await coefficientTerm.scrollIntoViewIfNeeded();
    const termBox=await coefficientTerm.boundingBox(), rightBox=await members().last().boundingBox();
    const at={x:termBox.x+termBox.width/4,y:termBox.y+termBox.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});
    await page.locator('.fn-equal-suspended').waitFor();
    assert.equal(await members().first().textContent(),'x');
    assert.equal(await members().last().textContent(),'5');
    assert.equal(await page.locator('.fn-ghost').textContent(),'2');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:rightBox.x+rightBox.width/2,y:at.y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.deepEqual(await page.locator('.fn-game[aria-busy=true] .fn-line .fraction > span').allTextContents(),['5','2']);
    await check();
    assert.match((await result().innerText()).replace(/\s/g, ''), /52/);

    for (const [level, valid] of [['w10-10',true],['w10-11',false]]) {
        await map();
        await open(level);
        await click('exp');
        assert.equal(await page.locator('[data-fn-action="empty"]').count(),0);
        await page.locator('[data-fn-grip="move-right-x"]').press('Enter');
        await drag('move-left-constant', true);
        if (valid) await click('divide');
        else {
            assert.equal(await equation(), '−x=−2');
            await drag('divide', true, '÷', '−1');
        }
        assert.equal(await equation(), 'x=2');
        await click('empty');
        if (valid) {
            assert.match(await page.locator('.sys-feedback').innerText(),/respecte le domaine/);
            assert.equal(await equation(), 'x=2');
        }
        await check();
        assert.equal((await result().innerText()).replace(/\s/g, ''), valid ? 'S={2}' : 'S=∅');
    }
    console.log('Transpositions dans les deux sens, reprise et choix de rejeter vérifiés.');

    await page.goto(url+'#world-12');
    await open('w11-1');
    assert.equal(await equation(), 'xex=1');
    assert.equal(await page.locator('[data-fn-action="normalize"]').count(),0);
    assert.match(await page.locator('.fn-actions').innerText(),/valeurs réelles de x/);
    await click('branches-both');
    assert.match(await page.locator('.sys-feedback').innerText(),/Compare le nombre à droite/);
    await click('branches-0');
    assert.match(await equation(),/^x=W/);
    await check();
    assert.match((await result().innerText()).replace(/\s/g,''),/W0\(1\)/);
    await map();

    await open('w11-2');
    assert.equal(await equation(), '2xex=3');
    await drag('divide', true);
    assert.match(await equation(),/^xex=/);
    await click('branches-0');
    await check();
    assert.match(await result().innerText(),/W/);
    await map();

    await open('w11-3');
    await click('branches-0');
    assert.match(await page.locator('.sys-feedback').innerText(),/Compare le nombre à droite/);
    await click('branches-both');
    assert.equal(await page.locator('.branches button').count(),2);
    if (!process.env.QA_URL) await page.screenshot({path:'test-results/functions-branches-320.png',fullPage:true});
    for (let i=0;i<2;i++) {
        await click('transpose');
        await check();
    }
    assert.match(await result().innerText(),/W/);
    await map();
    await open('w11-4');
    await click('branches-both');
    assert.equal(await page.locator('.branches button').count(),1);
    await click('transpose');
    await click('divide');
    await check();
    assert.equal((await result().innerText()).replace(/\s/g,''),'S={0}');
    await map();
    await open('w11-5');
    assert.equal(await equation(),'5−xex=7');
    await drag('transpose', true);
    await click('divide');
    assert.equal(await equation(),'xex=−2');
    await click('empty');
    await check();
    assert.equal(await result().innerText(),'S = ∅');
    await map();
    await open('w11-6');
    assert.match(await page.locator('.fn-domain').innerText(),/2x.*≥ −1/);
    assert.match(await page.locator('.fn-actions').innerText(),/valeurs réelles de 2x/);
    await click('branches-both');
    assert.match(await page.locator('.sys-feedback').innerText(),/restriction affichée/);
    await click('branches-0');
    await click('transpose');
    await click('divide');
    await check();
    assert.match(await result().innerText(),/W/);
    await map();

    await open('w11-7');
    const pick = part => page.locator(`[data-fn-lambert-part="${part}"]`).tap();
    assert.equal(await page.locator('[data-fn-action="split-lambert-exponent"]').count(),0);
    await pick('factor');
    assert.match(await page.locator('.fn-actions').innerText(),/Touche l’exposant/);
    await pick('exponent');
    assert.match(await page.locator('[data-fn-action="split-lambert-exponent"]').innerText(),/Faire apparaître x\s*\+\s*2/);
    await click('split-lambert-exponent');
    assert.match(await equation(),/ex\+2×e−3=1$/);
    await page.locator('#fn-undo').click();
    await pick('exponent');
    await click('split-lambert-exponent');
    await page.reload();
    await page.locator('#fn-resume').click();
    await drag('move-lambert-exponential', true, '÷');
    assert.match(await equation(),/ex\+2=e3$/);
    await click('branches-0');
    await click('transpose');
    await check();
    assert.match(await result().innerText(),/W/);
    await map();

    await open('w11-8');
    const scale = page.locator('[data-fn-scale-factor]');
    await scale.locator('input').press('ArrowRight');
    assert.equal(await scale.locator('output').innerText(),'2');
    await scale.locator('button[type="submit"]').tap();
    assert.equal(await page.locator('[data-fn-grip="move-lambert-scalar"]').count(),1);
    await drag('move-lambert-scalar', true, '÷');
    await click('branches-both');
    for (let i=0;i<2;i++) {
        await click('divide');
        await check();
    }
    assert.match(await result().innerText(),/W/);
    await map();
    await open('w11-12');
    await click('branches--1');
    await click('transpose');
    await check();
    assert.match(await result().innerText(),/W−1/);
    await page.locator('#fn-next').click();
    assert.match(await page.locator('.fn-game .eyebrow').innerText(),/13 \/ 21/);
    await page.locator('#fn-back').click();
    await open('w11-21');
    assert.match(await page.locator('.fn-game .eyebrow').innerText(),/21 \/ 21/);
    await click('transpose');
    await click('divide');
    for(let i=0;i<3;i++)await scale.locator('input').press('ArrowLeft');
    assert.equal(await scale.locator('output').innerText(),'−1/2');
    await scale.locator('button[type="submit"]').tap();
    await pick('exponent');
    await click('split-lambert-exponent');
    await drag('move-lambert-scalar', true, '÷');
    await drag('move-lambert-exponential', true, '÷');
    await click('branches-0');
    await click('transpose');
    await click('divide');
    await check();
    assert.match(await result().innerText(),/W/);
    await page.locator('#fn-next').click();
    assert.equal(await page.locator('.world-card').count(),12);
    console.log('Branches réelles, racine double comptée une fois, ensemble vide et fin de campagne validés.');

    await page.goto(url+'#laboratory');
    await page.locator('[data-train="7"]').click();
    assert.match(await page.locator('.fn-game .eyebrow').innerText(),/LABORATOIRE/);
    assert.match(await page.evaluate(()=>JSON.parse(localStorage.getItem('equation-breaker-v1')).functions.active.level),/^fn2-9-/);
    await page.locator('#fn-back').click();
    await page.locator('[data-train="11"]').click();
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
