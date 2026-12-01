import { escape } from '../math/format';
import { fenced } from '../ui/math';
import { fitMathFormula, suspendEquality } from '../ui/math-board';
import type { Cue } from '../ui/sound';
import { apply, canFactor, hint, initial, monic, type State, type Action } from './engine';
import { complexCampaignWorld, complexLevels, type ComplexLevel } from './levels';
import { gZero } from './numbers';
import { coefficientHTML, equationHTML, gaussianHTML, solutionHTML, type Selection } from './render';
import { complexMove, newComplexSnapshot, replayComplex, type ComplexResult, type ComplexSnapshot } from './save';

type Slot = Parameters<Selection['has']>[0];
interface Options {
    level: ComplexLevel;
    saved?: ComplexSnapshot;
    render: (html: string) => HTMLElement;
    save: (snapshot: ComplexSnapshot) => void;
    complete: (result: ComplexResult) => void;
    back: () => void;
    next: () => void;
    tone: (cue: Cue) => void;
}
const button = (action: Action, label: string) => `<button type="button" class="action" data-cx-action="${action}">${label}</button>`;
const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';

function formula(state: State, selection?: Selection): string {
    const [left, right] = equationHTML(state, selection);
    return `<span class="fn-formula" role="group" aria-label="Équation"><span>${left}</span><span class="fn-equal">=</span><span>${right}</span></span>`;
}

function controls(state: State, selected: Selection): string {
    const help = (message: string) => `<p class="selection-help">${message}</p>`;
    if (state.kind === 'polynomial') {
        const rewrite = selected.has('0') && !state.written ? button('write-0', 'Écrire comme l’opposé d’un carré') : '';
        if (!monic(state.a)) return button('divide', 'Diviser par ' + coefficientHTML(state.a)) + rewrite;
        if (selected.has('quadratic') && selected.has('linear')) return button('complete', 'Compléter le carré') + rewrite;
        if (rewrite) return rewrite;
        return help('Sélectionne les termes en z² et en z.');
    }
    if (state.kind === 'product') return button('split', 'Ouvrir les cas du produit nul');
    if (state.kind === 'cases') return help(state.lines[state.active].isolated ? 'Valide la valeur de z avec la coche.'
        : 'Glisse la constante de l’autre côté pour isoler z.');
    if (!state.terms.length) return button('split', gZero(state.right) ? 'Résoudre le carré nul' : 'Ouvrir les deux cas du carré');
    if (selected.has('0') && selected.has('1') && state.terms.length === 2) return button('merge', 'Fusionner les constantes');
    const rewrite = state.terms.flatMap((term, index) => {
        const slot = index === 0 ? '0' : '1';
        return selected.has(slot) && !term.written ? [button(`write-${slot}`, 'Écrire comme l’opposé d’un carré')] : [];
    });
    if (canFactor(state)) rewrite.push(button('factor', 'Factoriser · a² − b²'));
    return rewrite.join('') || help(state.terms.length === 2 ? 'Sélectionne les constantes pour les fusionner ou glisse-les à droite.'
        : 'Touche la constante pour la réécrire ou glisse-la à droite.');
}

export class ComplexGame {
    private draft: ComplexSnapshot;
    private history: State[];
    private selected = new Set<Slot>();
    private abort?: AbortController;
    private observer?: ResizeObserver;
    private cancelDrag?: () => void;
    private message = '';

    constructor(private options: Options) {
        this.draft = options.saved ?? newComplexSnapshot(options.level);
        this.history = replayComplex(options.level, this.draft.events);
    }
    private get state() { return this.history.at(-1)!; }

    start() {
        if (this.state.kind === 'cases' && this.state.lines.every(line => line.done)) { this.finish(); return; }
        this.options.save(this.draft); this.paint(); window.scrollTo(0, 0);
    }
    detach() { this.cancelDrag?.(); this.abort?.abort(); this.observer?.disconnect(); }

