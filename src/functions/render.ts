import { neg, one, rat, str, zero, type Rational } from '../math/rational';
import { c } from '../math/ast';
import { math, fenced } from '../ui/math';
import { lambertSubstitution, type Affine, type ArgumentMove, type Atom, type Exponential, type FunctionName, type Region, type State, type Value } from './engine';
const qmath = (q: Rational) => math(c(q));
const abs = (q: Rational) => q.n < 0n ? neg(q) : q;
const frac = (top: string, bottom: string) => `<span class="fraction"><span>${top}</span><span>${bottom}</span></span>`;
const ePower = (s: string) => `<span class="fn-power"><i>e</i><sup>${s}</sup></span>`;
const signed = (q: Rational, body: string) => zero(q) ? '' : `<span class="term-operator">${q.n < 0n ? '−' : '+'}</span>${body}`;
const ln = (body: string) => `<span class="fn-name">ln</span>${fenced(body)}`;
const w = (body: string, branch: string) => `<span class="fn-name">W<sub>${branch.replace('-', '−')}</sub></span>${fenced(body)}`;
export function affineHTML(f: Affine): string {
    const mx = f.a.n < 0n ? '−' : '';
    return !zero(f.a) ? `${mx}${one(abs(f.a)) ? '' : qmath(abs(f.a))}<i>x</i>${signed(f.b,qmath(abs(f.b)))}` : qmath(f.b);
}
const functionHTML = (fn: FunctionName, f: Affine) => fn === 'ln' ? ln(affineHTML(f)) : ePower(affineHTML(f));
const productHTML = (atom: Atom) => atom.kind !== 'product' ? functionHTML(atom.kind, atom.argument)
    : (zero(atom.linear.b) && one(atom.linear.a) ? '<i>x</i>' : fenced(affineHTML(atom.linear))) + ePower(affineHTML(atom.exponent));
export function exponentialHTML(value: Exponential): string {
    const {q,r} = value;
    if (zero(q) || zero(r)) return qmath(q);
    const numerator = `${q.n < 0n ? '−' : ''}${abs(q).n === 1n ? '' : qmath(rat(abs(q).n))}${one(r) ? '<i>e</i>' : ePower(qmath(r))}`;
    return q.d === 1n ? numerator : frac(numerator, String(q.d));
}
export function valueHTML(value: Value): string {
    switch (value.kind) {
        case 'rational': return qmath(value.q);
        case 'ln': return ln(qmath(value.q));
        case 'exp': return ePower(qmath(value.r));
        case 'w': return w(exponentialHTML(value.z), value.branch);
        case 'add': return valueHTML(value.body) + signed(value.q,qmath(abs(value.q)));
        case 'divide': return (value.q.n < 0n ? '−' : '') + frac(valueHTML(value.body),qmath(abs(value.q)));
    }
}
type Grip = 'divide' | 'transpose' | 'move-log';
const grip = (action: Grip, html: string, interactive: boolean, sign = '') => interactive
    ? `<button type="button" class="fn-grip" data-fn-grip="${action}" data-fn-sign="${sign}" title="${action === 'divide' ? 'Diviser les deux membres' : 'Déplacer le terme'}">${html}</button>`
    : html;

function argumentMember(f: Affine, side: 'left' | 'right'): string {
    const term = (action: ArgumentMove, q: Rational, body: string, label: string, leading: boolean) => {
        const negative = q.n < 0n;
        const button = `<button type="button" class="fn-grip" data-fn-grip="${action}" data-fn-side="${side}"
            data-fn-sign="${negative ? '−' : '+'}" aria-label="Déplacer ${label}">${body}</button>`;
        return `<span class="fn-movable-term">${leading ? (negative ? '−' : '') + button : signed(q, button)}</span>`;
    };
    const hasX = !zero(f.a);
    const unitCoefficient = one(abs(f.a));
    const coefficientHTML = unitCoefficient ? '' : qmath(abs(f.a));
    const coefficientLabel = unitCoefficient ? (f.a.n < 0n ? '−' : '') : str(f.a).replace('-', '−');
    const x = hasX ? term(`move-${side}-x`, f.a, coefficientHTML + '<i>x</i>', coefficientLabel + 'x', true) : '';
    const constant = zero(f.b) ? '' : term(`move-${side}-constant`, f.b, qmath(abs(f.b)), str(f.b).replace('-', '−'), !hasX);
    return x + constant || '0';
}
const isolatedLeft = (f: Affine, interactive: boolean) => {
    const coefficient = one(abs(f.a)) ? (f.a.n < 0n ? '−' : '') : qmath(f.a);
    return (coefficient && !one(f.a) ? grip('divide', coefficient, interactive) : coefficient)
        + '<i>x</i>' + signed(f.b, grip('transpose', qmath(abs(f.b)), interactive, f.b.n < 0n ? '−' : '+'));
};
export function equationHTML(state: State, interactive = false): [string, string] | null {
    if (state.kind === 'cases') return equationHTML(state.lines[state.active], interactive && !state.completed.includes(state.active));
    if (state.kind === 'outer') {
        const { factor, atom, offset } = state;
        const coefficient = one(abs(factor)) ? (factor.n < 0n ? '−' : '') : qmath(factor);
        return [(coefficient ? grip('divide', coefficient, interactive) : '') + productHTML(atom) + signed(offset,grip('transpose', qmath(abs(offset)), interactive, offset.n < 0n ? '−' : '+')), exponentialHTML(state.right)];
    }
    if (state.kind === 'pair') return [functionHTML(state.fn, state.left), functionHTML(state.fn, state.right)];
    if (state.kind === 'arguments') return interactive
        ? [argumentMember(state.left, 'left'), argumentMember(state.right, 'right')]
        : [affineHTML(state.left), affineHTML(state.right)];
    if (state.kind === 'linear') return [isolatedLeft(state.left, interactive), valueHTML(state.right)];
    if (state.kind === 'log-difference') return [affineHTML(state.left) + signed(rat(1), grip('move-log', ln(qmath(state.factor)), interactive, '+')), ln(qmath(state.right))];
    if (state.kind === 'lambert') return ['<i>u</i>' + ePower('<i>u</i>'), exponentialHTML(state.z)];
    return null;
}
export function restrictionHTML(region: Region, affine?: Affine): string {
    return `${affine ? affineHTML(affine) : '<i>u</i>'} ${region === 'lower' ? '≤' : '≥'} −1`;
}
export function initialRestriction(state: State): string {
    if (state.kind !== 'outer' || state.atom.kind !== 'product' || !state.region) return '';
    return restrictionHTML(state.region, lambertSubstitution(state.atom).u);
}
