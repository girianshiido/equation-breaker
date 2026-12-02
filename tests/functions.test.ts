import { expect, it } from 'vitest';
import { affine, apply, argumentDivisor, compareLambertMinimum, exponential, lambertExponent, lambertProductArgument, lambertSubstitution, realBranches, solution, terminal, type Action, type State, type Value } from '../src/functions/engine';
import { exponentialWorld, functionLevels, generatedFunction, getFunctionLevel, lambertWorld, type FunctionLevel } from '../src/functions/levels';
import { decodeFunctions, finishFunctionDraft, freshFunctions, newSnapshot, replay, saveFunctionDraft } from '../src/functions/save';
import { equationHTML, reductionHTML, valueHTML } from '../src/functions/render';
import { one, rat, str, zero, type Rational } from '../src/math/rational';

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

it('réduit les divisions symboliques par −1 et −2 après le dépôt', () => {
    const before = run(find('w10-6'), ['exp', 'transpose']);
    const after = apply(before, 'divide');
    expect(reductionHTML(before, after, 'divide')?.[1]).toContain('</span><span>−1</span></span>');
    const text = (html: string) => html.replace(/<[^>]*>/g, '');
    expect(text(equationHTML(after)![1])).toBe('4−e−2');
    expect(text(valueHTML(solution(after)![0]))).toBe('4−e−2');
    const fraction = equationHTML(run(find('w10-16'), ['transpose','divide','exp','transpose','divide']))![1];
    expect(fraction).toMatch(/^<span class="fraction"><span>5.*<\/span><span>2<\/span><\/span>$/);
    expect(text(fraction)).toBe('5−e−22');
    expect(valueHTML(solution(run(find('w10-4'), ['divide','exp','transpose','divide']))![0])).toContain('class="fraction"');
});

it('déplace les termes dans les deux sens et valide x dans l’un ou l’autre membre', () => {
    const level = find('w10-9');
    const leftPath: Action[] = ['ln','move-right-x','move-left-constant','divide'];
    const rightPath: Action[] = ['ln','move-left-x','move-right-constant','divide'];
    expect(run(level, leftPath.slice(0, -1))).toMatchObject({ left: affine(2), right: affine(0, 5) });
    expect(run(level, rightPath.slice(0, -1))).toMatchObject({ left: affine(0, -5), right: affine(-2) });
    for (const events of [leftPath, rightPath, ['ln','gather','transpose','divide'] as Action[]]) {
        expect(solution(run(level, events))).toEqual([{ kind: 'rational', q: rat(5, 2) }]);
        const draft = { ...newSnapshot(level), events, moves: events.length };
        expect(decodeFunctions({ active: draft }).active).toEqual(draft);
    }
});

it('accepte uniquement le rejet d’une valeur hors du domaine du logarithme', () => {
    const zeroLevel = find('w10-5');
    expect(() => apply(zeroLevel.equation,'ln')).toThrow(/positive/);
    expect(solution(apply(zeroLevel.equation,'empty'))).toEqual([]);
    const moves: Action[] = ['exp','move-right-x','move-left-constant','divide'];
    expect(() => apply(run(find('w10-11'), moves.slice(0,-1)), 'empty')).toThrow();
    const beforeDivision = run(find('w10-11'), moves.slice(0,-1));
    const minusGrip = equationHTML(beforeDivision, true)![0];
    expect(minusGrip).toContain('data-fn-grip="divide"');
    expect(minusGrip).toContain('aria-label="Saisir le coefficient −1"');
    const outside = apply(beforeDivision, 'divide');
    expect(solution(outside)).toBeNull();
    expect(solution(apply(outside,'empty'))).toEqual([]);
    const inside = run(find('w10-10'), moves);
    expect(() => apply(inside, 'empty')).toThrow(/respecte le domaine/);
    expect(solution(inside)).toEqual([{kind:'rational',q:rat(2)}]);
    const singleLog = run(find('w10-2'), ['exp']);
    expect(() => apply(singleLog, 'empty')).toThrow(/respecte le domaine/);
});

