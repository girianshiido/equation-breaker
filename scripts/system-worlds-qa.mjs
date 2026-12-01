import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'vite';
import {chromium} from 'playwright';
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {fresh,snapshot}=await vite.ssrLoadModule('/src/app/persistence.ts'),{campaignStages}=await vite.ssrLoadModule('/src/levels/progression.ts');
const {campaign}=await vite.ssrLoadModule('/src/levels/campaign.ts'),{start,suggestion,perform,validate}=await vite.ssrLoadModule('/src/gameplay/game.ts');
const {newSystemGame,systemSnapshot}=await vite.ssrLoadModule('/src/systems/save.ts'),{systemLevels}=await vite.ssrLoadModule('/src/systems/levels.ts'),{systemReady,systemHint,transformSystem}=await vite.ssrLoadModule('/src/systems/engine.ts');
const {curveLevels}=await vite.ssrLoadModule('/src/curves/levels.ts'),{curvePlan}=await vite.ssrLoadModule('/tests/shared/curve-plans.ts');
const last=start(campaign.at(-1));for(let i=0;i<100;i++){const tip=suggestion(last);if(tip.action)perform(last,tip.action);else if(last.s.branches.length&&last.s.completed.some((v,i)=>i!==last.s.branch&&!v))validate(last);else break;}const lastEquation=snapshot(last,'campaign',0,0);
function readySystem(id){const g=newSystemGame(id),l=systemLevels.find(l=>l.id===id);while(!systemReady(g.rows)){const a=systemHint(g.rows,l.method).action;g.rows=transformSystem(g.rows,a);g.events.push(a);g.moves++;}return systemSnapshot(g);}
const last2=readySystem('s30'),last3=readySystem('s42'),lastCurvePlan=curvePlan(curveLevels.at(-1));await vite.close();
const profile=await mkdtemp(join(tmpdir(),'equation-campaign-'));const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',viewport:{width:390,height:844},hasTouch:true});const page=await context.newPage(),errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));const url=process.env.QA_URL||'http://127.0.0.1:5202/';
function prefix(count){const s=fresh();s.prefs.motion=false;for(const l of campaignStages.slice(0,count)){if(l.kind==='equation')s.results[l.id]={stars:1,moves:1,time:0,methods:[]};else if(l.kind==='system')s.systems.results[l.id]={stars:1,moves:1,errors:0,hints:0};else if(l.kind==='function')s.functions.results[l.id]={stars:1,moves:1};else s.curves.results[l.id]={stars:1,moves:1,errors:0,hints:0};}return s;}
async function fixture(save,hash='#worlds'){await page.evaluate(({save,hash})=>{localStorage.setItem('equation-breaker-v1',JSON.stringify(save));history.replaceState(null,'',location.pathname+hash);},{save,hash});await page.reload();}
try{
 await mkdir('test-results',{recursive:true});await page.goto(url);assert.equal(await page.locator('.world-card').count(),11);assert.equal(await page.locator('[data-screen="systems"]').count(),0);assert.match(await page.locator('.star-total').textContent(),/504/);
 assert.deepEqual((await page.locator('.world-card > strong').allTextContents()).slice(6),['Exponentielles et logarithmes','Systèmes · 2 × 2','Systèmes · 3 × 3','Systèmes · second degré','Lambert W']);
 assert.deepEqual((await page.locator('.world-number').allTextContents()).slice(6),['21 niveaux','21 niveaux','21 niveaux','12 niveaux','21 niveaux']);
 for(const hash of ['#systems','#world-7','#world-8','#world-9','#world-10','#world-11']){await page.goto(url+hash);assert.equal(await page.locator('.world-card').count(),11);assert.equal(await page.locator('.sys-game,[data-system-level],[data-curve-level],[data-function-level]').count(),0);}checks.push('New card order, counts and guarded direct links');
 let s=prefix(71);await fixture(s);assert.equal(await page.locator('[data-world="6"]').getAttribute('aria-disabled'),'true');
 s=prefix(72);await fixture(s,'#world-7');assert.equal(await page.locator('[data-function-level]').count(),21);assert.equal(await page.locator('[data-function-level]:enabled').count(),1);
 s=prefix(92);s.systems.results.s1={stars:3,moves:1,errors:0,hints:0};await fixture(s,'#systems');assert.equal(await page.locator('[data-world="7"]').getAttribute('aria-disabled'),'true');
 s=prefix(93);s.systems.results.s1={stars:3,moves:1,errors:0,hints:0};await fixture(s,'#world-8');assert.equal(await page.locator('[data-system-level]').count(),21);assert.equal(await page.locator('[data-system-level="s1"] .sys-stars').innerText(),'★★★');checks.push('New exponentials prerequisite preserves saved 2×2 stars');
 s=prefix(135);delete s.systems.results.s31;await fixture(s,'#world-9');assert.ok(await page.locator('[data-system-level="s21"]').isDisabled());assert.equal(await page.locator('[data-system-level="s21"] .sys-stars').innerText(),'★☆☆');await page.goto(url+'#world-10');assert.equal(await page.locator('.world-card').count(),11);checks.push('Missing 3×3 prerequisite blocks the next world');
 s=prefix(135);await fixture(s,'');await page.locator('#continue').click();assert.match(await page.locator('.curve-game h1').innerText(),/Un cercle/);assert.equal(await page.locator('canvas').count(),0);
 s=prefix(71);s.active=lastEquation;await fixture(s,'');await page.locator('#resume').click();await page.locator('#validate').click();await page.locator('#next').click();assert.equal(await page.locator('[data-function-level]').count(),21);assert.equal(new URL(page.url()).hash,'#world-7');checks.push('Final classic result opens exponentials');
 s=prefix(92);s.functions.active={level:'w10-21',revision:2,events:['exp','move-right-x','move-left-constant','divide','empty'],moves:5,errors:0,hints:0};await fixture(s,'#world-7');await page.locator('#fn-resume').click();await page.locator('#fn-validate').click();await page.locator('#fn-next').click();assert.match(await page.locator('.sys-heading h1').innerText(),/Une valeur à transmettre/);assert.equal(new URL(page.url()).hash,'#world-8');checks.push('Final logarithmic result opens 2×2');
 s=prefix(113);s.systems.active=last2;await fixture(s,'#world-8');await page.locator('#sys-resume').click();await page.locator('#sys-validate').click();await page.locator('#sys-next').click();assert.match(await page.locator('.sys-heading h1').innerText(),/troisième relais/);assert.equal(new URL(page.url()).hash,'#world-9');checks.push('Final 2×2 result continues into 3×3');
 s=prefix(134);s.systems.active=last3;await fixture(s,'#world-9');await page.locator('#sys-resume').click();await page.locator('#sys-validate').click();await page.locator('#sys-next').click();assert.equal(await page.locator('[data-curve-level]').count(),12);assert.equal(new URL(page.url()).hash,'#world-10');checks.push('Final 3×3 result opens quadratic systems');
 s=prefix(146);s.curves.active={level:'c12',actions:lastCurvePlan.actions,moves:lastCurvePlan.moves,errors:0,hints:0};await fixture(s,'#world-10');await page.locator('#curve-resume').click();assert.match(await page.locator('.sys-result h1').innerText(),/2 points/);await page.locator('#curve-next').click();assert.equal(await page.locator('[data-function-level="w11-1"]').isEnabled(),true);assert.equal(await page.locator('[data-function-level]').count(),21);assert.equal(new URL(page.url()).hash,'#world-11');checks.push('Final quadratic system opens Lambert W');
 s=prefix(147);delete s.functions.results['w10-21'];s.functions.active={level:'w11-1',revision:2,events:['branches-0'],moves:1,errors:0,hints:0};await fixture(s,'#world-7');
 await page.locator('[data-function-level="w10-21"]').click();
 await page.locator('[data-fn-action="exp"]').click();
 await page.reload();await page.locator('#fn-resume').click();
 for(const grip of ['move-right-x','move-left-constant'])await page.locator(`[data-fn-grip="${grip}"]`).press('Enter');
 await page.locator('[data-fn-action="divide"]').click();await page.locator('[data-fn-action="empty"]').click();
 await page.locator('#fn-validate').click();
 await page.goto(url+'#world-11');await page.locator('#fn-resume').click();
 assert.match(await page.locator('.fn-line').innerText(),/W/);checks.push('A saved Lambert game survives completing the new logarithmic prerequisite');
 for(const size of [{width:320,height:480},{width:390,height:844},{width:568,height:320},{width:1280,height:800}]){await page.setViewportSize(size);const r=await page.evaluate(()=>({w:innerWidth,sw:document.documentElement.scrollWidth}));assert.ok(r.sw<=r.w+1);await page.screenshot({path:`test-results/campaign-${size.width}x${size.height}.png`,fullPage:true});}
 assert.deepEqual(errors,[]);await writeFile('test-results/system-worlds-report.json',JSON.stringify({success:true,checks,errors},null,2));console.log(JSON.stringify({success:true,checks,errors},null,2));
}catch(e){await page.screenshot({path:'test-results/campaign-failure.png',fullPage:true});await writeFile('test-results/campaign-failure.txt',await page.locator('body').innerText());throw e;}finally{await context.close();await rm(profile,{recursive:true,force:true});}
