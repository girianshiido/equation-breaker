import { gAdd, gDiv, gEqual, gMul, gNeg, gSub, gZero, gaussian, type Gaussian } from './numbers';

export type Quadratic = { a: Gaussian; b: Gaussian; c: Gaussian; right: Gaussian };
type Term = { value: Gaussian; written?: true };
type Polynomial = Quadratic & { kind: 'polynomial'; written?: true };
type CompletedSquare = { kind: 'square'; shift: Gaussian; terms: Term[]; right: Gaussian };
type Product = { kind: 'product'; shift: Gaussian; radicand: Gaussian };
type Cases = { kind: 'cases'; shift: Gaussian; radicand: Gaussian; active: number; fromProduct: boolean;
    lines: { sign: 1 | -1; isolated: boolean; done: boolean }[] };
export type State = Polynomial | CompletedSquare | Product | Cases;
export const actions = ['divide', 'complete', 'move-0', 'move-1', 'move-right', 'merge', 'write-0', 'write-1',
    'factor', 'split', 'split-product', 'isolate', 'confirm', 'case-0', 'case-1'] as const;
export type Action = typeof actions[number];

const one = gaussian(1);
export const monic = (a: Gaussian) => gEqual(a, one);
const termsOf = (...values: Gaussian[]): Term[] => values.filter(q => !gZero(q)).map(value => ({ value }));
export function initial(eq: Quadratic): State {
    return monic(eq.a) && gZero(eq.b)
        ? { kind: 'square', shift: gaussian(), terms: termsOf(eq.c), right: eq.right }
        : { ...eq, kind: 'polynomial' };
}

export function canFactor(state: CompletedSquare) {
    return state.terms.length === 1 && !!state.terms[0].written && gZero(state.right);
}

function split(shift: Gaussian, radicand: Gaussian, fromProduct = false): Cases {
    const signs: (1 | -1)[] = gZero(radicand) ? [1] : [1, -1];
    const shiftIsRoot = gEqual(gMul(shift, shift), radicand);
    const principalSign = shift.re.n > 0n || shift.re.n === 0n && shift.im.n >= 0n ? 1 : -1;
    return { kind: 'cases', shift, radicand, active: 0, fromProduct,
        lines: signs.map(sign => ({
            sign, isolated: fromProduct ? shiftIsRoot && sign === principalSign : gZero(shift), done: false
        })) };
}

export function apply(state: State, action: Action): State {
    if (state.kind === 'polynomial') {
        const { a, b, c, right } = state;
        if (action === 'divide' && !monic(a))
            return initial({ a: one, b: gDiv(b, a), c: gDiv(c, a), right: gDiv(right, a) });
        if (action === 'complete' && monic(a) && !gZero(b)) {
            const shift = gDiv(b, gaussian(2));
            const terms = termsOf(gNeg(gMul(shift, shift)));
            if (!gZero(c)) terms.push({ value: c, written: state.written });
            return { kind: 'square', shift, terms, right };
        }
        if (action === 'write-0' && !gZero(c) && !state.written) return { ...state, written: true };
        if (action === 'move-0' && !gZero(c)) return { ...state, written: undefined, c: gaussian(), right: gSub(right, c) };
        if (action === 'move-right' && !gZero(right)) return { ...state, written: undefined, c: gSub(c, right), right: gaussian() };
    } else if (state.kind === 'square') {
        const { terms, right, shift } = state;
        if (action === 'move-0' || action === 'move-1') {
            const index = action === 'move-0' ? 0 : 1;
            if (terms[index]) return { ...state, terms: terms.filter((_, i) => i !== index), right: gSub(right, terms[index].value) };
        }
        if (action === 'move-right' && !gZero(right)) {
            const opposite = gNeg(right);
            return { ...state, right: gaussian(), terms: terms.length < 2 ? [...terms, ...termsOf(opposite)]
                : [...termsOf(gAdd(terms[0].value, opposite)), terms[1]] };
        }
        if (action === 'merge' && terms.length === 2) return { ...state, terms: termsOf(gAdd(terms[0].value, terms[1].value)) };
        if (action === 'write-0' || action === 'write-1') {
            const index = action === 'write-0' ? 0 : 1;
            if (terms[index] && !terms[index].written)
                return { ...state, terms: terms.map((term, i) => i === index ? { ...term, written: true } : term) };
        }
        if (action === 'factor' && canFactor(state)) return { kind: 'product', shift, radicand: gNeg(terms[0].value) };
        if (action === 'split' && !terms.length) return split(shift, right);
    } else if (state.kind === 'product') {
        if (action === 'split-product') return split(state.shift, state.radicand, true);
        // Previously saved cases started with their root in the right member.
        if (action === 'split') return split(state.shift, state.radicand);
    } else {
        const current = state.lines[state.active];
        if (action === 'case-0' || action === 'case-1') {
            const active = action === 'case-0' ? 0 : 1;
            if (state.lines[active]) return { ...state, active };
        }
        if (action === 'isolate' && !current.isolated)
            return { ...state, lines: state.lines.map((line, i) => i === state.active ? { ...line, isolated: true } : line) };
        if (action === 'confirm' && current.isolated && !current.done) {
            const lines = state.lines.map((line, i) => i === state.active ? { ...line, done: true } : line);
            const active = lines.findIndex(line => !line.done);
            return { ...state, lines, active: active < 0 ? state.active : active };
        }
    }
    throw Error('Cette opération ne s’applique pas à l’écriture actuelle.');
}

export function hint(state: State): string {
    switch (state.kind) {
        case 'polynomial': return monic(state.a) ? 'Sélectionne les termes en z² et en z, puis complète le carré.'
            : 'Divise les deux membres par le coefficient de z².';
        case 'square':
            if (canFactor(state)) return 'Applique la différence de deux carrés.';
            if (!state.terms.length) return 'Détermine les valeurs dont le carré est le nombre à droite.';
            if (state.terms.length === 2) return 'Fusionne les deux constantes ou fais-les passer à droite.';
            return 'Glisse la constante à droite. Tu peux aussi la réécrire comme l’opposé d’un carré.';
        case 'product': return 'Un produit s’annule lorsqu’au moins un facteur est nul.';
        case 'cases': return state.lines[state.active].isolated ? 'Valide ce cas avec la coche.' : 'Glisse la constante à droite pour isoler z.';
    }
}
