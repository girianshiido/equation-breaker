import { add, div, equal, mul, neg, one, rat, readRational, str, sub, zero, type Rational } from '../math/rational';

export type Affine = { a: Rational; b: Rational };
export const affine = (a: number, b = 0): Affine => ({ a: rat(a), b: rat(b) });
export type Exponential = { q: Rational; r: Rational }; // q exp(r)
export const exponential = (q: Rational, r = rat(0)): Exponential => ({ q, r: zero(q) ? rat(0) : r });
export type Branch = '0' | '-1';
export type Value =
    | { kind: 'rational'; q: Rational }
    | { kind: 'exp'; r: Rational }
    | { kind: 'ln'; q: Rational }
    | { kind: 'w'; z: Exponential; branch: Branch }
    | { kind: 'add' | 'divide'; body: Value; q: Rational };
export const rational = (q: Rational): Value => ({ kind: 'rational', q });
const logarithm = (q: Rational): Value => one(q) ? rational(rat(0)) : { kind: 'ln', q };
const expValue = (r: Rational): Value => zero(r) ? rational(rat(1)) : { kind: 'exp', r };
const minus = (value: Value, q: Rational): Value => value.kind === 'rational'
    ? rational(sub(value.q, q)) : zero(q) ? value : { kind: 'add', body: value, q: neg(q) };
const quotient = (value: Value, q: Rational): Value => value.kind === 'rational'
    ? rational(div(value.q, q)) : one(q) ? value : { kind: 'divide', body: value, q };

export type FunctionName = 'exp' | 'ln';
export type Atom =
    | { kind: FunctionName; argument: Affine }
    | { kind: 'product'; linear: Affine; exponent: Affine };
export type Region = 'lower' | 'upper';
type Outer = { kind: 'outer'; region?: Region; atom: Atom; factor: Rational; offset: Rational; right: Exponential };
type Pair = { kind: 'pair'; fn: FunctionName; left: Affine; right: Affine };
type Arguments = { kind: 'arguments'; left: Affine; right: Affine; domain?: Affine[] };
type Linear = { kind: 'linear'; left: Affine; right: Value; domain?: Affine[]; rejection?: string };
type LogDifference = { kind: 'log-difference'; left: Affine; factor: Rational; right: Rational };
type Lambert = { kind: 'lambert'; region?: Region; u: Affine; z: Exponential };
type LambertWork = { region?: Region; u: Affine; factor: Rational; right: Exponential };
type LambertExponent = LambertWork & { kind: 'lambert-exponent'; exponent: Affine };
type LambertFactors = LambertWork & { kind: 'lambert-factors'; shift: Rational };
type Cases = { kind: 'cases'; lines: Linear[]; active: number; completed: number[]; branches: Branch[]; region?: Region; u: Affine };
type Impossible = { kind: 'impossible'; reason: string };
export type State = Outer | Pair | Arguments | Linear | LogDifference | LambertExponent | LambertFactors | Lambert | Cases | Impossible;
export type Initial = Outer | Pair;
const argumentMoves = {
    'move-left-x': ['left', 'a', 'right'],
    'move-left-constant': ['left', 'b', 'right'],
    'move-right-x': ['right', 'a', 'left'],
    'move-right-constant': ['right', 'b', 'left']
} as const;
export type ArgumentMove = keyof typeof argumentMoves;
export const isArgumentMove = (action: Action): action is ArgumentMove => Object.hasOwn(argumentMoves, action);
export type Action = 'transpose' | 'divide' | 'ln' | 'exp' | 'normalize'
    | 'move-log' | 'gather' | 'empty' | 'branches-0' | 'branches--1' | 'branches-both'
    | 'case-0' | 'case-1' | 'confirm' | ArgumentMove
    | 'split-lambert-exponent' | 'move-lambert-scalar' | 'move-lambert-exponential' | `lambert-scale:${string}`;

function fail(message: string): never { throw Error(message); }
const logRange = 'Le logarithme réel impose un argument strictement positif.';
const expRange = 'Une exponentielle est toujours strictement positive.';
const isolated = (member: Affine) => one(member.a) && zero(member.b);
export const terminal = (line: Linear) => isolated(line.left);

function sameAffine(a: Affine, b: Affine): boolean {
    return equal(a.a, b.a) && equal(a.b, b.b);
}

