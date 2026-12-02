import { actions, apply, initial, type Action, type State } from './engine';
import { complexLevels, getComplexLevel, type ComplexLevel } from './levels';

export type ComplexResult = { stars: number; moves: number };
export type ComplexSnapshot = { level: string; events: Action[]; moves: number; errors: number; hints: number };
export type ComplexData = { results: Record<string, ComplexResult>; active: ComplexSnapshot | null };
export const freshComplex = (): ComplexData => ({ results: {}, active: null });
export const complexMove = (action: Action) => action !== 'confirm' && action !== 'case-0' && action !== 'case-1';
export const newComplexSnapshot = (level: ComplexLevel): ComplexSnapshot => ({ level: level.id, events: [], moves: 0, errors: 0, hints: 0 });

export function replayComplex(level: ComplexLevel, events: Action[]): State[] {
    const states = [initial(level.equation)];
    for (const action of events) states.push(apply(states.at(-1)!, action));
    return states;
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown, limit = 100000) => typeof value === 'number' && Number.isSafeInteger(value) ? Math.min(limit, Math.max(0, value)) : 0;
const allowed = new Set<string>(actions);
export function decodeComplex(value: unknown): ComplexData {
    const data = freshComplex();
    if (!record(value)) return data;
    const results = value.results;
    if (record(results)) for (const level of complexLevels) {
        const result = results[level.id];
        if (record(result) && count(result.stars, 3)) data.results[level.id] = { stars: count(result.stars, 3), moves: count(result.moves) };
    }
    const active = value.active;
    if (!record(active) || typeof active.level !== 'string' || !Array.isArray(active.events) || active.events.length > 200) return data;
    const level = getComplexLevel(active.level);
    if (!level || !active.events.every(action => typeof action === 'string' && allowed.has(action))) return data;
    let events = active.events as Action[];
    try {
        const states = replayComplex(level, events);
        const oldSplit = events.findIndex((action, index) => action === 'split' && states[index].kind === 'product');
        if (oldSplit >= 0) {
            const updated = [...events];
            updated[oldSplit] = 'split-product';
            try {
                replayComplex(level, updated);
                events = updated;
            } catch { /* Keep confirmed cases that used the earlier sequence. */ }
        }
        data.active = { level: level.id, events, moves: Math.max(events.filter(complexMove).length, count(active.moves)),
            errors: count(active.errors), hints: count(active.hints) };
    } catch { /* Invalid history cannot replace the saved results. */ }
    return data;
}
