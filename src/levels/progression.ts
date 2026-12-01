import { functionLevels } from '../functions/levels';
import { campaign, worlds, type World } from './campaign';
import { curveCampaignWorld, curveLevels } from '../curves/levels';
import { systemCampaignWorlds, systemLevels } from '../systems/levels';
import { complexCampaignWorld, complexLevels } from '../complex/levels';
interface Progress {results:Record<string,{stars:number}>;systems:{results:Record<string,{stars:number}>};curves:{results:Record<string,{stars:number}>};functions:{results:Record<string,{stars:number}>};complex:{results:Record<string,{stars:number}>}}
export interface CampaignStage {id:string;world:number;index:number;title:string;kind:'equation'|'system'|'curve'|'function'|'complex'}
export const equationCampaignWorlds: readonly number[] = [0, 1, 2, 3, 4, 6];
export const campaignWorlds:World[]=[...worlds.slice(0, 5),
 {name:'Systèmes · 2 × 2',subtitle:'Deux inconnues, plusieurs chemins',symbol:'2×2',color:'#80ddcd',rule:'Substitue ou combine les lignes pour libérer les deux inconnues.',example:''},
 worlds[5],
 {name:'Exponentielles et logarithmes',subtitle:'Applique la fonction réciproque',symbol:'eˣ',color:'#9fe9a6',rule:'Applique ln aux deux membres positifs ou exp aux deux membres pour éliminer un logarithme. Vérifie le domaine.',example:'2eˣ = 3'},
 {name:'Second degré complexe',subtitle:'Complète le carré dans ℂ',symbol:'ℂ',color:'#f0abdb',
    rule:'Complète le carré, puis trouve les deux racines ou la racine double. Dans ℂ, i² = −1.',example:'z² + 9 = 0'},
 {name:'Systèmes · 3 × 3',subtitle:'Une ligne de plus, les mêmes gestes',symbol:'3×3',color:'#a9b7ff',rule:'Substitue et combine trois équations, puis conclus exactement.',example:''},
 {name:'Systèmes · second degré',subtitle:'Cercles, paraboles et autres rencontres',symbol:'xy²',color:'#ffb6d0',rule:'Élimine une inconnue, résous les équations obtenues et vérifie tous les couples.',example:''},
 {name:'Lambert W',subtitle:'Étudie les branches réelles',symbol:'W',color:'#b8b2ff',rule:'Ramène le produit à u eᵘ = z. Compare z à −1/e et à 0, puis tiens compte du domaine pour choisir les branches.',example:'x eˣ = −1/4'}
];
export const campaignStages: CampaignStage[] = [
    ...campaign.map(l => ({ id: l.id, world: equationCampaignWorlds[l.world], index: l.index, title: l.title, kind: 'equation' as const })),
    ...functionLevels.map(l => ({ id: l.id, world: l.world, index: l.index, title: l.title, kind: 'function' as const })),
    ...systemLevels.map(l => ({ id: l.id, world: systemCampaignWorlds[l.world],
        index: systemLevels.filter(s => s.world === l.world).indexOf(l), title: l.title, kind: 'system' as const })),
    ...curveLevels.map((l, index) => ({ id: l.id, world: curveCampaignWorld, index, title: l.title, kind: 'curve' as const })),
    ...complexLevels.map(l => ({ id: l.id, world: complexCampaignWorld, index: l.index, title: l.title, kind: 'complex' as const }))
].sort((a, b) => a.world - b.world || a.index - b.index);
export const campaignStageCount=campaignStages.length;
export const campaignStarCount=campaignStageCount*3;
export const stageResult = (s: Progress, l: CampaignStage) => l.kind === 'equation' ? s.results[l.id] : s[l.kind === 'curve' ? 'curves' :
    l.kind === 'system' ? 'systems' : l.kind === 'function' ? 'functions' : 'complex'].results[l.id];
export const campaignCompleted=(s:Progress)=>campaignStages.filter(l=>stageResult(s,l)).length;
export const campaignStars=(s:Progress)=>campaignStages.reduce((total,l)=>total+(stageResult(s,l)?.stars??0),0);
export const campaignFrontier=(s:Progress)=>campaignStages.find(l=>!stageResult(s,l))??campaignStages[0];
export const campaignWorldUnlocked=(s:Progress,w:number)=>Number.isInteger(w)&&w>=0&&w<campaignWorlds.length&&campaignStages.filter(l=>l.world<w).every(l=>!!stageResult(s,l));
export function campaignStageUnlocked(s:Progress,id:string):boolean{const i=campaignStages.findIndex(l=>l.id===id);return i>=0&&campaignStages.slice(0,i).every(l=>!!stageResult(s,l));}
