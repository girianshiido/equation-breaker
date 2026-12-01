import { escape } from '../math/format';
import { div, one, rat, str, zero, type Rational } from '../math/rational';
import { fenced } from '../ui/math';
import { fitMathFormula, suspendEquality } from '../ui/math-board';
import type { Cue } from '../ui/sound';
import { apply, argumentCandidate, argumentDivisor, domainText, hint, isArgumentMove, lambertExponent, lambertProductArgument, solution, terminal, type Action, type Affine, type State, type Value } from './engine';
import { affineHTML, divisionOperand, equationHTML, initialRestriction, reductionHTML, restrictionHTML, valueHTML } from './render';
import { countsAsMove, newSnapshot, replay, type FunctionSnapshot, type FunctionResult } from './save';
import { functionLevels, lambertWorld, type FunctionLevel } from './levels';

interface Options {
    level: FunctionLevel;
    saved?: FunctionSnapshot;
    render: (html: string) => HTMLElement;
    save: (snapshot: FunctionSnapshot) => void;
    complete: (result: FunctionResult) => void;
    back: () => void;
    next: () => void;
    nextLabel: string;
    tone: (cue: Cue) => void;
}
const stars = (n: number) => `<span class="stars" aria-label="${n} étoiles sur 3">${'★'.repeat(n)}<span>${'☆'.repeat(3 - n)}</span></span>`;
const branchHTML = (branch: string) => `W<sub>${branch.replace('-', '−')}</sub>`;
const btn = (action: Action, label: string, css = 'action') => `<button type="button" class="${css}" data-fn-action="${action}">${label}</button>`;
const operand = (s: string) => s.startsWith('-') ? `(−${s.slice(1)})` : s;
const reject = () => btn('empty', 'Rejeter la valeur hors du domaine', 'action special');
const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
const branchControls = (argument: Affine) => `<p class="selection-help">Quelles branches de W donnent les valeurs réelles de ${affineHTML(argument)} ?</p>`
    + btn('branches-0', `${branchHTML('0')} seule`)
    + btn('branches--1', `${branchHTML('-1')} seule`)
    + btn('branches-both', `${branchHTML('0')} et ${branchHTML('-1')}`)
    + btn('empty', 'Aucune solution réelle');
type LambertPart = 'factor' | 'exponent';

function expression(state: State, interactive = false, preview?: [string, string]): string {
    const eq = preview ?? equationHTML(state, interactive);
    return eq ? `<span class="fn-formula" role="group" aria-label="Équation"><span>${eq[0]}</span><span class="fn-equal">=</span><span>${eq[1]}</span></span>` : 'S = ∅';
}

function scaleControl(multiplier: Rational): string {
    const extent = Math.max(8, Math.abs(Number(multiplier.n)), Number(multiplier.d));
    return `<form class="fn-scale-control" data-fn-scale-factor data-denominator="${multiplier.d}">
        <p class="selection-help">Ajuste le facteur pour qu’il ait le même coefficient de <i>x</i> que l’exposant.</p>
        <label><span>× <output>1</output></span>
        <input type="range" min="${-extent}" max="${extent}" step="1" value="${multiplier.d}" aria-label="Multiplicateur du facteur" aria-valuetext="1"></label>
        <button type="submit" class="action special">Ajuster le facteur</button>
    </form>`;
}

