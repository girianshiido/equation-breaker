import { apply, type Action, type State } from './engine';
import { functionLevels, getFunctionLevel, type FunctionLevel } from './levels';

export interface FunctionResult { stars: number; moves: number }
export interface FunctionSnapshot { level: string; events: Action[]; moves: number; errors: number; hints: number }
export interface FunctionData { results: Record<string, FunctionResult>; active: FunctionSnapshot | null }
export const freshFunctions = (): FunctionData => ({ results: {}, active: null });
const validActions = new Set<Action>(['transpose', 'divide', 'ln', 'exp', 'normalize', 'move-log',
    'move-left-x', 'move-right-x', 'move-left-constant', 'move-right-constant',
    'gather', 'empty', 'branches-0', 'branches--1', 'branches-both', 'case-0', 'case-1', 'confirm']);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) ? Math.min(100000, Math.max(0, value)) : 0;
export const countsAsMove = (action: Action) => action !== 'confirm' && action !== 'case-0' && action !== 'case-1';
export const newSnapshot = (level: FunctionLevel): FunctionSnapshot => ({ level: level.id, events: [], moves: 0, errors: 0, hints: 0 });

export function replay(level: FunctionLevel, events: Action[]): State[] {
    const history: State[] = [level.equation];
    for (const action of events) history.push(apply(history.at(-1)!, action));
    return history;
}

export function decodeFunctions(value: unknown): FunctionData {
    const data = freshFunctions();
    if (!record(value)) return data;
    const results = value.results;
    if (record(results)) for (const level of functionLevels) {
        const result = results[level.id];
        if (record(result) && count(result.stars))
            data.results[level.id] = { stars: Math.min(3, count(result.stars)), moves: count(result.moves) };
    }
    const active = value.active;
    if (!record(active) || typeof active.level !== 'string' || !Array.isArray(active.events) || active.events.length > 200) return data;
    const level = getFunctionLevel(active.level);
    if (!level || !active.events.every(action => validActions.has(action))) return data;
    const events = active.events as Action[];
    try {
        replay(level, events);
        data.active = { level: level.id, events, moves: Math.max(events.filter(countsAsMove).length, count(active.moves)),
            errors: count(active.errors), hints: count(active.hints) };
    } catch { /* Discard an invalid journal while keeping completed levels. */ }
    return data;
}
