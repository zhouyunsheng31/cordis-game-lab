import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { Context } from './context.ts';
import type { Service } from './service.ts';
/**
 * Error thrown when a value fails {@link https://standardschema.dev/ | Standard Schema} validation.
 * @experimental
 * @instance error
 */
export declare class ValidationError extends TypeError {
    /** {@link https://standardschema.dev/ | Standard Schema} validation issues reported for the value. */
    issues: readonly StandardSchemaV1.Issue[];
    /**
     * Create a `ValidationError` from {@link https://standardschema.dev/ | Standard Schema} validation issues.
     * @param message - summary prefix prepended to the formatted issue list (defaults to `'invalid config'`).
     */
    constructor(
    /** {@link https://standardschema.dev/ | Standard Schema} validation issues reported for the value. */
    issues: readonly StandardSchemaV1.Issue[], message?: string);
    /** Test whether `error` is a `ValidationError`. */
    static is(error: unknown): error is ValidationError;
    /**
     * Extract plain property keys from a Standard Schema issue path.
     * @hidden
     */
    static normalizePath(path?: StandardSchemaV1.Issue['path']): PropertyKey[];
}
/**
 * An ordered list whose entries are removed through the disposers returned on insertion.
 * @instance list
 * @experimental
 */
export declare class DisposableList<T extends WeakKey> {
    private sn;
    private head;
    private tail;
    private weak;
    /** Number of entries currently in the list. */
    get length(): number;
    /** Append `value` to the end of the list and return a disposer that removes this insertion. */
    push(value: T): () => void;
    /** Prepend `value` to the start of the list and return a disposer that removes this insertion. */
    unshift(value: T): () => void;
    /**
     * Remove the most recent insertion of `value` from the list.
     * @hidden
     */
    delete(value: T): void;
    /** Remove all entries and return them in iteration order. */
    drain(): T[];
    /** @hidden */
    [Symbol.iterator](): IterableIterator<T>;
}
export interface Tracker {
    associate?: string;
    property?: string;
    noShadow?: boolean;
}
/**
 * Shared global symbols used internally and re-exposed as static constants on `Context` and `Service`.
 * @experimental
 */
export declare const symbols: {
    shadow: symbol;
    caller: symbol;
    receiver: symbol;
    original: symbol;
    decorator: symbol;
    initHooks: symbol;
    checkProto: symbol;
    root: typeof Context.root;
    filter: typeof Context.filter;
    isolate: typeof Context.isolate;
    intercept: typeof Context.intercept;
    events: typeof Context.events;
    services: typeof Context.services;
    components: typeof Context.components;
    init: typeof Service.init;
    check: typeof Service.check;
    invoke: typeof Service.invoke;
    metadata: typeof Service.metadata;
    extend: typeof Service.extend;
    tracker: typeof Service.tracker;
    mergeIntercept: typeof Service.mergeIntercept;
    resolveIntercept: typeof Service.resolveIntercept;
};
/** @experimental */
export interface StackInfo {
    offset: number;
    error: Error;
}
/**
 * Run `callback` and splice outer stack frames from `getStack` into any
 * synchronous or asynchronous error carrying a `stack` property.
 * @experimental
 */
export declare function composeError<T>(callback: (info: StackInfo) => T, getStack?: () => string[]): T;