function controls(state: State, selection: ReadonlySet<LambertPart>): string {
    const preparation = lambertExponent(state);
    if (preparation) {
        if (selection.has('exponent')) return btn('split-lambert-exponent',
            `Faire apparaître ${affineHTML(preparation.u)} dans l’exposant`, 'action special');
        return `<p class="selection-help">${selection.has('factor') ? 'Touche l’exposant pour y faire apparaître ce facteur.'
            : 'Touche l’exposant pour le réécrire.'}</p>`;
    }
    if (state.kind === 'outer') {
        const argument = lambertProductArgument(state);
        if (argument) return branchControls(argument);
        const operations = [
            !zero(state.offset) ? btn('transpose', 'Déplacer la constante') : '',
            !one(state.factor) ? btn('divide', `Diviser par ${operand(str(state.factor))}`) : ''
        ];
        if (state.atom.kind === 'product') {
            if (one(state.factor) && zero(state.offset)) return scaleControl(div(state.atom.exponent.a, state.atom.linear.a));
        } else {
            operations.push(btn(state.atom.kind === 'ln' ? 'exp' : 'ln',
                state.atom.kind === 'ln' ? 'Appliquer exp aux deux membres' : 'Appliquer ln aux deux membres', 'action special'));
            if (state.atom.kind === 'exp' && zero(state.offset) && one(state.factor) && state.right.q.n <= 0n)
                operations.push(btn('empty', 'Conclure : aucune solution réelle'));
        }
        return operations.join('');
    }
    if (state.kind === 'pair') return state.fn === 'ln' ? btn('exp', 'Appliquer exp aux deux membres', 'action special')
        : btn('ln', 'Appliquer ln aux deux membres', 'action special');
    if (state.kind === 'arguments') {
        const candidate = argumentCandidate(state);
        const divisor = argumentDivisor(state);
        if (candidate) return state.domain ? reject() : '<p class="selection-help">Vérifie la valeur obtenue, puis touche la coche.</p>';
        return '<p class="selection-help">Glisse les termes de part et d’autre du signe égal.</p>'
            + (divisor ? btn('divide', `Diviser par ${operand(str(divisor))}`) : '');
    }
    if (state.kind === 'log-difference') return btn('move-log', 'Déplacer le logarithme et réduire');
    if (state.kind === 'linear') return [
        !zero(state.left.b) ? btn('transpose', 'Déplacer la constante') : '',
        !one(state.left.a) ? btn('divide', `Diviser par ${operand(str(state.left.a))}`) : '',
        terminal(state) && state.domain ? reject() : ''
    ].join('') || '<p class="selection-help">Vérifie la valeur obtenue, puis touche la coche.</p>';
    if (state.kind === 'lambert-factors')
        return '<p class="selection-help">Glisse les facteurs constants de l’autre côté du signe égal.</p>';
    if (state.kind === 'lambert') return branchControls(state.u);
    if (state.kind === 'cases') return state.completed.includes(state.active) ? '<p class="selection-help">Ce cas est validé.</p>' : controls(state.lines[state.active], selection);
    return '<p class="selection-help">Valide l’ensemble vide avec la coche.</p>';
}

function note(state: State): string {
    if (state.kind === 'outer') {
        if (state.atom.kind === 'ln') return `Domaine : ${escape(domainText([state.atom.argument]).replaceAll('-', '−'))}`;
        return initialRestriction(state);
    }
    if (state.kind === 'pair' && state.fn === 'ln') return `Domaine : ${escape(domainText([state.left, state.right]).replaceAll('-', '−'))}`;
    if ((state.kind === 'linear' || state.kind === 'arguments') && state.domain)
        return `Domaine : ${escape(domainText(state.domain).replaceAll('-', '−'))}`;
    if ((state.kind === 'lambert' || state.kind === 'lambert-exponent' || state.kind === 'lambert-factors' || state.kind === 'cases') && state.region)
        return restrictionHTML(state.region, state.u);
    if (state.kind === 'impossible') return state.reason;
    return '';
}

function explanation(before: State, after: State, action: Action): string {
    if (action === 'ln') return after.kind === 'log-difference'
        ? 'Le logarithme d’un produit positif donne ln(a eᵘ) = ln(a) + u.'
        : 'On applique ln aux deux membres positifs. Pour tout u réel, ln(eᵘ) = u.';
    if (action === 'exp') return 'On applique exp aux deux membres. Pour A > 0, eˡⁿ⁽ᴬ⁾ = A.';
    if (action.startsWith('lambert-scale:')) return 'Le facteur a été agrandi ou réduit. Son inverse devant le produit préserve l’égalité.';
    if (action === 'split-lambert-exponent') return 'La somme dans l’exposant devient un produit de deux exponentielles.';
    if (action === 'move-log') return 'On soustrait le même logarithme aux deux membres et on utilise ln(A) − ln(B) = ln(A/B).';
    if (action === 'divide' || action.startsWith('move-lambert-')) return 'Les deux membres sont divisés par le même nombre non nul.';
    if (action === 'transpose' || isArgumentMove(action)) return 'On ajoute le même opposé aux deux membres, puis on réduit.';
    if (action.startsWith('branches-') && after.kind === 'cases') {
        const argument = before.kind === 'lambert' ? before.z : before.kind === 'outer' ? before.right : null;
        if (argument?.q.n === -1n && argument.q.d === 1n && argument.r.n === -1n && argument.r.d === 1n)
            return 'En −1/e, les deux branches donnent la même valeur. Un seul cas suffit.';
        return 'Isole x si nécessaire, puis valide chaque cas.';
    }
    if (after.kind === 'impossible') return after.reason;
    return '';
}

