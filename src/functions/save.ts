import { apply, type Action, type State } from './engine';
import { functionLevels, getFunctionLevel, previousFunctionEquation, type FunctionLevel } from './levels';

export interface FunctionResult { stars: number; moves: number }
export interface FunctionSnapshot { level: string; revision?: 2; events: Action[]; moves: number; errors: number; hints: number }
export interface FunctionData { results: Record<string, FunctionResult>; active: FunctionSnapshot | null; paused?: FunctionSnapshot }
export const freshFunctions = (): FunctionData => ({ results: {}, active: null });
const validActions = new Set<Action>(['transpose', 'divide', 'ln', 'exp', 'normalize', 'move-log',
    'move-left-x', 'move-right-x', 'move-left-constant', 'move-right-constant',
    'split-lambert-exponent', 'move-lambert-scalar', 'move-lambert-exponential',
    'gather', 'empty', 'branches-0', 'branches--1', 'branches-both', 'case-0', 'case-1', 'confirm']);
const validAction = (action: unknown) => typeof action === 'string' &&
    (validActions.has(action as Action) || /^lambert-scale:[+-]?\d{1,8}(\/[+-]?\d{1,8})?$/.test(action));
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) ? Math.min(100000, Math.max(0, value)) : 0;
export const countsAsMove = (action: Action) => action !== 'confirm' && action !== 'case-0' && action !== 'case-1';
export const newSnapshot = (level: FunctionLevel): FunctionSnapshot => ({ level: level.id, revision: 2, events: [], moves: 0, errors: 0, hints: 0 });

export function replay(level: FunctionLevel, draft: Pick<FunctionSnapshot, 'revision' | 'events'>): State[] {
    const history: State[] = [draft.revision === 2 ? level.equation : previousFunctionEquation(level)];
    for (const action of draft.events) history.push(apply(history.at(-1)!, action));
    return history;
}

export function saveFunctionDraft(data: FunctionData, level: FunctionLevel, draft: FunctionSnapshot) {
    const active = data.active;
    if (active && active.level !== level.id && getFunctionLevel(active.level)?.world !== level.world)
        data.paused = active;
    data.active = draft;
}

export function finishFunctionDraft(data: FunctionData) {
    data.active = data.paused ?? null;
    delete data.paused;
}

function decodeDraft(value: unknown): FunctionSnapshot | null {
    if (!record(value) || typeof value.level !== 'string' || !Array.isArray(value.events) || value.events.length > 200) return null;
    const level = getFunctionLevel(value.level);
    if (!level || !value.events.every(validAction)) return null;
    const events = value.events as Action[];
    const revision = value.revision === 2 ? { revision: 2 as const } : {};
    try {
        replay(level, { ...revision, events });
        return { level: level.id, ...revision, events, moves: Math.max(events.filter(countsAsMove).length, count(value.moves)),
            errors: count(value.errors), hints: count(value.hints) };
    } catch { return null; }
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
    const active = decodeDraft(value.active);
    const paused = decodeDraft(value.paused);
    data.active = active ?? paused;
    if (active && paused && getFunctionLevel(active.level)?.world !== getFunctionLevel(paused.level)?.world)
        data.paused = paused;
    return data;
}
