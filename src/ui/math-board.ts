export function fitMathFormula(board: Element, formula: HTMLElement): ResizeObserver {
    const fit = () => {
        if (!formula.isConnected) return;
        formula.style.removeProperty('--fn-scale');
        const base = parseFloat(getComputedStyle(formula).fontSize);
        const ratio = formula.parentElement!.clientWidth / Math.max(1, formula.scrollWidth + 2);
        formula.style.setProperty('--fn-scale', String(Math.max(14 / base, Math.min(1, ratio))));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(board);
    void document.fonts.ready.then(fit);
    fit();
    return observer;
}

export function suspendEquality(equal: HTMLElement): () => void {
    const original = equal.innerHTML;
    equal.innerHTML = '<span class="fn-equal-suspended">⋯</span>';
    equal.setAttribute('aria-label', 'Transformation en cours, égalité suspendue');
    return () => { equal.innerHTML = original; equal.removeAttribute('aria-label'); };
}
