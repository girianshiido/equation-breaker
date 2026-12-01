import { equal, neg, one, rat, str, zero, type Rational } from '../math/rational';
import { c } from '../math/ast';
import { math, fenced } from '../ui/math';
import { argumentDivisor, exponential, isArgumentMove, lambertExponent, lambertSubstitution, type Action, type Affine, type ArgumentMove, type Exponential, type FunctionName, type Region, type State, type Value } from './engine';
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
const factorHTML = (f: Affine) => zero(f.b) && one(f.a) ? '<i>x</i>' : fenced(affineHTML(f));
const multiplication = '<span class="term-operator">×</span>';
function productHTML(factor: Affine, exponent: Affine, selectable: boolean): string {
    const linear = factorHTML(factor);
    const power = affineHTML(exponent);
    const pick = (part: 'factor' | 'exponent', body: string, label: string) =>
        `<button type="button" class="fn-part-pick" data-fn-lambert-part="${part}" aria-pressed="false" aria-label="${label}">${body}</button>`;
    return (selectable ? pick('factor', linear, 'Sélectionner le facteur') : linear) + ePower(selectable
        ? pick('exponent', power, 'Sélectionner l’exposant')
        : power);
}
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
type Grip = 'divide' | 'transpose' | 'move-log' | 'move-lambert-scalar' | 'move-lambert-exponential';
const grip = (action: Grip, html: string, interactive: boolean, sign = '') => interactive
    ? `<button type="button" class="fn-grip" data-fn-grip="${action}" data-fn-sign="${sign}" title="${action === 'divide' || action.startsWith('move-lambert-') ? 'Diviser les deux membres' : 'Déplacer le terme'}">${html}</button>`
    : html;

function argumentMember(f: Affine, side: 'left' | 'right', factorAvailable: boolean): string {
    const term = (action: ArgumentMove, q: Rational, body: string, label: string, leading: boolean) => {
        const negative = q.n < 0n;
        const hold = factorAvailable && action.endsWith('-x') ? ' data-fn-factor title="Appui prolongé pour saisir le coefficient"' : '';
        const button = `<button type="button" class="fn-grip" data-fn-grip="${action}" data-fn-side="${side}"${hold}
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
        const body = atom.kind === 'product' ? productHTML(atom.linear, atom.exponent, interactive && !!lambertExponent(state))
            : functionHTML(atom.kind, atom.argument);
        if (atom.kind === 'product' && equal(factor, rat(-1)) && offset.n > 0n)
            return [grip('transpose', qmath(offset), interactive, '+') + signed(factor, body), exponentialHTML(state.right)];
        return [(coefficient ? grip('divide', coefficient, interactive) : '') + body + signed(offset,grip('transpose', qmath(abs(offset)), interactive, offset.n < 0n ? '−' : '+')), exponentialHTML(state.right)];
    }
    if (state.kind === 'pair') return [functionHTML(state.fn, state.left), functionHTML(state.fn, state.right)];
    if (state.kind === 'arguments') return interactive
        ? [argumentMember(state.left, 'left', zero(state.right.a) && !!argumentDivisor(state)),
            argumentMember(state.right, 'right', zero(state.left.a) && !!argumentDivisor(state))]
        : [affineHTML(state.left), affineHTML(state.right)];
    if (state.kind === 'linear') return [isolatedLeft(state.left, interactive), valueHTML(state.right)];
    if (state.kind === 'log-difference') return [affineHTML(state.left) + signed(rat(1), grip('move-log', ln(qmath(state.factor)), interactive, '+')), ln(qmath(state.right))];
    if (state.kind === 'lambert-exponent' || state.kind === 'lambert-factors') {
        const scalar = one(state.factor) ? '' : grip('move-lambert-scalar', qmath(state.factor),
            interactive && state.kind === 'lambert-factors') + multiplication;
        const exponent = state.kind === 'lambert-exponent' ? state.exponent : state.u;
        const extra = state.kind === 'lambert-factors' && !zero(state.shift)
            ? multiplication + grip('move-lambert-exponential', ePower(qmath(state.shift)), interactive) : '';
        return [scalar + productHTML(state.u, exponent, interactive && state.kind === 'lambert-exponent') + extra, exponentialHTML(state.right)];
    }
    if (state.kind === 'lambert') return [productHTML(state.u, state.u, false), exponentialHTML(state.z)];
    return null;
}

export function divisionOperand(state: State, action: Action): string | null {
    if (action === 'move-lambert-scalar' && state.kind === 'lambert-factors') return qmath(state.factor);
    if (action === 'move-lambert-exponential' && state.kind === 'lambert-factors') return exponentialHTML(exponential(rat(1), state.shift));
    if (action !== 'divide') return null;
    if (state.kind === 'cases') return divisionOperand(state.lines[state.active], action);
    if (state.kind === 'outer') return qmath(state.factor);
    if (state.kind === 'linear') return qmath(state.left.a);
    if (state.kind === 'arguments') {
        const divisor = argumentDivisor(state);
        return divisor ? qmath(divisor) : null;
    }
    return null;
}

export function reductionHTML(before: State, after: State, action: Action): [string, string] | null {
    if (before.kind === 'cases' && after.kind === 'cases')
        return reductionHTML(before.lines[before.active], after.lines[after.active], action);
    const old = equationHTML(before), reduced = equationHTML(after);
    if (!old || !reduced) return null;
    const fromRight = isArgumentMove(action) && action.startsWith('move-right-')
        || action === 'divide' && before.kind === 'arguments' && zero(before.left.a);
    const destination = fromRight ? 0 : 1;
    const divisor = divisionOperand(before, action);
    if (divisor) {
        reduced[destination] = frac(old[destination], divisor);
        return reduced;
    }
    if (action === 'transpose' && (before.kind === 'outer' || before.kind === 'linear')) {
        const moved = neg(before.kind === 'outer' ? before.offset : before.left.b);
        reduced[1] = old[1] === '0' ? qmath(moved) : old[1] + signed(moved, qmath(abs(moved)));
        return reduced;
    }
    if (isArgumentMove(action) && before.kind === 'arguments') {
        const source = fromRight ? before.right : before.left;
        const variable = action.endsWith('-x');
        const moved = neg(variable ? source.a : source.b);
        const body = variable ? affineHTML({ a: abs(moved), b: rat(0) }) : qmath(abs(moved));
        reduced[destination] = old[destination] === '0' ? (moved.n < 0n ? '−' : '') + body : old[destination] + signed(moved, body);
        return reduced;
    }
    if (action === 'move-log' && before.kind === 'log-difference') {
        reduced[1] = old[1] + signed(rat(-1), ln(qmath(before.factor)));
        return reduced;
    }
    return null;
}
export function restrictionHTML(region: Region, affine?: Affine): string {
    return `${affine ? affineHTML(affine) : '<i>u</i>'} ${region === 'lower' ? '≤' : '≥'} −1`;
}
export function initialRestriction(state: State): string {
    if (state.kind !== 'outer' || state.atom.kind !== 'product' || !state.region) return '';
    return restrictionHTML(state.region, lambertSubstitution(state.atom).u);
}
