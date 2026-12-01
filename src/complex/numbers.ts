import { scalar, sNeg, sRoot, type Scalar } from '../math/exact';
import { add, div, equal, mul, neg, rat, sqrtRational, sub, zero, type Rational } from '../math/rational';

export type Gaussian = { re: Rational; im: Rational };
export type Cartesian = { re: Scalar; im: Scalar };
export type ComplexRoot = { kind: 'cartesian'; value: Cartesian } | { kind: 'principal'; radicand: Gaussian };

export const gaussian = (re: number | Rational = 0, im: number | Rational = 0): Gaussian => ({
    re: typeof re === 'number' ? rat(re) : re, im: typeof im === 'number' ? rat(im) : im
});
export const gZero = (a: Gaussian) => zero(a.re) && zero(a.im);
export const gEqual = (a: Gaussian, b: Gaussian) => equal(a.re, b.re) && equal(a.im, b.im);
export const gNeg = (a: Gaussian) => gaussian(neg(a.re), neg(a.im));
export const gAdd = (a: Gaussian, b: Gaussian) => gaussian(add(a.re, b.re), add(a.im, b.im));
export const gSub = (a: Gaussian, b: Gaussian) => gAdd(a, gNeg(b));
export const gMul = (a: Gaussian, b: Gaussian) => gaussian(
    sub(mul(a.re, b.re), mul(a.im, b.im)), add(mul(a.re, b.im), mul(a.im, b.re))
);
const normSquared = (a: Gaussian) => add(mul(a.re, a.re), mul(a.im, a.im));
export function gDiv(a: Gaussian, b: Gaussian): Gaussian {
    const numerator = gMul(a, gaussian(b.re, neg(b.im)));
    const denominator = normSquared(b);
    return gaussian(div(numerator.re, denominator), div(numerator.im, denominator));
}

export function complexRoot(a: Gaussian): ComplexRoot {
    if (zero(a.im)) {
        const value = a.re.n < 0n ? { re: scalar(0), im: sRoot(neg(a.re)) } : { re: sRoot(a.re), im: scalar(0) };
        return { kind: 'cartesian', value };
    }
    const modulus = sqrtRational(normSquared(a));
    if (!modulus) return { kind: 'principal', radicand: a };
    const re = sRoot(div(add(modulus, a.re), rat(2)));
    const magnitude = sRoot(div(sub(modulus, a.re), rat(2)));
    return { kind: 'cartesian', value: { re, im: a.im.n < 0n ? sNeg(magnitude) : magnitude } };
}