    private perform(action: Action) {
        if (this.draft.events.length >= 200) {
            this.message = 'Recommence pour repartir de l’équation initiale.';
            this.paint();
            return;
        }
        try {
            const state = apply(this.state, action);
            this.history.push(state);
            this.draft = { ...this.draft, events: [...this.draft.events, action], moves: this.draft.moves + Number(complexMove(action)) };
            this.selected.clear();
            this.message = '';
            this.options.tone('drop');
        } catch (error) {
            this.message = (error as Error).message;
            this.draft.errors++;
        }
        this.options.save(this.draft);
        if (this.state.kind === 'cases' && this.state.lines.every(line => line.done)) this.finish();
        else this.paint();
    }

    private paint() {
        this.detach();
        const { level } = this.options;
        const state = this.state;
        const heading = level.seed !== undefined ? 'LABORATOIRE' : `MONDE ${complexCampaignWorld + 1} · ${level.index + 1} / ${complexLevels.length}`;
        const cases = state.kind === 'cases' && state.lines.length > 1 ? `<div class="branches" aria-label="Cas">${state.lines.map((line, index) =>
            `<button type="button" data-cx-action="case-${index}" class="${index === state.active ? 'active' : ''}" aria-pressed="${index === state.active}">Cas ${index + 1}${line.done ? ' ✓' : ''}</button>`).join('')}</div>` : '';
        const root = this.options.render(`<section class="sys-game fn-game cx-game">
            <header class="sys-heading"><div><button id="cx-back" class="text-button">← ${level.seed !== undefined ? 'Laboratoire' : 'Niveaux'}</button>
                <p class="eyebrow">${heading}</p><h1>${escape(level.title)}</h1></div>
                <button id="cx-rule" class="text-button">La règle ↗</button></header>
            <div class="sys-meter"><span><b>${this.draft.moves}</b> transformations</span><span>Objectif ★★★ : ≤ ${level.budget}</span></div>
            ${cases}<div class="sys-board fn-board"><div class="fn-line">${formula(state, this.selected)}</div>
            <button type="button" id="cx-validate" class="primary sys-validate" aria-label="Valider l’équation">${tick}</button></div>
            <div class="context-panel sys-action-panel"><div class="context-actions fn-actions">${controls(state, this.selected)}</div></div>
            <p class="sys-feedback" role="status">${escape(this.message || (level.index === 0 ? 'Dans ℂ, i² = −1.' : 'Résous l’équation dans ℂ.'))}</p>
            <div class="sys-controls"><button id="cx-undo" class="utility" ${this.history.length > 1 ? '' : 'disabled'}>↶ Annuler</button>
            <button id="cx-hint" class="utility">◉ Indice</button><button id="cx-history" class="utility">≡ Étapes</button>
            <button id="cx-restart" class="text-button">Recommencer</button></div></section>`);
        this.abort = new AbortController();
        const { signal } = this.abort;
        const on = (selector: string, handler: () => void) => root.querySelector(selector)?.addEventListener('click', handler, { signal });
        root.querySelectorAll<HTMLButtonElement>('[data-cx-action]').forEach(control =>
            control.addEventListener('click', () => this.perform(control.dataset.cxAction as Action), { signal }));
        root.querySelectorAll<HTMLButtonElement>('[data-cx-select]').forEach(term => {
            const slot = term.dataset.cxSelect as Slot;
            term.addEventListener('click', () => {
                if (this.selected.has(slot)) this.selected.delete(slot);
                else this.selected.add(slot);
                this.paint().querySelector<HTMLButtonElement>(`[data-cx-select="${slot}"]`)?.focus({ preventScroll: true });
            }, { signal });
            if (term.dataset.cxMove) this.bindMove(term, root, signal, term.dataset.cxMove as Action);
        });
        on('#cx-back', this.options.back);
        on('#cx-validate', () => {
            if (state.kind === 'cases' && state.lines[state.active].isolated && !state.lines[state.active].done) this.perform('confirm');
            else {
                this.draft.errors++;
                this.message = state.kind === 'cases' && state.lines[state.active].done ? 'Ce cas est déjà validé.' : 'Isole z dans chaque cas avant de valider.';
                this.options.save(this.draft);
                this.paint();
            }
        });
        on('#cx-undo', () => {
            if (this.history.length <= 1) return;
            const action = this.draft.events.at(-1)!;
            this.history.pop();
            this.draft = { ...this.draft, events: this.draft.events.slice(0, -1), moves: this.draft.moves - Number(complexMove(action)) };
            this.selected.clear();
            this.options.save(this.draft);
            this.paint();
        });
        on('#cx-hint', () => { this.draft.hints++; this.message = hint(this.state); this.options.save(this.draft); this.paint(); });
        on('#cx-history', () => this.modal('Étapes', `<ol class="fn-history">${this.history.map(s => `<li>${formula(s)}</li>`).join('')}</ol>`));
        on('#cx-rule', () => this.modal('La règle',
            '<p>Dans ℂ, i² = −1, donc 9 = −(3i)². La différence de deux carrés permet alors de factoriser z² + 9 en (z − 3i)(z + 3i).</p><p>Après division par le coefficient de z², sélectionne z² et le terme en z. Pour compléter le carré, prends la moitié du coefficient de z et compense son carré.</p><p>Si (z + h)² = k, alors z + h vaut l’une des racines carrées de k. Pour k = 0, un seul cas suffit.</p>'));
        on('#cx-restart', () => this.modal('Recommencer ?', '<p>Repars de l’équation initiale.</p>', () => this.restart()));
        this.observer = fitMathFormula(root.querySelector('.fn-board')!, root.querySelector<HTMLElement>('.fn-formula')!);
        return root;
    }

