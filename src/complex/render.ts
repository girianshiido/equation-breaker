import { c } from '../math/ast';
import { scalar, scalarExpr, sAdd, sNeg, sSign, sEqual, type Scalar } from '../math/exact';
import { fenced, math, radicalHTML } from '../ui/math';
import { gNeg, gZero, gaussian, complexRoot, type Cartesian, type Gaussian } from './numbers';
import { initial, monic, type Action, type Quadratic, type State } from './engine';

const z = '<i>z</i>';
const i = '<i>i</i>';
const operator = (glyph: string) => `<span class="term-operator">${glyph}</span>`;
const square = (base: string) => `<span class="written-square">${fenced(base)}<sup>2</sup></span>`;
const cartesian = (q: Gaussian): Cartesian => ({ re: scalar(q.re), im: scalar(q.im) });
const scalarHTML = (q: Scalar) => math(scalarExpr(q));

function cartesianHTML(q: Cartesian): string {
    const sign = sSign(q.im);
    if (!sign) return scalarHTML(q.re);
    const magnitude = sign < 0 ? sNeg(q.im) : q.im;
    const coefficient = magnitude.size > 1 ? fenced(scalarHTML(magnitude)) : sEqual(magnitude, scalar(1)) ? '' : scalarHTML(magnitude);
    const imag = coefficient + i;
    return q.re.size ? scalarHTML(q.re) + operator(sign < 0 ? '−' : '+') + imag : (sign < 0 ? '−' : '') + imag;
}

export const gaussianHTML = (q: Gaussian) => cartesianHTML(cartesian(q));
const grouped = (q: Gaussian) => q.re.n && q.im.n ? fenced(gaussianHTML(q)) : gaussianHTML(q);

function rootHTML(q: Gaussian): string {
    const root = complexRoot(q);
    if (root.kind === 'principal') return radicalHTML(gaussianHTML(root.radicand));
    return cartesianHTML(root.value);
}

export function solutionHTML(shift: Gaussian, radicand: Gaussian, sign: 1 | -1): string {
    const root = complexRoot(radicand);
    const offset = gNeg(shift);
    if (root.kind === 'principal') {
        const radical = radicalHTML(gaussianHTML(root.radicand));
        return gZero(offset) ? (sign < 0 ? '−' : '') + radical : gaussianHTML(offset) + operator(sign < 0 ? '−' : '+') + radical;
    }
    return cartesianHTML(translate(root.value, offset, sign));
}

function translate(root: Cartesian, offset: Gaussian, sign: number): Cartesian {
    return { re: sAdd(scalar(offset.re), sign < 0 ? sNeg(root.re) : root.re),
        im: sAdd(scalar(offset.im), sign < 0 ? sNeg(root.im) : root.im) };
}

type Slot = 'quadratic' | 'linear' | '0' | '1' | 'right' | 'shift';
type DisplayTerm = { html: string; negative: boolean };
export type Selection = ReadonlySet<Slot>;

function term(q: Gaussian, variable = ''): DisplayTerm {
    const negative = q.im.n === 0n ? q.re.n < 0n : q.re.n === 0n && q.im.n < 0n;
    const value = negative ? gNeg(q) : q;
    const unit = value.re.n === value.re.d && value.im.n === 0n;
    return { html: (unit && variable ? '' : grouped(value)) + variable, negative };
}
const writtenTerm = (q: Gaussian): DisplayTerm => ({ html: square(rootHTML(gNeg(q))), negative: true });

function productFactor(shift: Gaussian, radicand: Gaussian, sign: 1 | -1, selection?: Selection): string {
    const root = complexRoot(radicand);
    let constant: DisplayTerm;
    if (root.kind === 'principal') {
        const radical = radicalHTML(gaussianHTML(radicand));
        constant = gZero(shift) ? { html: radical, negative: sign === 1 }
            : { html: fenced(gaussianHTML(shift) + operator(sign === 1 ? '−' : '+') + radical), negative: false };
    } else {
        const { re, im } = translate(root.value, shift, -sign);
        if (!re.size && !im.size) return z;
        const negative = !im.size && sSign(re) < 0 || !re.size && sSign(im) < 0;
        const body = cartesianHTML(negative ? { re: sNeg(re), im: sNeg(im) } : { re, im });
        const grouped = re.size > 1 || re.size > 0 && im.size > 0;
        constant = { html: grouped ? fenced(body) : body, negative };
    }
    return z + piece(constant, false, selection, 'shift', 'isolate');
}

function piece(display: DisplayTerm, leading: boolean, selection?: Selection, slot?: Slot, move?: Action): string {
    const sign = leading ? display.negative ? '−' : '' : operator(display.negative ? '−' : '+');
    if (!selection || !slot) return sign + display.html;
    const action = move ? ` data-cx-move="${move}" data-cx-sign="${display.negative ? '−' : '+'}"` : '';
    return `<span class="cx-piece">${sign}<button type="button" class="fn-grip cx-term" data-cx-select="${slot}"
        aria-pressed="${selection.has(slot)}"${action}>${display.html}</button></span>`;
}

export function equationHTML(state: State, selection?: Selection): [string, string] {
    if (state.kind === 'polynomial') {
        const a = piece(term(state.a, z + '<sup>2</sup>'), true, selection, 'quadratic', monic(state.a) ? undefined : 'divide');
        const b = gZero(state.b) ? '' : piece(term(state.b, z), false, selection, 'linear');
        const constant = gZero(state.c) ? '' : piece(state.written ? writtenTerm(state.c) : term(state.c), false, selection, '0', 'move-0');
        const right = gZero(state.right) ? '0' : piece(term(state.right), true, selection, 'right', 'move-right');
        return [a + b + constant, right];
    }
    const base = (interactive?: Selection) => z + (gZero(state.shift) ? '' : piece(term(state.shift), false, interactive, 'shift', 'isolate'));
    if (state.kind === 'square') {
        const left = (gZero(state.shift) ? z + '<sup>2</sup>' : square(base())) + state.terms.map((value, index) => {
            const slot = index === 0 ? '0' : '1';
            const display = value.written ? writtenTerm(value.value) : term(value.value);
            return piece(display, false, selection, slot, `move-${slot}`);
        }).join('');
        const right = gZero(state.right) ? '0' : piece(term(state.right), true, selection, 'right', 'move-right');
        return [left, right];
    }
    if (state.kind === 'product') {
        const factors = ([1, -1] as const).map(sign => productFactor(state.shift, state.radicand, sign));
        return [factors.map(factor => factor === z ? factor : fenced(factor)).join(''), '0'];
    }
    const current = state.lines[state.active];
    if (state.fromProduct && !current.isolated) return [productFactor(state.shift, state.radicand, current.sign, selection), '0'];
    return [current.isolated ? z : base(selection), solutionHTML(current.isolated ? state.shift : gaussian(), state.radicand, current.sign)];
}

export const initialComplexHTML = (eq: Quadratic) => equationHTML(initial(eq)).join(' = ');
export const coefficientHTML = (q: Gaussian) => q.re.n < 0n || q.im.n !== 0n ? fenced(gaussianHTML(q)) : math(c(q.re));
