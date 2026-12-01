import { add, mul, rat, type Rational } from '../math/rational';
import { rng } from '../levels/generator';
import { affine, exponential, type Affine, type Atom, type FunctionName, type Initial, type Region } from './engine';

export const exponentialWorld = 7;
export const lambertWorld = 11;
export type FunctionWorld = typeof exponentialWorld | typeof lambertWorld;
export const isFunctionWorld = (world: number): world is FunctionWorld => world === exponentialWorld || world === lambertWorld;
export type FunctionLevel = { id: string; world: FunctionWorld; index: number; title: string; equation: Initial; budget: number; seed?: number };
const fn = (kind: FunctionName, a: number, b = 0): Atom => ({ kind, argument: affine(a, b) });
const outer = (atom: Atom, right: Rational, factor = 1, offset = 0, power = 0, region?: Region): Initial =>
    ({ kind: 'outer', atom, region, factor: rat(factor), offset: rat(offset), right: exponential(right, rat(power)) });
const pair = (kind: FunctionName, a: number, b: number, c: number, d: number): Initial =>
    ({ kind: 'pair', fn: kind, left: affine(a,b), right: affine(c,d) });
const product = (a: number, b: number, c: number, d: number): Atom =>
    ({ kind: 'product', linear: affine(a,b), exponent: affine(c,d) });

const elementary: [string, Initial][] = [
    ['Le premier logarithme', outer(fn('exp', 1), rat(3), 2)],
    ['Le retour de l’exponentielle', outer(fn('ln', 1), rat(2))],
    ['L’exposant décalé', outer(fn('exp', 2, -1), rat(8), 3, 7)],
    ['Le domaine du logarithme', outer(fn('ln', 2, -3), rat(2), 5)],
    ['Atteindre zéro', outer(fn('exp', 1), rat(0))],
    ['Le logarithme peut être négatif', outer(fn('ln', -1, 4), rat(-2))],
    ['Un membre droit négatif', outer(fn('exp', 2, 1), rat(3), 2, 5)],
    ['Le facteur négatif', outer(fn('exp', -3, 2), rat(-8), -2)],
    ['Deux exponentielles', pair('exp', 3, -1, 1, 4)],
    ['Deux logarithmes', pair('ln', 1, 1, -2, 7)],
    ['Un candidat hors domaine', pair('ln', 1, -3, 2, -5)],
    ['Retrouver un rationnel', outer(fn('ln', 3, -2), rat(4), 2, 4)],
    ['Remonter l’exponentielle', outer(fn('exp', 3, 1), rat(6), 2, -4)],
    ['Deux arguments négatifs', pair('ln', 3, 4, 1, -2)],
    ['Comparer deux exposants', pair('exp', 2, 3, 5, -1)],
    ['Un argument décroissant', outer(fn('ln', -2, 5), rat(-5), 4, 3)],
    ['Retrouver zéro', outer(fn('exp', 1, -2), rat(4), -3, 4)],
    ['Deux contraintes à respecter', pair('ln', 2, -1, -1, 7)],
    ['Tester la valeur nulle', pair('ln', 1, 1, 2, 1)],
    ['Un logarithme négatif à droite', outer(fn('exp', -2, 3), rat(2), 7)],
    ['Sur la frontière du domaine', pair('ln', 1, -2, 2, -4)]
];

