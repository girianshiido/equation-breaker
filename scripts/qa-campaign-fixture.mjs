export const classicIds=Array.from({length:6},(_,w)=>Array.from({length:12},(_,i)=>`w${w+1}-${i+1}`)).flat();
export const classicWorld = index => index === 5 ? 6 : index;
export const twoByTwoIds = [...Array.from({length:18},(_,i)=>`s${i+1}`),'s28','s29','s30'];
export async function unlockEquations(page){
    await page.evaluate(ids=>{
        const save=JSON.parse(localStorage.getItem('equation-breaker-v1'))??{
            version:1,results:{},prefs:{},stats:{},active:null,systems:{results:{},active:null,wheelMode:'multiply'},curves:{results:{},active:null}
        };
        for(const id of ids)save.results[id]={stars:1,moves:0,time:0,methods:[]};
        save.functions??={results:{},active:null};
        for(let i=1;i<=21;i++)save.functions.results[`w10-${i}`]={stars:1,moves:0};
        save.complex??={results:{},active:null};
        for(let i=1;i<=21;i++)save.complex.results[`cx${i}`]={stars:1,moves:0};
        save.prefs.motion=false;
        save.prefs.explainSteps=false;
        localStorage.setItem('equation-breaker-v1',JSON.stringify(save));
    },classicIds);
}
export async function systemMap(page,world){if(await page.locator('#sys-worlds').count())await page.locator('#sys-worlds').click();else await page.locator('[data-screen="worlds"]:visible').first().click();await page.locator(`[data-world="${world===2?5:9}"]`).click();}