    private bindMove(term: HTMLButtonElement, root: Element, signal: AbortSignal, action: Action) {
        const fromRight = action === 'move-right';
        term.addEventListener('keydown', event => {
            if (event.altKey && event.key === (fromRight ? 'ArrowLeft' : 'ArrowRight')) { event.preventDefault(); this.perform(action); }
        }, { signal });
        term.addEventListener('pointerdown', event => {
            if (event.button !== 0 || !event.isPrimary) return;
            this.cancelDrag?.();
            const equal = root.querySelector<HTMLElement>('.fn-equal')!;
            const line = equal.closest<HTMLElement>('.fn-line')!;
            const board = line.getBoundingClientRect();
            const source = (fromRight ? equal.nextElementSibling : equal.previousElementSibling)!;
            const original = [...source.childNodes];
            const operand = action === 'divide' && this.state.kind === 'polynomial' ? this.state.a : null;
            let center = 0;
            const crossed = (x: number) => fromRight ? x < center : x > center;
            const drag = new AbortController();
            let ghost: HTMLElement | null = null;
            let restore: (() => void) | undefined;
            let lastCrossed: boolean | undefined;
            const clear = () => {
                ghost?.remove();
                if (restore) { source.replaceChildren(...original); restore(); }
                drag.abort();
                if (line.hasPointerCapture(event.pointerId)) line.releasePointerCapture(event.pointerId);
                this.cancelDrag = undefined;
            };
            this.cancelDrag = clear;
            window.addEventListener('pointermove', move => {
                if (move.pointerId !== event.pointerId) return;
                if (!ghost && Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < 8) return;
                if (!ghost) {
                    line.setPointerCapture(event.pointerId);
                    ghost = document.createElement('span');
                    ghost.className = 'sys-term-ghost fn-ghost';
                    document.body.append(ghost);
                    source.innerHTML = equationHTML(apply(this.state, action))[fromRight ? 1 : 0];
                    restore = suspendEquality(equal);
                    const separator = equal.getBoundingClientRect();
                    center = separator.left + separator.width / 2;
                    this.options.tone('lift');
                }
                const other = crossed(move.clientX);
                const negative = term.dataset.cxSign === '−';
                if (other !== lastCrossed) {
                    ghost.innerHTML = operand ? other ? '÷ ' + coefficientHTML(operand) : gaussianHTML(operand)
                        : (other ? negative ? '+' : '−' : negative ? '−' : '') + term.innerHTML;
                    ghost.classList.toggle('changed-sign', other);
                    lastCrossed = other;
                }
                ghost.style.transform = `translate3d(${move.clientX}px,${move.clientY - 30}px,0) translate(-50%,-50%)`;
            }, { signal: drag.signal });
            window.addEventListener('pointerup', up => {
                if (up.pointerId !== event.pointerId) return;
                const moved = !!ghost;
                clear();
                if (!moved) return;
                if (crossed(up.clientX) && up.clientX >= board.left && up.clientX <= board.right && up.clientY >= board.top && up.clientY <= board.bottom)
                    this.perform(action);
            }, { signal: drag.signal });
            for (const type of ['pointercancel', 'resize', 'equation-multitouch', 'blur'])
                window.addEventListener(type, clear, { signal: drag.signal });
            window.addEventListener('keydown', event => { if (event.key === 'Escape') clear(); }, { signal: drag.signal });
        }, { signal });
    }

