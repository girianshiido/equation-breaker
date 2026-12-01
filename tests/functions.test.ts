import { expect, it } from 'vitest';
import { apply, compareLambertMinimum, exponential, realBranches, solution, terminal, type Action, type State, type Value } from '../src/functions/engine';
import { functionLevels, generatedFunction, type FunctionLevel } from '../src/functions/levels';
import { decodeFunctions, newSnapshot } from '../src/functions/save';
import { rat, type Rational } from '../src/math/rational';

const run = (level: FunctionLevel, actions: Action[]): State => actions.reduce<State>(apply, level.equation);
const find = (id: string) => functionLevels.find(level => level.id === id)!;
const numeric = (q: Rational) => Number(q.n) / Number(q.d);
function evaluate(value: Value): number {
    switch (value.kind) {
        case 'rational': return numeric(value.q);
        case 'exp': return Math.exp(numeric(value.r));
        case 'ln': return Math.log(numeric(value.q));
        case 'add': return evaluate(value.body) + numeric(value.q);
        case 'divide': return evaluate(value.body) / numeric(value.q);
        case 'w': {
            const z = numeric(value.z.q) * Math.exp(numeric(value.z.r));
            let left = value.branch === '0' ? -1 : -100;
            let right = value.branch === '0' ? 100 : -1;
            for (let i = 0; i < 120; i++) {
                const mid = (left + right) / 2;
                if ((mid * Math.exp(mid) < z) === (value.branch === '0')) left = mid;
                else right = mid;
            }
            return (left + right) / 2;
        }
    }
}

it('permet les deux premières démarches et calcule les mêmes solutions symboliques', () => {
    const level = find('w10-1');
    const direct = apply(level.equation, 'ln');
    expect(direct.kind).toBe('log-difference');
    expect(solution(apply(direct, 'move-log'))).toEqual([{kind:'ln',q:rat(3,2)}]);
    expect(solution(run(level, ['divide', 'ln']))).toEqual([{kind:'ln',q:rat(3,2)}]);
    expect(solution(run(find('w10-3'), ['transpose','divide','ln','transpose','divide']))?.map(evaluate)[0]).toBeCloseTo((1-Math.log(3))/2);
    expect(solution(run(find('w10-4'), ['divide','exp','transpose','divide']))?.map(evaluate)[0]).toBeCloseTo((3+Math.exp(2/5))/2);
});

it('refuse la conclusion prématurée et rejette une racine hors du domaine du logarithme', () => {
    const zeroLevel = find('w10-5');
    expect(() => apply(zeroLevel.equation,'ln')).toThrow(/positive/);
    expect(solution(apply(zeroLevel.equation,'empty'))).toEqual([]);
    const outside = run(find('w10-11'), ['exp','gather','transpose','divide']);
    expect(solution(outside)).toBeNull();
    expect(solution(apply(outside,'empty'))).toEqual([]);
});

it('détermine les branches réelles sans calcul flottant et déduplique le minimum', () => {
    expect(compareLambertMinimum(exponential(rat(-1),rat(-1)))).toBe(0);
    expect(realBranches(exponential(rat(-1,4)))).toEqual(['-1','0']);
    expect(realBranches(exponential(rat(-1,2)))).toEqual([]);
    expect(realBranches(exponential(rat(0)))).toEqual(['0']);
    expect(realBranches(exponential(rat(-2),rat(-3)))).toEqual(['-1','0']);
    expect(realBranches(exponential(rat(-1,4)),'lower')).toEqual(['-1']);
    expect(realBranches(exponential(rat(-1,4)),'upper')).toEqual(['0']);
    expect(() => run(find('w11-3'), ['normalize','branches-0'])).toThrow(/restriction/);
    expect(() => run(find('w11-12'), ['normalize','branches-both'])).toThrow();
    for (const branch of ['branches-0','branches--1','branches-both'] as const) {
        expect(solution(run(find('w11-4'), ['normalize',branch,'confirm']))).toEqual([{kind:'rational',q:rat(-1)}]);
    }
});

