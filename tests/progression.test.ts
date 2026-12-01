import {it,expect} from 'vitest';
import {fresh,decode,worldUnlocked,levelUnlocked} from '../src/app/persistence';
import {campaignStages,campaignWorlds,campaignStageCount,campaignStarCount,campaignStars,campaignCompleted,campaignFrontier,campaignStageUnlocked,campaignWorldUnlocked} from '../src/levels/progression';
const r={stars:1,moves:1,time:0,methods:[],errors:0,hints:0};
it('réunit douze mondes, 189 niveaux et 567 étoiles dans le nouvel ordre',()=>{
    expect(campaignWorlds.slice(5).map(w=>w.name)).toEqual(['Systèmes · 2 × 2','Second degré','Exponentielles et logarithmes','Second degré complexe','Systèmes · 3 × 3','Systèmes · second degré','Lambert W']);
    expect(campaignStageCount).toBe(189);
    expect(campaignStarCount).toBe(567);
    const stagesByWorld = campaignWorlds.map((_,w)=>campaignStages.filter(l=>l.world===w));
    expect(stagesByWorld.map(stages=>stages.length)).toEqual([12,12,12,12,12,21,12,21,21,21,12,21]);
    expect(stagesByWorld.slice(5).map(stages=>stages[0].id)).toEqual(['s1','w6-1','w10-1','cx1','s19','c1','w11-1']);
    expect(new Set(campaignStages.map(l=>l.id)).size).toBe(189);
});
it('débloque chaque niveau uniquement après tous ses prédécesseurs, dans les douze mondes',()=>{const s=fresh();for(let i=0;i<campaignStages.length;i++){const l=campaignStages[i];expect(campaignFrontier(s).id).toBe(l.id);expect(campaignStageUnlocked(s,l.id)).toBe(true);if(i+1<campaignStages.length)expect(campaignStageUnlocked(s,campaignStages[i+1].id)).toBe(false);expect(campaignWorldUnlocked(s,l.world)).toBe(true);if(l.kind==='equation')s.results[l.id]=r;else if(l.kind==='system')s.systems.results[l.id]=r;else if(l.kind==='curve')s.curves.results[l.id]=r;else if(l.kind==='complex')s.complex.results[l.id]=r;else s.functions.results[l.id]=r;}expect(campaignCompleted(s)).toBe(189);expect(campaignStars(s)).toBe(189);expect(campaignWorldUnlocked(s,12)).toBe(false);expect(campaignStageUnlocked(s,'unknown')).toBe(false);});
it('préserve les étoiles anciennes sans permettre de contourner les mondes précédents',()=>{const s=fresh();s.systems.results.s1={stars:3,moves:2,errors:0,hints:0};s.systems.results.s20={stars:3,moves:10,errors:0,hints:0};s.curves.results.c1={stars:3,moves:30,errors:0,hints:0};const saved=decode(JSON.stringify(s));expect(campaignStars(saved)).toBe(9);expect(worldUnlocked(saved,6)).toBe(false);expect(campaignStageUnlocked(saved,'s1')).toBe(false);expect(campaignStageUnlocked(saved,'s20')).toBe(false);expect(campaignStageUnlocked(saved,'c1')).toBe(false);expect(saved.systems.results.s20.stars).toBe(3);});
it('un trou dans un ancien profil ne débloque pas un monde ultérieur',()=>{const s=fresh();for(const l of campaignStages){if(l.kind==='equation')s.results[l.id]=r;else if(l.kind==='system')s.systems.results[l.id]=r;}delete s.results['w1-2'];expect(levelUnlocked(s,'w1-3')).toBe(false);expect(worldUnlocked(s,5)).toBe(false);expect(worldUnlocked(s,6)).toBe(false);expect(campaignWorldUnlocked(s,8)).toBe(false);});

it('retrouve les systèmes et les étoiles de Lambert après le nouveau monde complexe',()=>{
    const s = fresh();
    for (const stage of campaignStages) {
        if (stage.kind === 'equation') s.results[stage.id] = r;
        if (stage.kind === 'system' && stage.world === 5) s.systems.results[stage.id] = r;
        if (stage.kind === 'function') s.functions.results[stage.id] = r;
    }
    s.systems.results.s19 = {...r, stars:3};
    const saved = decode(JSON.stringify(s));
    expect(campaignFrontier(saved).id).toBe('cx1');
    expect(campaignStageUnlocked(saved,'s19')).toBe(false);
    expect(saved.functions.results['w11-12'].stars).toBe(1);
    for(let i=1;i<=21;i++)saved.complex.results[`cx${i}`] = r;
    expect(campaignStageUnlocked(saved,'s19')).toBe(true);
    expect(saved.systems.results.s19.stars).toBe(3);
    expect(campaignFrontier(saved).id).toBe('s20');
});