const lambert: [string, Initial][] = [
    ['Le premier W', outer(product(1,0,1,0), rat(1))],
    ['Le facteur devant le produit', outer(product(1,0,1,0), rat(3), 2)],
    ['Deux branches réelles', outer(product(1,1,1,1), rat(-1,4))],
    ['Au point de jonction', outer(product(2,-1,2,-1), rat(-1),1,0,-1)],
    ['Sous le minimum', outer(product(1,0,1,0), rat(7), -1, 5)],
    ['La branche principale seule', outer(product(2,-1,2,-1), rat(-1,4), 1, 0, 0, 'upper')],
    ['Décaler l’exposant', outer(product(1,2,1,-1), rat(1))],
    ['Changer l’échelle', outer(product(1,0,2,0), rat(-1,10))],
    ['Un coefficient négatif', outer(product(1,0,-1,0), rat(1,5))],
    ['L’argument nul', outer(product(1,-1,1,-1), rat(2), 3, 2)],
    ['Deux racines après réduction', outer(product(2,-1,4,1), rat(-1))],
    ['La branche inférieure seule', outer(product(1,-2,1,-2), rat(-1,4), 1, 0, 0, 'lower')],
    ['Diviser avant de choisir', outer(product(1,1,1,1), rat(2), 4)],
    ['Un décalage positif', outer(product(1,-4,1,-1), rat(1))],
    ['Une échelle négative', outer(product(1,1,-2,1), rat(1,10))],
    ['Un décalage fractionnaire', outer(product(2,3,1,1), rat(-1))],
    ['Le produit s’annule', outer(product(1,3,1,3), rat(7), -2, 7)],
    ['Le minimum après changement d’échelle', outer(product(1,1,2,2), rat(-1,2), 1, 0, -1)],
    ['La restriction supérieure', outer(product(2,1,2,1), rat(-1,8), 1, 0, 0, 'upper')],
    ['La restriction après décomposition', outer(product(1,-2,2,-1), rat(-1,4), 1, 0, 0, 'lower')],
    ['De la mise en forme à la solution', outer(product(2,-1,-1,3), rat(1), 3, 2)]
];

const previousLambertEquations: Partial<Record<number, Initial>> = {
    1: outer(product(1,0,1,0), rat(0)),
    2: outer(product(1,0,1,0), rat(-1,4)),
    3: outer(product(1,0,1,0), rat(-1), 1, 0, -1),
    4: outer(product(1,0,1,0), rat(-1,2)),
    9: outer(product(1,-1,1,-1), rat(5), 3, 2),
    11: outer(product(1,0,1,0), rat(-1,4), 1, 0, 0, 'lower')
};

export const functionLevels: FunctionLevel[] = [
    ...elementary.map(([title,equation], index) => ({ id: `w10-${index+1}`, world: exponentialWorld, index, title, equation, budget: 8 } as const)),
    ...lambert.map(([title,equation], index) => ({ id: `w11-${index+1}`, world: lambertWorld, index, title, equation, budget: 12 } as const))
];

function generate(world: FunctionWorld, seed: number, generation: 1 | 2, previous = false): FunctionLevel {
    const draw = rng(seed);
    const levels = functionLevels.filter(level => level.world === world && (generation === 2 || level.index < 12));
    const base = levels[Math.floor(draw() * levels.length)];
    const shift = Math.floor(draw() * 8) + 1;
    const translated = (f: Affine): Affine => ({ ...f, b: add(f.b, mul(f.a, rat(shift))) });
    const eq = (previous && world === lambertWorld ? previousLambertEquations[base.index] : undefined) ?? base.equation;
    let equation: Initial;
    if (eq.kind === 'pair') equation = { ...eq, left: translated(eq.left), right: translated(eq.right) };
    else {
        const atom = eq.atom.kind === 'product'
            ? { ...eq.atom, linear: translated(eq.atom.linear), exponent: translated(eq.atom.exponent) }
            : { ...eq.atom, argument: translated(eq.atom.argument) };
        equation = { ...eq, atom };
    }
    const worldKey = world === exponentialWorld ? 9 : 10;
    return { ...base, id: `fn${generation}-${worldKey}-${seed >>> 0}`, seed, equation };
}

export const generatedFunction = (world: FunctionWorld, seed: number): FunctionLevel => generate(world, seed, 2);

export function previousFunctionEquation(level: FunctionLevel): Initial {
    if (level.world !== lambertWorld || !previousLambertEquations[level.index]) return level.equation;
    if (level.seed !== undefined)
        return level.id.startsWith('fn1-') ? generate(level.world, level.seed, 1, true).equation : level.equation;
    return previousLambertEquations[level.index]!;
}

export function getFunctionLevel(id: string): FunctionLevel | undefined {
    const match = /^fn([12])-(9|10)-(0|[1-9]\d{0,9})$/.exec(id);
    if (match && Number(match[3]) <= 0xffffffff)
        return generate(match[2] === '9' ? exponentialWorld : lambertWorld, Number(match[3]), match[1] === '1' ? 1 : 2);
    return functionLevels.find(level => level.id === id);
}