export function lambertProductArgument(state: State): Affine | null {
    if (state.kind !== 'outer' || state.atom.kind !== 'product' || !one(state.factor) || !zero(state.offset)) return null;
    return sameAffine(state.atom.linear, state.atom.exponent) ? state.atom.linear : null;
}

export function argumentCandidate(state: Arguments): Rational | null {
    if (isolated(state.left) && zero(state.right.a)) return state.right.b;
    if (isolated(state.right) && zero(state.left.a)) return state.left.b;
    return null;
}

export function argumentDivisor(state: Arguments): Rational | null {
    const a = zero(state.right.a) ? state.left.a : zero(state.left.a) ? state.right.a : rat(0);
    return zero(a) || one(a) ? null : a;
}

function outsideDomain(candidate: Rational, domain?: Affine[]): boolean {
    return domain?.some(f => add(mul(f.a, candidate), f.b).n <= 0n) ?? false;
}

function rejectDomain(outside: boolean): Impossible {
    if (outside) return { kind: 'impossible', reason: logRange };
    return fail('La valeur obtenue respecte le domaine du logarithme.');
}

function compare(a: Rational, b: Rational): number {
    const difference = a.n * b.d - b.n * a.d;
    return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** Compare a negative q exp(r) with −exp(−1) using rational bounds. */
export function compareLambertMinimum(z: Exponential): number {
    if (z.q.n >= 0n) return 1;
    const t = add(z.r, rat(1));
    if (zero(t)) return compare(z.q, rat(-1));
    const positive = t.n > 0n;
    const x = positive ? t : neg(t);
    const target = positive ? div(rat(-1), z.q) : neg(z.q);
    let sum = rat(1);
    let term = rat(1);
    // For x ≥ 0, the Taylor partial sum is a lower bound. After the
    // next term, all subsequent ratios are bounded by x / (n + 2).
    for (let n = 0; n < 128; n++) {
        const lower = compare(sum, target);
        if (lower >= 0) return positive ? -1 : 1;
        const next = div(mul(term, x), rat(n + 1));
        const ratio = div(x, rat(n + 2));
        if (compare(ratio, rat(1)) < 0) {
            const upper = add(sum, div(next, sub(rat(1), ratio)));
            if (compare(upper, target) <= 0) return positive ? 1 : -1;
        }
        term = next;
        sum = add(sum, term);
    }
    return fail('La comparaison exacte dépasse les limites de cet exercice.');
}

export function realBranches(z: Exponential, region?: Region): Branch[] {
    const comparison = compareLambertMinimum(z);
    if (comparison < 0) return [];
    if (region === 'lower') return z.q.n < 0n ? ['-1'] : [];
    if (region === 'upper') return ['0'];
    return comparison > 0 && z.q.n < 0n ? ['-1', '0'] : ['0'];
}

function wValue(z: Exponential, branch: Branch): Value {
    if (zero(z.q)) return rational(rat(0));
    if (equal(z.q, rat(-1)) && equal(z.r, rat(-1))) return rational(rat(-1));
    if (one(z.q) && one(z.r)) return rational(rat(1));
    return { kind: 'w', z, branch };
}

export function lambertSubstitution(atom: Extract<Atom, {kind: 'product'}>) {
    const p = div(atom.exponent.a, atom.linear.a);
    const u = { a: atom.exponent.a, b: mul(p, atom.linear.b) };
    return { p, u, shift: sub(atom.exponent.b, u.b) };
}

function finishLambertFactors(state: LambertFactors): LambertFactors | Lambert {
    if (!one(state.factor) || !zero(state.shift)) return state;
    return { kind: 'lambert', u: state.u, z: state.right, region: state.region };
}

export function lambertExponent(state: State): LambertExponent | null {
    if (state.kind === 'lambert-exponent') return state;
    if (state.kind !== 'outer' || state.atom.kind !== 'product' || !one(state.factor) || !zero(state.offset)) return null;
    const { linear, exponent } = state.atom;
    if (!equal(linear.a, exponent.a) || equal(linear.b, exponent.b)) return null;
    return { kind: 'lambert-exponent', u: linear, exponent, factor: rat(1), region: state.region, right: state.right };
}

function splitLambertExponent(state: LambertExponent): State {
    const shift = sub(state.exponent.b, state.u.b);
    const { u, region, right, factor } = state;
    return finishLambertFactors({ kind: 'lambert-factors', u, region, right, factor, shift });
}

function linearStep(line: Linear, action: Action): Linear {
    if (action === 'transpose' && !zero(line.left.b))
        return { ...line, left: { ...line.left, b: rat(0) }, right: minus(line.right, line.left.b) };
    if (action === 'divide' && !one(line.left.a))
        return { ...line, left: { a: rat(1), b: div(line.left.b, line.left.a) }, right: quotient(line.right, line.left.a) };
    return fail('Cette opération ne s’applique pas à l’écriture actuelle.');
}

function invert(state: Outer, action: 'ln' | 'exp'): State {
    if (state.atom.kind === 'product') return fail('Prépare le produit u eᵘ pour utiliser Lambert W.');
    if (!zero(state.offset)) return fail('Déplace d’abord le terme ajouté à la fonction.');
    if (state.atom.kind === 'exp' && action === 'ln') {
        if (state.right.q.n * state.factor.n <= 0n) return fail(expRange);
        if (!one(state.factor)) {
            if (state.factor.n < 0n) return fail('Divise d’abord par le coefficient négatif.');
            return { kind: 'log-difference', left: state.atom.argument, factor: state.factor, right: state.right.q };
        }
        return { kind: 'linear', left: state.atom.argument, right: logarithm(state.right.q) };
    }
    if (state.atom.kind === 'ln' && action === 'exp') {
        if (!one(state.factor)) return fail('Isole d’abord le logarithme.');
        return { kind: 'linear', left: state.atom.argument, right: expValue(state.right.q), domain: [state.atom.argument] };
    }
    return fail(state.atom.kind === 'ln' ? 'L’exponentielle est la réciproque de ln.' : 'Le logarithme est la réciproque de l’exponentielle.');
}

export function apply(state: State, action: Action): State {
    switch (state.kind) {
        case 'outer': {
            if (action === 'transpose' && !zero(state.offset)) {
                if (!zero(state.right.r)) return fail('Isole d’abord le produit.');
                return { ...state, offset: rat(0), right: exponential(sub(state.right.q, state.offset)) };
            }
            if (action === 'divide' && !one(state.factor))
                return { ...state, factor: rat(1), offset: div(state.offset, state.factor), right: exponential(div(state.right.q, state.factor), state.right.r) };
            if (action === 'ln' || action === 'exp') return invert(state, action);
            if (action === 'empty' && state.atom.kind === 'exp' && zero(state.offset) && one(state.factor) && state.right.q.n <= 0n)
                return { kind: 'impossible', reason: expRange };
            if (action.startsWith('branches-') || action === 'empty') {
                const u = lambertProductArgument(state);
                if (u) return apply({ kind: 'lambert', u, z: state.right, region: state.region }, action);
            }
            if (action === 'split-lambert-exponent') {
                const preparation = lambertExponent(state);
                if (preparation) return splitLambertExponent(preparation);
            }
            if (action.startsWith('lambert-scale:') && state.atom.kind === 'product'
                && zero(state.offset) && one(state.factor) && !equal(state.atom.linear.a, state.atom.exponent.a)) {
                const { linear, exponent } = state.atom;
                const multiplier = readRational(action.slice('lambert-scale:'.length));
                const u = { a: mul(linear.a, multiplier), b: mul(linear.b, multiplier) };
                if (!equal(u.a, exponent.a)) return fail('Le facteur et l’exposant doivent avoir le même coefficient de x.');
                const work = { u, region: state.region, right: state.right, factor: div(rat(1), multiplier) };
                return equal(u.b, exponent.b)
                    ? finishLambertFactors({ ...work, kind: 'lambert-factors', shift: rat(0) })
                    : { ...work, kind: 'lambert-exponent', exponent };
            }
            // Keep normalization available when replaying older journals.
            if (action === 'normalize' && state.atom.kind === 'product' && zero(state.offset) && one(state.factor)) {
                const { p, u, shift } = lambertSubstitution(state.atom);
                return {
                    kind: 'lambert', region: state.region, u,
                    z: exponential(mul(p, state.right.q), sub(state.right.r, shift))
                };
            }
            break;
        }
        case 'pair':
            if (state.fn === 'exp' ? action === 'ln' : action === 'exp')
                return { kind: 'arguments', left: state.left, right: state.right,
                    domain: state.fn === 'ln' ? [state.left, state.right] : undefined };
            break;
        case 'arguments': {
            if (isArgumentMove(action)) {
                const [source, term, target] = argumentMoves[action];
                const value = state[source][term];
                if (!zero(value)) return { ...state,
                    [source]: { ...state[source], [term]: rat(0) },
                    [target]: { ...state[target], [term]: sub(state[target][term], value) }
                };
            }
            if (action === 'divide') {
                const divisor = argumentDivisor(state);
                if (divisor) {
                    const scale = ({a, b}: Affine): Affine => ({ a: div(a, divisor), b: div(b, divisor) });
                    return { ...state, left: scale(state.left), right: scale(state.right) };
                }
            }
            if (action === 'empty' && state.domain) {
                const candidate = argumentCandidate(state);
                if (candidate) return rejectDomain(outsideDomain(candidate, state.domain));
            }
            // Replay journals saved before transposition was available on both sides.
            if (action === 'gather') {
                const a = sub(state.left.a, state.right.a);
                const candidate = div(sub(state.right.b, state.left.b), a);
                return { kind: 'linear', left: { a, b: state.left.b }, right: rational(state.right.b),
                    domain: state.domain, rejection: outsideDomain(candidate, state.domain) ? logRange : undefined };
            }
            break;
        }
        case 'log-difference':
            if (action === 'move-log')
                return { kind: 'linear', left: state.left, right: logarithm(div(state.right, state.factor)) };
            break;
        case 'linear':
            if (action === 'empty' && terminal(state) && state.domain)
                return rejectDomain(!!state.rejection);
            return linearStep(state, action);
        case 'lambert-exponent':
            if (action === 'split-lambert-exponent') return splitLambertExponent(state);
            break;
        case 'lambert-factors':
            if (action === 'move-lambert-scalar' && !one(state.factor)) {
                const right = exponential(div(state.right.q, state.factor), state.right.r);
                return finishLambertFactors({ ...state, factor: rat(1), right });
            }
            if (action === 'move-lambert-exponential' && !zero(state.shift)) {
                const right = exponential(state.right.q, sub(state.right.r, state.shift));
                return finishLambertFactors({ ...state, shift: rat(0), right });
            }
            break;
        case 'lambert': {
            const atMinimum = equal(state.z.q, rat(-1)) && equal(state.z.r, rat(-1));
            const branches = realBranches(state.z, state.region);
            if (!branches.length && action === 'empty') return { kind: 'impossible', reason: compareLambertMinimum(state.z) < 0
                ? 'Le nombre à droite est inférieur au minimum −1/e.'
                : 'Sous la condition affichée, le produit est strictement négatif.' };
            const chosen: Branch[] = action === 'branches-both' ? ['-1', '0'] : action === 'branches-0' ? ['0'] : action === 'branches--1' ? ['-1'] : [];
            if ((action === 'empty' && branches.length) || (chosen.length && !atMinimum && chosen.join() !== branches.join())) {
                const restriction = state.region ? ' Vérifie aussi la restriction affichée.' : '';
                return fail('Compare le nombre à droite à −1/e et à 0 pour choisir les branches.' + restriction);
            }
            if (chosen.length) {
                const distinct = atMinimum ? [chosen.at(-1)!] : branches;
                return { kind: 'cases', lines: distinct.map(branch => ({ kind: 'linear', left: state.u, right: wValue(state.z, branch) })),
                    active: 0, completed: [], branches: distinct, region: state.region, u: state.u };
            }
            break;
        }
        case 'cases': {
            if (action === 'case-0' || action === 'case-1') {
                const index = Number(action.at(-1));
                if (state.lines[index]) return { ...state, active: index };
            }
            if (action === 'confirm') {
                if (!terminal(state.lines[state.active])) return fail('Isole x dans ce cas.');
                if (state.completed.includes(state.active)) return fail('Ce cas est déjà validé.');
                const completed = [...state.completed, state.active];
                const next = state.lines.findIndex((_, i) => !completed.includes(i));
                return { ...state, completed, active: next < 0 ? state.active : next };
            }
            if (!state.completed.includes(state.active))
                return { ...state, lines: state.lines.map((line, i) => i === state.active ? linearStep(line, action) : line) };
            break;
        }
    }
    return fail('Cette opération ne s’applique pas à l’écriture actuelle.');
}

export function solution(state: State): Value[] | null {
    if (state.kind === 'impossible') return [];
    if (state.kind === 'arguments') {
        const candidate = argumentCandidate(state);
        if (candidate && !outsideDomain(candidate, state.domain)) return [rational(candidate)];
    }
    if (state.kind === 'linear' && terminal(state) && !state.rejection) return [state.right];
    if (state.kind === 'cases' && state.completed.length === state.lines.length) return state.lines.map(line => line.right);
    return null;
}

function lambertHint(region?: Region): string {
    return region
        ? 'W₀ donne une valeur ≥ −1 et W₋₁ une valeur ≤ −1. Tiens compte de la restriction affichée.'
        : 'Compare le nombre à droite à −1/e et à 0. Entre −1/e et 0 strictement, les deux branches donnent des valeurs distinctes. En dessous de −1/e, il n’y a pas de solution réelle.';
}

export function hint(state: State): string {
    switch (state.kind) {
        case 'outer':
            if (!zero(state.offset)) return 'Déplace la constante ajoutée dans le membre droit.';
            if (!one(state.factor)) return state.atom.kind === 'exp' && state.factor.n > 0n && state.right.q.n > 0n
                ? 'Tu peux appliquer ln aux deux membres ou commencer par diviser par le coefficient.'
                : 'Divise les deux membres par le coefficient.';
            if (state.atom.kind === 'ln') return 'Applique l’exponentielle aux deux membres.';
            if (state.atom.kind === 'exp') return state.right.q.n <= 0n ? expRange : 'Applique ln aux deux membres.';
            if (lambertProductArgument(state)) return lambertHint(state.region);
            if (lambertExponent(state)) return 'Soustrais la constante du facteur à celle de l’exposant pour trouver le décalage.';
            return 'Multiplie le facteur pour qu’il ait le même coefficient de x que l’exposant.';
        case 'pair': return 'Applique la fonction réciproque aux deux membres et garde le domaine.';
        case 'arguments':
            if (!zero(state.left.a) && !zero(state.right.a)) return 'Glisse un terme en x de l’autre côté du signe égal.';
            if (argumentDivisor(state)) return 'Divise les deux membres par le coefficient de x.';
            if (!argumentCandidate(state)) return 'Glisse la constante qui accompagne x dans l’autre membre.';
            return state.domain ? 'Vérifie si la valeur obtenue respecte le domaine.' : 'Tu peux valider cette valeur exacte.';
        case 'log-difference': return 'Déplace ln du coefficient. Utilise ln(A) − ln(B) = ln(A/B).';
        case 'lambert-exponent': return 'Soustrais la constante du facteur à celle de l’exposant pour trouver le décalage.';
        case 'lambert-factors': return 'Fais passer les facteurs constants à droite pour faire apparaître la même expression dans le facteur et l’exposant.';
        case 'lambert': return lambertHint(state.region);
        case 'cases': return hint(state.lines[state.active]);
        case 'linear':
            if (!zero(state.left.b)) return 'Déplace le terme constant dans le membre droit.';
            if (!one(state.left.a)) return 'Divise les deux membres par le coefficient de x.';
            return state.rejection ? 'Vérifie si la valeur obtenue respecte l’ensemble de définition.' : 'Tu peux valider cette valeur exacte.';
        case 'impossible': return state.reason;
    }
}

export function domainText(domain: Affine[]): string {
    const bounds = domain.map(f => ({ value: div(neg(f.b), f.a), lower: f.a.n > 0n }));
    const lower = bounds.filter(b => b.lower).map(b => b.value).sort(compare).at(-1);
    const upper = bounds.filter(b => !b.lower).map(b => b.value).sort(compare)[0];
    if (lower && upper) return compare(lower, upper) < 0 ? `${str(lower)} < x < ${str(upper)}` : '∅';
    return lower ? `x > ${str(lower)}` : upper ? `x < ${str(upper)}` : 'ℝ';
}