it('détermine les branches réelles sans calcul flottant et déduplique le minimum', () => {
    expect(compareLambertMinimum(exponential(rat(-1),rat(-1)))).toBe(0);
    expect(realBranches(exponential(rat(-1,4)))).toEqual(['-1','0']);
    expect(realBranches(exponential(rat(-1,2)))).toEqual([]);
    expect(realBranches(exponential(rat(0)))).toEqual(['0']);
    expect(realBranches(exponential(rat(-2),rat(-3)))).toEqual(['-1','0']);
    expect(realBranches(exponential(rat(-1,4)),'lower')).toEqual(['-1']);
    expect(realBranches(exponential(rat(-1,4)),'upper')).toEqual(['0']);
    expect(() => run(find('w11-3'), ['branches-0'])).toThrow(/nombre à droite/);
    expect(() => run(find('w11-12'), ['branches-both'])).toThrow(/restriction affichée/);
    for (const branch of ['branches-0','branches--1','branches-both'] as const) {
        expect(solution(run(find('w11-4'), [branch,'transpose','divide','confirm']))).toEqual([{kind:'rational',q:rat(0)}]);
    }
});

it('applique W directement à x et reprend les parties qui posaient u = x', () => {
    const level = find('w11-1');
    expect(lambertProductArgument(level.equation)).toEqual(affine(1));
    const values = solution(run(level, ['branches-0','confirm']));
    expect(values).toEqual([{ kind: 'w', branch: '0', z: exponential(rat(1)) }]);
    expect(solution(run(level, ['normalize','branches-0','confirm']))).toEqual(values);
    expect(lambertProductArgument(find('w11-6').equation)).toEqual(affine(2,-1));
    expect(() => run(find('w11-7'), ['branches-0'])).toThrow();
});

it('décompose puis transfère les facteurs constants sans changer les solutions', () => {
    const level = find('w11-7');
    const split = run(level, ['split-lambert-exponent']);
    expect(split).toMatchObject({ kind: 'lambert-factors', u: affine(1,2), shift: rat(-3), right: exponential(rat(1)) });
    expect(apply(split,'move-lambert-exponential')).toMatchObject({ kind: 'lambert', u: affine(1,2), z: exponential(rat(1),rat(3)) });
    const events: Action[] = ['split-lambert-exponent','move-lambert-exponential','branches-0','transpose','confirm'];
    const draft = { ...newSnapshot(level), events, moves: 4 };
    expect(decodeFunctions({active:draft}).active).toEqual(draft);
    expect(solution(run(level, events))?.map(evaluate)[0]).toBeCloseTo(evaluate({kind:'w',branch:'0',z:exponential(rat(1),rat(3))})-2);

    const scaled = find('w11-11');
    expect(() => run(scaled, ['split-lambert-exponent'])).toThrow();
    expect(() => run(scaled, ['lambert-scale:1'])).toThrow(/coefficient/);
    const a = run(scaled, ['lambert-scale:2','split-lambert-exponent','move-lambert-scalar','move-lambert-exponential']);
    const b = run(scaled, ['lambert-scale:2','split-lambert-exponent','move-lambert-exponential','move-lambert-scalar']);
    expect(a).toEqual(b);
    expect(a).toEqual(run(scaled, ['normalize']));
});

const elementaryPaths: Action[][] = [
    ['ln','move-log'], ['exp'], ['transpose','divide','ln','transpose','divide'],
    ['divide','exp','transpose','divide'], ['empty'], ['exp','transpose','divide'],
    ['transpose','divide','empty'], ['divide','ln','transpose','divide'],
    ['ln','move-right-x','move-left-constant','divide'], ['exp','move-right-x','move-left-constant','divide'],
    ['exp','move-right-x','move-left-constant','divide','empty'], ['transpose','divide','exp','transpose','divide'],
    ['transpose','divide','ln','transpose','divide'], ['exp','move-right-x','move-left-constant','divide','empty'],
    ['ln','move-right-x','move-left-constant','divide'], ['transpose','divide','exp','transpose','divide'],
    ['transpose','divide','empty'], ['exp','move-right-x','move-left-constant','divide'],
    ['exp','move-right-x','move-left-constant','divide'], ['divide','ln','transpose','divide'],
    ['exp','move-right-x','move-left-constant','divide','empty']
];
const lambertChoices: Action[] = ['branches-0','branches-0','branches-both','branches-both','empty','branches-0',
    'branches-0','branches-both','branches-both','branches-0','branches-both','branches--1',
    'branches-0','branches-0','branches-both','empty','branches-0','branches-both','branches-0','branches--1','branches-0'];

