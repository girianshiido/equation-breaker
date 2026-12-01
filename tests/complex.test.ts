import { expect, it } from 'vitest';
import { scalar, sAdd, sMul, sNeg, sSub, sZero } from '../src/math/exact';
import { apply, initial, monic, type Action, type State } from '../src/complex/engine';
import { complexLevels, generatedComplex, getComplexLevel } from '../src/complex/levels';
import { complexRoot, gDiv, gMul, gSub, gaussian, type Cartesian, type Gaussian } from '../src/complex/numbers';
import { decodeComplex, newComplexSnapshot } from '../src/complex/save';
import { equationHTML, solutionHTML } from '../src/complex/render';

const asCartesian = (q: Gaussian): Cartesian => ({ re: scalar(q.re), im: scalar(q.im) });
const add = (a: Cartesian, b: Cartesian): Cartesian => ({ re: sAdd(a.re, b.re), im: sAdd(a.im, b.im) });
const mul = (a: Cartesian, b: Cartesian): Cartesian => ({
    re: sSub(sMul(a.re,b.re),sMul(a.im,b.im)), im: sAdd(sMul(a.re,b.im),sMul(a.im,b.re))
});

it('réécrit +9 en −(3i)², factorise, puis valide deux cas distincts', () => {
    let state: State = initial(complexLevels[0].equation);
    state = apply(state, 'write-0');
    const markup = equationHTML(state)[0];
    expect(markup).toContain('−');
    expect(markup).toContain('3<i>i</i>');
    state = apply(apply(state, 'factor'), 'split');
    if (state.kind !== 'cases') throw Error('Expected cases');
    expect(state.radicand).toEqual(gaussian(-9));
    expect(state.lines).toHaveLength(2);
    expect(apply(state, 'confirm')).toMatchObject({ active: 1, lines: [{ done: true }, { done: false }] });
});

it('conserve les solutions en arithmétique exacte pour les 21 niveaux et les exercices générés', () => {
    const levels = [...complexLevels, ...Array.from({ length: 128 }, (_, seed) => generatedComplex(seed))];
    for (const level of levels) {
        const { a, b, c, right } = level.equation;
        let state = initial(level.equation);
        if (!monic(a)) state = apply(state,'divide');
        if (state.kind === 'polynomial') state = apply(state, 'complete');
        if (state.kind === 'square' && state.terms.length === 2) state = apply(state, 'merge');
        if (state.kind === 'square' && state.terms.length) state = apply(state,'move-0');
        state = apply(state,'split');
        if (state.kind !== 'cases') throw Error('Expected solutions');
        expect(gMul(gaussian(2), gMul(a,state.shift)),level.id).toEqual(b);
        expect(gSub(gMul(state.shift,state.shift), state.radicand),level.id).toEqual(gDiv(gSub(c,right),a));
        const root = complexRoot(state.radicand);
        for (const {sign} of state.lines) {
            if (root.kind === 'cartesian') {
                const delta = sign === 1 ? root.value : {re:sNeg(root.value.re),im:sNeg(root.value.im)};
                const z = add(asCartesian(gSub(gaussian(),state.shift)),delta);
                const value = add(add(mul(asCartesian(a),mul(z,z)),mul(asCartesian(b),z)),asCartesian(gSub(c,right)));
                expect(sZero(value.re) && sZero(value.im),level.id).toBe(true);
            } else {
                expect(solutionHTML(state.shift,state.radicand,sign)).toContain('class="radical"');
                expect(root.radicand).toEqual(state.radicand);
            }
        }
        expect(state.lines.length,level.id).toBe(state.radicand.re.n === 0n && state.radicand.im.n === 0n ? 1 : 2);
    }
});

it('reconstitue l’équation et la sélection des cas après rechargement', () => {
    const level = getComplexLevel('cx1-100')!;
    expect(level.equation).toEqual(generatedComplex(100).equation);
    const first = complexLevels[0];
    const events: Action[] = ['write-0','factor','split','confirm'];
    const active = { ...newComplexSnapshot(first), events, moves: 3 };
    expect(decodeComplex({active}).active).toEqual(active);
    expect(decodeComplex({active:{ ...active, events:['factor'] }}).active).toBeNull();
});
