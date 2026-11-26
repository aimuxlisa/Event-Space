/**
 * Команды и история (SPEC §9.4): «предложить → проверить → применить целиком».
 * Один жест — одна команда — один шаг истории. Временное превью в историю не попадает:
 * оно живёт в uiStore, а сюда приходит только итоговая команда при отпускании.
 *
 * Документы неизменяемы (immer): шаг истории хранит ссылку на прежний документ,
 * неизменённые части разделяются между шагами, поэтому 200 шагов занимают мало памяти.
 */
import type { SceneDoc } from "../domain/scene";

export interface Command {
  /** Для пользователя: «Переместить стол», «Удалить 3 объекта». */
  label: string;
  apply(doc: SceneDoc): SceneDoc;
}

export type CheckResult = { ok: true } | { ok: false; message: string; code?: string; conflictIds?: string[] };
export type Check = (before: SceneDoc, after: SceneDoc) => CheckResult;

export type ProposeResult = { ok: true; doc: SceneDoc } | { ok: false; message: string; code?: string; conflictIds?: string[] };

/** Применить команду к копии и проверить; действующий документ не меняется. */
export function propose(doc: SceneDoc, cmd: Command, check?: Check): ProposeResult {
  let next: SceneDoc;
  try {
    next = cmd.apply(doc);
  } catch (e) {
    return { ok: false, message: e instanceof CommandError ? e.message : "Не удалось выполнить действие", code: e instanceof CommandError ? e.code : "BAD_DATA" };
  }
  if (next === doc) return { ok: true, doc };
  const r = check ? check(doc, next) : { ok: true as const };
  return r.ok ? { ok: true, doc: next } : { ok: false, message: r.message, code: r.code, conflictIds: r.conflictIds };
}

/** Ошибка, понятная пользователю, внутри команды. */
export class CommandError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export const HISTORY_LIMIT = 200;

export interface HistoryState {
  readonly present: SceneDoc;
  readonly past: ReadonlyArray<{ doc: SceneDoc; label: string }>;
  readonly future: ReadonlyArray<{ doc: SceneDoc; label: string }>;
  readonly limit: number;
}

export function createHistory(doc: SceneDoc, limit = HISTORY_LIMIT): HistoryState {
  return { present: doc, past: [], future: [], limit };
}

export type ExecuteResult = { ok: true; history: HistoryState } | { ok: false; history: HistoryState; message: string; code?: string; conflictIds?: string[] };

export function execute(h: HistoryState, cmd: Command, check?: Check): ExecuteResult {
  const r = propose(h.present, cmd, check);
  if (!r.ok) return { ok: false, history: h, message: r.message, code: r.code, conflictIds: r.conflictIds };
  if (r.doc === h.present) return { ok: true, history: h };
  const past = [...h.past, { doc: h.present, label: cmd.label }];
  if (past.length > h.limit) past.splice(0, past.length - h.limit);
  return { ok: true, history: { ...h, present: r.doc, past, future: [] } };
}

export function undo(h: HistoryState): HistoryState {
  const last = h.past[h.past.length - 1];
  if (!last) return h;
  return { ...h, present: last.doc, past: h.past.slice(0, -1), future: [{ doc: h.present, label: last.label }, ...h.future] };
}

export function redo(h: HistoryState): HistoryState {
  const next = h.future[0];
  if (!next) return h;
  return { ...h, present: next.doc, past: [...h.past, { doc: h.present, label: next.label }], future: h.future.slice(1) };
}

export const undoLabel = (h: HistoryState): string | null => h.past[h.past.length - 1]?.label ?? null;
export const redoLabel = (h: HistoryState): string | null => h.future[0]?.label ?? null;