export class FunctionGame {
    private frame: ResizeObserver | null = null;
    private abort: AbortController | null = null;
    private closeDrag?: () => void;
    private reductionTimer?: number;
    private history: State[];
    private draft: FunctionSnapshot;
    private message = '';
    private lambertSelection = new Set<LambertPart>();
    private scalePosition: string | null = null;

    constructor(private options: Options) {
        this.draft = options.saved ?? newSnapshot(options.level);
        this.history = replay(options.level, this.draft);
    }
    private get state() { return this.history.at(-1)!; }

    start() { this.options.save(this.draft); this.paint(); window.scrollTo(0,0); }
    detach() {
        window.clearTimeout(this.reductionTimer);
        this.reductionTimer = undefined;
        this.abort?.abort();
        this.frame?.disconnect();
        this.closeDrag?.();
    }

    private perform(action: Action) {
        if (this.reductionTimer !== undefined) return;
        if (this.draft.events.length >= 200) { this.message = 'Recommence pour repartir de l’équation initiale.'; this.paint(); return; }
        let preview: [string, string] | null = null;
        try {
            const before = this.state;
            const after = apply(before, action);
            this.history.push(after);
            this.lambertSelection.clear();
            this.scalePosition = null;
            this.draft = { ...this.draft, events: [...this.draft.events, action],
                moves: this.draft.moves + Number(countsAsMove(action)) };
            this.message = explanation(before, after, action);
            this.options.tone('drop');
            preview = reductionHTML(before, after, action);
        } catch (error) {
            this.draft = { ...this.draft, errors: this.draft.errors + 1 };
            this.message = (error as Error).message;
        }
        this.options.save(this.draft);
        const root = this.paint(preview ?? undefined);
        if (preview) this.reductionTimer = window.setTimeout(() => this.paint(), 180);
        return root;
    }

    private verify() {
        if (this.state.kind === 'cases' && solution(this.state) === null) this.perform('confirm');
        const result = solution(this.state);
        if (result !== null) this.finish(result);
        else if (this.state.kind !== 'cases') {
            this.draft = { ...this.draft, errors: this.draft.errors + 1 };
            this.message = 'Poursuis les transformations pour isoler x ou justifier l’absence de solution.';
            this.options.save(this.draft);
            this.paint();
        }
    }