function solveLevel(level: FunctionLevel): Value[] {
    let state: State;
    if (level.world === exponentialWorld && level.seed === undefined) state = run(level, elementaryPaths[level.index]);
    else if (level.world === exponentialWorld) {
        const { equation } = level;
        if (equation.kind === 'pair') {
            const actions: Action[] = [equation.fn === 'ln' ? 'exp' : 'ln', 'move-right-x'];
            if (equation.left.b.n) actions.push('move-left-constant');
            state = run(level, actions);
            if (state.kind !== 'arguments') throw Error('Expected affine arguments');
            if (argumentDivisor(state)) state = apply(state, 'divide');
            if (!solution(state)) state = apply(state, 'empty');
        }
        else {
            const actions: Action[] = [];
            if (equation.offset.n) actions.push('transpose');
            if (equation.factor.n !== equation.factor.d) actions.push('divide');
            const isolated = run(level,actions);
            if (isolated.kind !== 'outer') throw Error('Expected outer');
            state = apply(isolated, equation.atom.kind === 'ln' ? 'exp' : isolated.right.q.n <= 0n ? 'empty' : 'ln');
        }
    } else {
        const eq = level.equation;
        if (eq.kind !== 'outer' || eq.atom.kind !== 'product') throw Error('Expected a product');
        state = eq;
        if (!zero(eq.offset)) state = apply(state, 'transpose');
        if (!one(eq.factor)) state = apply(state, 'divide');
        if (!lambertProductArgument(state) && !lambertExponent(state))
            state = apply(state, `lambert-scale:${str(lambertSubstitution(eq.atom).p)}`);
        if (lambertExponent(state)) state = apply(state, 'split-lambert-exponent');
        if (state.kind === 'lambert-factors' && !one(state.factor)) state = apply(state, 'move-lambert-scalar');
        if (state.kind === 'lambert-factors' && !zero(state.shift)) state = apply(state, 'move-lambert-exponential');
        state = apply(state,lambertChoices[level.index]);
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
it('résout les 42 niveaux et 128 variantes, avec vérification indépendante des racines', () => {
    const rootCounts = {
        [exponentialWorld]: [1,1,1,1,0,1,0,1,1,1,0,1,1,0,1,1,0,1,1,1,0],
        [lambertWorld]: [1,1,2,1,0,1,1,2,2,1,2,1,1,1,2,0,1,1,1,1,1]
    };
    const variants = ([exponentialWorld,lambertWorld] as const).flatMap(world=>Array.from({length:64},(_,i)=>generatedFunction(world,i)));
    for (const level of [...functionLevels,...variants]) {
        const roots = solveLevel(level);
        expect(roots, level.id).toHaveLength(rootCounts[level.world][level.index]);
        roots.forEach(root => checkRoot(level,root));
    }
});

it('reconstitue les anciennes équations du laboratoire à partir des mêmes graines', () => {
    for (const [prefix, world] of [[9, exponentialWorld], [10, lambertWorld]] as const) {
        for (let seed = 0; seed < 32; seed++) {
            const previous = getFunctionLevel(`fn1-${prefix}-${seed}`)!;
            expect(previous.world).toBe(world);
            expect(previous.index).toBeLessThan(12);
            expect(decodeFunctions({ active: newSnapshot(previous) }).active?.level).toBe(previous.id);
            const current = generatedFunction(world, seed);
            expect(getFunctionLevel(current.id)).toEqual(current);
        }
    }
});

it('garde la partie Lambert en pause quand le joueur complète le monde des exponentielles', () => {
    const data = freshFunctions();
    const lambert = find('w11-1'), exponentials = find('w10-21');
    const oldDraft = {...newSnapshot(lambert), events:['branches-0'] as Action[], moves:1};
    saveFunctionDraft(data, lambert, oldDraft);
    saveFunctionDraft(data, exponentials, newSnapshot(exponentials));
    const restored = decodeFunctions(JSON.parse(JSON.stringify(data)));
    expect(restored.active?.level).toBe(exponentials.id);
    expect(restored.paused).toEqual(oldDraft);
    finishFunctionDraft(restored);
    expect(restored.active).toEqual(oldDraft);
    expect(restored.paused).toBeUndefined();
});

it('rejoue les opérations et rejette une sélection de branche inventée', () => {
    const level = find('w11-3');
    const draft = { ...newSnapshot(level), events: ['branches-both','transpose','confirm'], moves: 2 };
    expect(decodeFunctions({active:draft}).active).toEqual(draft);
    expect(decodeFunctions({active:{ ...draft, events: ['branches-0'] }}).active).toBeNull();
    const previous = { level: level.id, events: ['normalize','branches-both','confirm'] as Action[], moves: 2, errors: 0, hints: 0 };
    expect(decodeFunctions({ active: previous }).active).toEqual(previous);
    expect(replay(level, previous)[0]).toMatchObject({ atom: { linear: affine(1), exponent: affine(1) } });
});
