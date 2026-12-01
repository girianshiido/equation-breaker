import {it,expect} from 'vitest';
import {fresh,decode,worldUnlocked,levelUnlocked} from '../src/app/persistence';
import {campaignStages,campaignWorlds,campaignStageCount,campaignStarCount,campaignStars,campaignCompleted,campaignFrontier,campaignStageUnlocked,campaignWorldUnlocked} from '../src/levels/progression';
const r={stars:1,moves:1,time:0,methods:[],errors:0,hints:0};
it('réunit onze mondes, 168 niveaux et 504 étoiles dans le nouvel ordre',()=>{
    expect(campaignWorlds.slice(6).map(w=>w.name)).toEqual(['Exponentielles et logarithmes','Systèmes · 2 × 2','Systèmes · 3 × 3','Systèmes · second degré','Lambert W']);
    expect(campaignStageCount).toBe(168);
    expect(campaignStarCount).toBe(504);
    const stagesByWorld = campaignWorlds.map((_,w)=>campaignStages.filter(l=>l.world===w));
    expect(stagesByWorld.map(stages=>stages.length)).toEqual([12,12,12,12,12,12,21,21,21,12,21]);
    expect(stagesByWorld.slice(6).map(stages=>stages[0].id)).toEqual(['w10-1','s1','s19','c1','w11-1']);
    expect(new Set(campaignStages.map(l=>l.id)).size).toBe(168);
});
it('débloque chaque niveau uniquement après tous ses prédécesseurs, dans les onze mondes',()=>{const s=fresh();for(let i=0;i<campaignStages.length;i++){const l=campaignStages[i];expect(campaignFrontier(s).id).toBe(l.id);expect(campaignStageUnlocked(s,l.id)).toBe(true);if(i+1<campaignStages.length)expect(campaignStageUnlocked(s,campaignStages[i+1].id)).toBe(false);expect(campaignWorldUnlocked(s,l.world)).toBe(true);if(l.kind==='equation')s.results[l.id]=r;else if(l.kind==='system')s.systems.results[l.id]=r;else if(l.kind==='curve')s.curves.results[l.id]=r;else s.functions.results[l.id]=r;}expect(campaignCompleted(s)).toBe(168);expect(campaignStars(s)).toBe(168);expect(campaignWorldUnlocked(s,11)).toBe(false);expect(campaignStageUnlocked(s,'unknown')).toBe(false);});
it('préserve les étoiles anciennes sans permettre de contourner les mondes précédents',()=>{const s=fresh();s.systems.results.s1={stars:3,moves:2,errors:0,hints:0};s.systems.results.s20={stars:3,moves:10,errors:0,hints:0};s.curves.results.c1={stars:3,moves:30,errors:0,hints:0};const saved=decode(JSON.stringify(s));expect(campaignStars(saved)).toBe(9);expect(worldUnlocked(saved,6)).toBe(false);expect(campaignStageUnlocked(saved,'s1')).toBe(false);expect(campaignStageUnlocked(saved,'s20')).toBe(false);expect(campaignStageUnlocked(saved,'c1')).toBe(false);expect(saved.systems.results.s20.stars).toBe(3);});
it('un trou dans un ancien profil ne débloque pas un monde ultérieur',()=>{const s=fresh();for(const l of campaignStages){if(l.kind==='equation')s.results[l.id]=r;else if(l.kind==='system')s.systems.results[l.id]=r;}delete s.results['w1-2'];expect(levelUnlocked(s,'w1-3')).toBe(false);expect(worldUnlocked(s,5)).toBe(false);expect(worldUnlocked(s,6)).toBe(false);expect(campaignWorldUnlocked(s,8)).toBe(false);});

it('retrouve les anciens systèmes et les étoiles de Lambert après les nouveaux prérequis',()=>{
    const s = fresh();
    for (const stage of campaignStages) {
        if (stage.kind === 'equation') s.results[stage.id] = r;
        if (stage.kind === 'function' && stage.index < 12) s.functions.results[stage.id] = r;
    }
    s.systems.results.s1 = {...r, stars:3};
    const saved = decode(JSON.stringify(s));
    expect(campaignFrontier(saved).id).toBe('w10-13');
    expect(campaignStageUnlocked(saved,'s1')).toBe(false);
    expect(saved.functions.results['w11-12'].stars).toBe(1);
    for (let i=13;i<=21;i++) saved.functions.results[`w10-${i}`] = r;
    expect(campaignStageUnlocked(saved,'s1')).toBe(true);
    expect(saved.systems.results.s1.stars).toBe(3);
    expect(campaignFrontier(saved).id).toBe('s2');
});