const elementaryPaths: Action[][] = [
    ['ln','move-log'], ['exp'], ['transpose','divide','ln','transpose','divide'],
    ['divide','exp','transpose','divide'], ['empty'], ['exp','transpose','divide'],
    ['transpose','divide','empty'], ['divide','ln','transpose','divide'],
    ['ln','gather','transpose','divide'], ['exp','gather','transpose','divide'],
    ['exp','gather','transpose','divide','empty'], ['transpose','divide','exp','transpose','divide']
];
const lambertChoices: Action[] = ['branches-0','branches-0','branches-both','branches-both','empty','branches-0',
    'branches-0','branches-both','branches-both','branches-0','branches-both','branches--1'];

function solveLevel(level: FunctionLevel): Value[] {
    let state: State;
    if (level.world === 9 && level.seed === undefined) state = run(level, elementaryPaths[level.index]);
    else if (level.world === 9) {
        const { equation } = level;
        if (equation.kind === 'pair') state = run(level,[equation.fn === 'ln' ? 'exp' : 'ln','gather']);
        else {
            const actions: Action[] = [];
            if (equation.offset.n) actions.push('transpose');
            if (equation.factor.n !== equation.factor.d) actions.push('divide');
            const isolated = run(level,actions);
            if (isolated.kind !== 'outer') throw Error('Expected outer');
            state = apply(isolated, equation.atom.kind === 'ln' ? 'exp' : isolated.right.q.n <= 0n ? 'empty' : 'ln');
        }
    } else {
        const actions: Action[] = level.index === 9 ? ['transpose','divide'] : [];
        state = run(level, [...actions,'normalize',lambertChoices[level.index]]);
    }
    for (let n = 0; n < 7; n++) {
        const roots = solution(state);
        if (roots) return roots;
        const line = state.kind === 'cases' ? state.lines[state.active] : state;
        if (line.kind !== 'linear') break;
        state = apply(state, line.left.b.n ? 'transpose' : !terminal(line) ? 'divide' : line.rejection ? 'empty' : 'confirm');
    }
    throw Error(level.id + ' did not finish');
}
const affineValue = (f: {a:Rational;b:Rational}, x:number) => numeric(f.a)*x + numeric(f.b);
function checkRoot(level: FunctionLevel, value: Value) {
    const x = evaluate(value);
    const eq = level.equation;
    if (eq.kind === 'pair') {
        const fn = eq.fn === 'ln' ? Math.log : Math.exp;
        expect(fn(affineValue(eq.left,x)),level.id).toBeCloseTo(fn(affineValue(eq.right,x)),8);
    } else {
        const atom = eq.atom;
        const left = atom.kind === 'product' ? affineValue(atom.linear,x) * Math.exp(affineValue(atom.exponent,x)) :
            (atom.kind === 'exp' ? Math.exp : Math.log)(affineValue(atom.argument,x));
        expect(numeric(eq.factor)*left + numeric(eq.offset),level.id).toBeCloseTo(numeric(eq.right.q) * Math.exp(numeric(eq.right.r)),8);
        if (atom.kind === 'product' && eq.region === 'lower') expect(affineValue(atom.exponent,x)).toBeLessThanOrEqual(-1);
        if (atom.kind === 'product' && eq.region === 'upper') expect(affineValue(atom.exponent,x)).toBeGreaterThanOrEqual(-1);
    }
}
it('résout les 24 niveaux et 128 variantes, avec vérification indépendante des racines', () => {
    const rootCounts = [1,1,1,1,0,1,0,1,1,1,0,1, 1,1,2,1,0,1,1,2,2,1,2,1];
    const variants = [9,10].flatMap(world=>Array.from({length:64},(_,i)=>generatedFunction(world as 9|10,i)));
    for (const level of [...functionLevels,...variants]) {
        const roots = solveLevel(level);
        expect(roots, level.id).toHaveLength(rootCounts[level.index + (level.world === 9 ? 0 : 12)]);
        roots.forEach(root => checkRoot(level,root));
    }
});

it('rejoue les opérations et rejette une sélection de branche inventée', () => {
    const level = find('w11-3');
    const draft = { ...newSnapshot(level), events: ['normalize','branches-both','confirm'], moves: 2 };
    expect(decodeFunctions({active:draft}).active).toEqual(draft);
    expect(decodeFunctions({active:{ ...draft, events: ['normalize', 'branches-0'] }}).active).toBeNull();
});