    private paint(preview?: [string, string]) {
        this.detach();
        const state = this.state;
        const { level } = this.options;
        const total = functionLevels.filter(entry => entry.world === level.world).length;
        const heading = level.seed !== undefined ? 'LABORATOIRE' : `MONDE ${level.world + 1} · ${level.index+1} / ${total}`;
        const cases = state.kind === 'cases' ? `<div class="branches" aria-label="Cas réels">${state.branches.map((branch, i) =>
            `<button type="button" class="${i === state.active ? 'active' : ''}" aria-pressed="${i === state.active}" data-fn-action="case-${i}">Cas ${i+1} · ${branchHTML(branch)}${state.completed.includes(i) ? ' ✓' : ''}</button>`).join('')}</div>` : '';
        const domain = note(state);
        const root = this.options.render(`<section class="sys-game fn-game" aria-busy="${!!preview}">
            <header class="sys-heading"><div><button id="fn-back" class="text-button">← ${level.seed !== undefined ? 'Laboratoire' : 'Niveaux'}</button>
            <p class="eyebrow">${heading}</p><h1>${escape(level.title)}</h1></div>
            <button type="button" id="fn-rule" class="text-button">La règle ↗</button></header>
            <div class="sys-meter"><span><b>${this.draft.moves}</b> transformations</span><span>Objectif ★★★ : ≤ ${level.budget}</span></div>
            ${cases}<div class="sys-board fn-board"><div class="fn-line">${expression(state, !preview, preview)}</div>
            ${domain ? `<div class="fn-domain">${domain}</div>` : ''}
            <button type="button" id="fn-validate" class="primary sys-validate" aria-label="Valider l’équation">${tick}</button></div>
            <div class="context-panel sys-action-panel"><div class="context-actions fn-actions">${controls(state, this.lambertSelection)}</div></div>
            <p class="sys-feedback" role="status">${escape(this.message || (level.world === lambertWorld
                ? 'Résous dans ℝ et vérifie les branches admissibles.' : 'Isole x ou justifie l’absence de solution réelle.'))}</p>
            <div class="sys-controls"><button id="fn-undo" class="utility" ${this.history.length > 1 ? '' : 'disabled'}>↶ Annuler</button>
            <button id="fn-hint" class="utility">◉ Indice</button><button id="fn-history" class="utility">≡ Étapes</button>
            <button id="fn-restart" class="text-button">Recommencer</button></div></section>`);
        this.abort = new AbortController();
        const signal = this.abort.signal;
        const on = (selector: string, fn: () => void) => root.querySelector(selector)?.addEventListener('click', fn, { signal });
        root.querySelectorAll<HTMLButtonElement>('[data-fn-action]').forEach(button => button.onclick = () => this.perform(button.dataset.fnAction as Action));
        root.querySelectorAll<HTMLButtonElement>('[data-fn-lambert-part]').forEach(button => {
            const part = button.dataset.fnLambertPart as LambertPart;
            button.setAttribute('aria-pressed', String(this.lambertSelection.has(part)));
            button.addEventListener('click', event => {
                if (this.lambertSelection.has(part)) this.lambertSelection.delete(part);
                else this.lambertSelection.add(part);
                const next = this.paint();
                if (!event.detail) next.querySelector<HTMLButtonElement>(`[data-fn-lambert-part="${part}"]`)?.focus();
            }, { signal });
        });
        this.bindScale(root, signal);
        on('#fn-back', this.options.back);
        on('#fn-validate', () => this.verify());
        on('#fn-undo', () => {
            this.history.pop();
            this.lambertSelection.clear();
            this.scalePosition = null;
            this.draft = { ...this.draft, events: this.draft.events.slice(0,-1) };
            this.message = 'Dernière étape annulée.';
            this.options.save(this.draft);
            this.paint();
        });
        on('#fn-hint', () => {
            this.message = hint(this.state);
            this.draft = { ...this.draft, hints: this.draft.hints + 1 };
            this.options.save(this.draft);
            this.paint();
        });
        on('#fn-history', () => this.dialog('Étapes', `<ol class="fn-history">${this.history.map(s => `<li>${expression(s)}</li>`).join('')}</ol>`));
        on('#fn-rule', () => this.dialog('La règle', level.world === lambertWorld
            ? '<p>Pour utiliser W, fais apparaître la même expression dans le facteur et dans l’exposant. Par exemple, (x + 2)eˣ⁻¹ = (x + 2)eˣ⁺² × e⁻³. Déplace ensuite le facteur constant et applique W au nombre obtenu à droite. Tu peux alors isoler x.</p><p>En dessous de −1/e, il n’y a aucune valeur réelle. En −1/e, les deux branches donnent −1. Entre −1/e et 0 strictement, il y a deux valeurs distinctes. À partir de 0, on utilise seulement W₀.</p><p>W₀ donne une valeur ≥ −1. W₋₁ donne une valeur ≤ −1. La restriction affichée peut donc éliminer une branche.</p>'
            : '<p>Sur ℝ, eᵘ &gt; 0. Le logarithme s’applique aux nombres strictement positifs. ln(eᵘ) = u et eˡⁿ⁽ᴬ⁾ = A pour A &gt; 0.</p><p>Si tu prends le logarithme d’un produit de deux facteurs positifs, tu peux écrire la somme de leurs logarithmes.</p>'));
        on('#fn-restart', () => this.dialog('Recommencer ?', '<p>Repars de l’équation initiale.</p>', () => {
            this.draft = newSnapshot(level);
            this.history = [level.equation];
            this.lambertSelection.clear();
            this.scalePosition = null;
            this.message = '';
            this.start();
        }));
        this.bindDrag(root, signal);
        const board = root.querySelector<HTMLElement>('.fn-board')!;
        const formula = board.querySelector<HTMLElement>('.fn-formula');
        if (formula) this.frame = fitMathFormula(board, formula);
        if (preview) root.querySelectorAll<HTMLButtonElement>('.fn-game button:not(#fn-back)').forEach(button => button.disabled = true);
        return root;
    }