    private restart() {
        this.draft = newComplexSnapshot(this.options.level); this.history = [initial(this.options.level.equation)];
        this.selected.clear(); this.message = ''; this.start();
    }

    private modal(title: string, content: string, confirm?: () => void) {
        const dialog = document.createElement('dialog');
        dialog.className = 'sys-modal';
        dialog.innerHTML = `<h2>${title}</h2>${content}<div class="sys-controls">${confirm ? '<button class="primary" data-cx-accept>Recommencer</button>' : ''}<button class="secondary" data-cx-close>Fermer</button></div>`;
        document.body.append(dialog);
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        dialog.querySelector<HTMLButtonElement>('[data-cx-close]')!.onclick = () => dialog.close();
        const accept = dialog.querySelector<HTMLButtonElement>('[data-cx-accept]');
        if (accept) accept.onclick = () => { dialog.close(); confirm?.(); };
        dialog.showModal();
    }

    private finish() {
        const state = this.state;
        if (state.kind !== 'cases') return;
        const { errors, hints, moves } = this.draft;
        const score = errors === 0 && hints === 0 && moves <= this.options.level.budget ? 3 : errors <= 1 && hints <= 1 ? 2 : 1;
        this.options.complete({ stars: score, moves });
        this.options.tone('win');
        this.detach();
        const solution = state.lines.map(line => `<span>${solutionHTML(state.shift, state.radicand, line.sign)}</span>`).join(' ; ');
        const root = this.options.render(`<section class="sys-result fn-result cx-result"><div class="result-seal">✓</div>
            <h1>Équation résolue dans ℂ.</h1><span class="stars" aria-label="${score} étoiles sur 3">${'★'.repeat(score)}${'☆'.repeat(3 - score)}</span>
            <div class="sys-solution" role="math">S = ${fenced(solution, 'set')}</div>
            <div class="sys-result-next"><button id="cx-next" class="primary">${this.options.level.seed !== undefined ? 'Nouvelle équation →' : 'Continuer →'}</button></div>
            <div class="sys-result-stats"><span><b>${moves}</b> transformations</span><span><b>${errors}</b> erreurs</span><span><b>${hints}</b> indices</span></div>
            <div class="sys-result-links"><button id="cx-replay" class="secondary">↶ Rejouer</button><button id="cx-map" class="text-button">Retour</button></div></section>`);
        root.querySelector<HTMLButtonElement>('#cx-next')!.onclick = this.options.next;
        root.querySelector<HTMLButtonElement>('#cx-map')!.onclick = this.options.back;
        root.querySelector<HTMLButtonElement>('#cx-replay')!.onclick = () => this.restart();
        window.scrollTo(0, 0);
    }
}
