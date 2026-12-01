import { rat } from '../math/rational';
import { rng } from '../levels/generator';
import type { Quadratic } from './engine';
import { gAdd, gMul, gSub, gaussian, type Gaussian } from './numbers';

export const complexCampaignWorld = 8;
export type ComplexLevel = { id: string; index: number; title: string; equation: Quadratic; budget: number; seed?: number };
const real = (a: number, b: number, c: number, right = 0): Quadratic =>
    ({ a: gaussian(a), b: gaussian(b), c: gaussian(c), right: gaussian(right) });
function fromSquare(a: Gaussian, shift: Gaussian, radicand: Gaussian): Quadratic {
    return { a, b: gMul(gaussian(2), gMul(a, shift)), c: gMul(a, gSub(gMul(shift, shift), radicand)), right: gaussian() };
}
const definitions: [string, Quadratic][] = [
    ['Le premier carré imaginaire', real(1, 0, 9)],
    ['Une racine imaginaire exacte', real(1, 0, 2)],
    ['Des racines bien réelles', real(1, 0, -16)],
    ['Un carré à compléter', real(1, 2, 5)],
    ['Deux solutions conjuguées', real(1, -6, 13)],
    ['Une seule valeur', real(1, 4, 4)],
    ['Deux racines irrationnelles', real(1, -4, -1)],
    ['Diviser puis compléter', real(2, 4, 10)],
    ['Une moitié dans le carré', real(3, -3, 3)],
    ['Un nombre dans chaque membre', real(1, 1, 0, 1)],
    ['Un coefficient négatif', real(-1, 4, -8)],
    ['La partie imaginaire fractionnaire', real(4, 4, 9)],
    ['Dès le premier coefficient', { ...real(1, -1, 3), a: gaussian(rat(1, 2)) }],
    ['À gauche du repère', real(1, 3, 4)],
    ['Un facteur à éliminer', real(5, -20, 25)],
    ['Le terme en z devient imaginaire', fromSquare(gaussian(1), gaussian(0, 1), gaussian(-4))],
    ['Une racine double complexe', fromSquare(gaussian(1), gaussian(1, 1), gaussian())],
    ['Deux racines décalées', fromSquare(gaussian(1), gaussian(1, -1), gaussian(4))],
    ['Deux composantes irrationnelles', fromSquare(gaussian(1, 1), gaussian(rat(1, 2), 1), gaussian(0, 1))],
    ['Un carré vaut 3 + 4i', fromSquare(gaussian(0, -1), gaussian(-1, 1), gaussian(3, 4))],
    ['Une racine carrée complexe', fromSquare(gaussian(2, -1), gaussian(1, -2), gaussian(1, 1))]
];

export const complexLevels: ComplexLevel[] = definitions.map(([title, equation], index) => ({
    id: `cx${index + 1}`, index, title, equation, budget: index <= 2 ? 5 : 8
}));

export function generatedComplex(seed: number): ComplexLevel {
    const draw = rng(seed);
    const base = complexLevels[Math.floor(draw() * complexLevels.length)];
    const shift = gaussian(1 + Math.floor(draw() * 5), base.index >= 15 ? Math.floor(draw() * 3) - 1 : 0);
    const { a, b, c, right } = base.equation;
    return { ...base, id: `cx1-${seed >>> 0}`, seed, equation: { a, right,
        b: gAdd(b, gMul(gaussian(2), gMul(a, shift))),
        c: gAdd(c, gMul(shift, gAdd(b, gMul(a, shift))))
    } };
}

export function getComplexLevel(id: string): ComplexLevel | undefined {
    const seed = /^cx1-(0|[1-9]\d{0,9})$/.exec(id);
    if (seed && Number(seed[1]) <= 0xffffffff) return generatedComplex(Number(seed[1]));
    return complexLevels.find(level => level.id === id);
}