    private bindScale(root: Element, signal: AbortSignal) {
        const form = root.querySelector<HTMLFormElement>('[data-fn-scale-factor]');
        if (!form) return;
        const input = form.querySelector('input')!;
        const output = form.querySelector('output')!;
        const denominator = BigInt(form.dataset.denominator!);
        const value = () => str(rat(BigInt(input.value), denominator));
        const showValue = () => {
            output.value = value().replace('-', '−');
            input.setAttribute('aria-valuetext', output.value);
        };
        if (this.scalePosition !== null) input.value = this.scalePosition;
        showValue();
        input.addEventListener('input', () => {
            this.scalePosition = input.value;
            showValue();
        }, { signal });
        form.addEventListener('submit', event => {
            event.preventDefault();
            this.perform(`lambert-scale:${value()}`);
        }, { signal });
    }

    private bindDrag(root: Element, signal: AbortSignal) {
        root.querySelectorAll<HTMLButtonElement>('[data-fn-grip]').forEach(button => {
            const action = button.dataset.fnGrip as Action;
            const movableTerm = button.closest('.fn-movable-term');
            const movableFactor = action.startsWith('move-lambert-');
            const fromRight = button.dataset.fnSide === 'right';
            button.onclick = event => {
                if (!movableTerm && !movableFactor) root.querySelector<HTMLButtonElement>(`[data-fn-action="${action}"]`)?.focus();
                else if (event.detail === 0) this.perform(action)?.querySelector<HTMLButtonElement>('[data-fn-grip], #fn-validate')?.focus();
            };
            button.addEventListener('pointerdown', event => {
                if (event.button !== 0 || !event.isPrimary) return;
                this.closeDrag?.();
                const line = button.closest<HTMLElement>('.fn-line')!;
                const bounds = line.getBoundingClientRect();
                const equal = line.querySelector<HTMLElement>('.fn-equal')!;
                const source = (fromRight ? equal.nextElementSibling : equal.previousElementSibling)!;
                const original = [...source.childNodes];
                const gesture = new AbortController();
                let ghost: HTMLElement | null = null;
                let activeAction = action;
                let restore: (() => void) | undefined;
                let hold: number | undefined;
                let paintedSign: string | undefined;
                let center = 0;
                let body = button.innerHTML;
                let divisor: string | null = null;
                const crossedEqual = (x: number) => fromRight ? x < center : x > center;
                const clear = () => {
                    window.clearTimeout(hold);
                    ghost?.remove();
                    if (restore) { source.replaceChildren(...original); restore(); }
                    gesture.abort();
                    if (line.hasPointerCapture(event.pointerId)) line.releasePointerCapture(event.pointerId);
                    this.closeDrag = undefined;
                };
                const draw = (x: number, y: number) => {
                    if (!ghost) return;
                    const crossed = crossedEqual(x);
                    const sign = button.dataset.fnSign;
                    const shown = divisor ? crossed ? '÷ ' : ''
                        : crossed && sign ? (sign === '−' ? '+' : '−') : sign === '−' ? '−' : '';
                    if (!ghost.childNodes.length || paintedSign !== shown) {
                        ghost.innerHTML = shown + (divisor && crossed && divisor.startsWith('−') ? fenced(body) : body);
                        paintedSign = shown;
                    }
                    ghost.classList.toggle('changed-sign', crossed);
                    ghost.style.transform = `translate3d(${x}px,${y-30}px,0) translate(-50%,-50%)`;
                };
                const begin = (picked: Action) => {
                    window.clearTimeout(hold);
                    let eq: [string, string] | null = null;
                    try { eq = equationHTML(apply(this.state, picked)); } catch { return; }
                    if (!eq) return;
                    activeAction = picked;
                    divisor = divisionOperand(this.state, picked);
                    if (divisor) body = divisor;
                    line.setPointerCapture(event.pointerId);
                    source.innerHTML = eq[fromRight ? 1 : 0];
                    restore = suspendEquality(equal);
                    const separator = equal.getBoundingClientRect();
                    center = separator.left + separator.width / 2;
                    ghost = document.createElement('span');
                    ghost.className = 'sys-term-ghost fn-ghost';
                    document.body.append(ghost);
                    draw(event.clientX, event.clientY);
                    this.options.tone('lift');
                };
                this.closeDrag = clear;
                if (button.hasAttribute('data-fn-factor')) hold = window.setTimeout(() => begin('divide'), 360);
                window.addEventListener('pointermove', move => {
                    if (move.pointerId !== event.pointerId) return;
                    if (!ghost && Math.hypot(move.clientX-event.clientX, move.clientY-event.clientY) < 8) return;
                    if (!ghost) begin(action);
                    draw(move.clientX, move.clientY);
                }, { signal: gesture.signal });
                window.addEventListener('pointerup', up => {
                    if (up.pointerId !== event.pointerId) return;
                    const moved = !!ghost;
                    clear();
                    if (moved && crossedEqual(up.clientX) && up.clientX >= bounds.left && up.clientX <= bounds.right && up.clientY >= bounds.top && up.clientY <= bounds.bottom)
                        this.perform(activeAction);
                }, { signal: gesture.signal });
                for (const type of ['pointercancel', 'resize', 'equation-multitouch', 'blur'])
                    window.addEventListener(type, clear, { signal: gesture.signal });
                window.addEventListener('keydown', e => { if (e.key === 'Escape') clear(); }, { signal: gesture.signal });
            }, { signal });
        });
    }

    private dialog(title: string, content: string, confirm?: () => void) {
        const dialog = document.createElement('dialog');
        dialog.className = 'sys-modal';
        dialog.innerHTML = `<h2>${title}</h2>${content}<div class="sys-controls">${confirm ? '<button class="primary" data-confirm>Recommencer</button>' : ''}<button class="secondary" data-close>Fermer</button></div>`;
        document.body.append(dialog);
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => dialog.close();
        const accept = dialog.querySelector<HTMLButtonElement>('[data-confirm]');
        if (accept) accept.onclick = () => { dialog.close(); confirm?.(); };
        dialog.showModal();
    }

    private finish(values: Value[]) {
        const { errors, hints, moves } = this.draft;
        const score = errors === 0 && hints === 0 && moves <= this.options.level.budget ? 3 : errors <= 1 && hints <= 1 ? 2 : 1;
        this.options.complete({ stars: score, moves });
        this.options.tone('win');
        this.detach();
        const result = values.length ? fenced(values.map(v => `<span>${valueHTML(v)}</span>`).join(' ; '),'set') : '∅';
        const root = this.options.render(`<section class="sys-result fn-result"><div class="result-seal">${values.length ? '✓' : '∅'}</div>
            <h1>${values.length ? 'Équation résolue.' : 'Aucune solution réelle.'}</h1>${stars(score)}
            <div class="sys-solution" role="math">S = ${result}</div>
            <div class="sys-result-next"><button id="fn-next" class="primary">${escape(this.options.nextLabel)}</button></div>
            <div class="sys-result-stats"><span><b>${moves}</b> transformations</span><span><b>${errors}</b> erreurs</span><span><b>${hints}</b> indices</span></div>
            <div class="sys-result-links"><button id="fn-replay" class="secondary">↶ Rejouer</button><button id="fn-map" class="text-button">Retour</button></div></section>`);
        root.querySelector<HTMLButtonElement>('#fn-next')!.onclick = this.options.next;
        root.querySelector<HTMLButtonElement>('#fn-map')!.onclick = this.options.back;
        root.querySelector<HTMLButtonElement>('#fn-replay')!.onclick = () => { this.draft = newSnapshot(this.options.level); this.history = [this.options.level.equation]; this.message = ''; this.start(); };
        window.scrollTo(0,0);
    }
}
