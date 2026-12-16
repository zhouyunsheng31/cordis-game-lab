import { Awaitable, Promisify } from 'cosmokit';
import type { Context } from './context.ts';
import type { Disposable, Fiber, FiberState } from './fiber.ts';
export type Parameters<F> = F extends (...args: infer P) => any ? P : never;
export type ReturnType<F> = F extends (...args: any) => infer R ? R : never;
export type ThisType<F> = F extends (this: infer T, ...args: any) => any ? T : never;
declare module './context.ts' {
    interface Context extends Pick<EventEmitter<Events>, EventEmitter.Method | 'parallel' | 'serial' | 'waterfall'> {
    }
}
/**
 * Options of an event listener, accepted by `on()` and `once()`.
 * @instance options
 */
export interface EventOptions {
    /** Insert the listener before existing listeners for the same event. */
    prepend?: boolean;
    /**
     * Receive dispatches regardless of the receiver's `[Context.filter]`.
     * @experimental
     * @hidden
     */
    global?: boolean;
}
export interface Hook extends EventOptions {
    ctx: Context;
    callback: (...args: any[]) => any;
    removed?: boolean;
}
export declare namespace EventEmitter {
    type Method = 'on' | 'once' | 'emit' | 'emitAsync' | 'bail' | 'bailAsync' | 'cascade';
    interface Options {
        /**
         * Prefix of the effect labels of registered listeners, defaulting to `'ctx'`.
         * @experimental
         */
        label?: string;
        /**
         * Intercept listener registration, called with the owner context as `this`.
         *
         * - `next()` performs the default registration and returns its disposer.
         * - Returning without calling `next()` replaces the default registration.
         * @experimental
         */
        register?: (this: Context, name: keyof any, listener: (...args: any[]) => any, options: EventOptions, next: (listener?: (...args: any[]) => any, options?: EventOptions) => Disposable<void>) => Disposable<void>;
    }
}
/**
 * Typed event subscription and dispatch with automatic listener cleanup when a component unloads.
 *
 * - Each listener is removed automatically when the fiber of its owner context unloads.
 * - When reached through a traced object (such as a service), the owner context is the use-site context; otherwise it is `ctx`.
 * @instance events
 */
export declare class EventEmitter<E = Events> {
    private ctx;
    private options;
    private _hooks;
    /**
     * Create an `EventEmitter` scoped to `ctx`.
     * @expandType EventEmitter.Options section
     */
    constructor(ctx: Context, options?: EventEmitter.Options);
    /**
     * Define `methods` on `proto`, each forwarding to the emitter held in `property` of the receiver.
     * Throws if `proto` already defines one of `methods`.
     * @experimental
     * @expandType EventEmitter.Method
     */
    static mixin(proto: {}, property: string, methods: readonly EventEmitter.Method[]): void;
    private _resolve;
    /**
     * Dispatch an event synchronously to all matching listeners.
     *
     * - Every matching listener still registered when reached runs even if an earlier listener throws.
     * - Thrown errors are collected and rethrown together as an `AggregateError`.
     */
    emit<K extends keyof E>(name: K, ...args: Parameters<E[K]>): void;
    /** @hidden */
    emit<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): void;
    /**
     * Dispatch an event asynchronously to all matching listeners concurrently.
     *
     * - Every matching listener still registered when reached runs even if an earlier listener fails.
     * - Failures are collected and rejected together as an `AggregateError` after all listeners settle.
     */
    emitAsync<K extends keyof E>(name: K, ...args: Parameters<E[K]>): Promise<void>;
    /** @hidden */
    emitAsync<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): Promise<void>;
    /**
     * Dispatch an event synchronously in order until a matching listener
     * returns a non-nullish value.
     * @returns the first non-nullish return value, or `undefined` if none bails.
     */
    bail<K extends keyof E>(name: K, ...args: Parameters<E[K]>): ReturnType<E[K]>;
    /** @hidden */
    bail<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): ReturnType<E[K]>;
    /**
     * Dispatch an event asynchronously in order, awaiting each matching
     * listener until one returns a non-nullish value.
     * @returns the first non-nullish return value, or `undefined` if none bails.
     */
    bailAsync<K extends keyof E>(name: K, ...args: Parameters<E[K]>): Promisify<ReturnType<E[K]>>;
    /** @hidden */
    bailAsync<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): Promisify<ReturnType<E[K]>>;
    /**
     * Dispatch an event whose final argument is a `next` continuation.
     *
     * - Listeners wrap the remaining chain outermost-first; calling `next()` invokes the next listener and finally the supplied callback.
     * - Omitting `next()` short-circuits the remainder of the chain.
     */
    cascade<K extends keyof E>(name: K, ...args: Parameters<E[K]>): ReturnType<E[K]>;
    /** @hidden */
    cascade<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): ReturnType<E[K]>;
    /**
     * @deprecated Use `emitAsync()` instead.
     * @hidden
     */
    parallel<K extends keyof E>(name: K, ...args: Parameters<E[K]>): Promise<void>;
    /**
     * @deprecated Use `emitAsync()` instead.
     * @hidden
     */
    parallel<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): Promise<void>;
    /**
     * @deprecated Use `bailAsync()` instead.
     * @hidden
     */
    serial<K extends keyof E>(name: K, ...args: Parameters<E[K]>): Promisify<ReturnType<E[K]>>;
    /**
     * @deprecated Use `bailAsync()` instead.
     * @hidden
     */
    serial<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): Promisify<ReturnType<E[K]>>;
    /**
     * @deprecated Use `cascade()` instead.
     * @hidden
     */
    waterfall<K extends keyof E>(name: K, ...args: Parameters<E[K]>): ReturnType<E[K]>;
    /**
     * @deprecated Use `cascade()` instead.
     * @hidden
     */
    waterfall<K extends keyof E>(thisArg: NoInfer<ThisType<E[K]>>, name: K, ...args: Parameters<E[K]>): ReturnType<E[K]>;
    private _register;
    private _unregister;
    /**
     * Register an event listener that is removed when the fiber of its owner context unloads.
     * @returns a disposer that unregisters the listener.
     */
    on<K extends keyof E>(name: K, listener: E[K], options?: EventOptions): Disposable<void>;
    /**
     * Register an event listener that unregisters itself upon its first invocation.
     * @returns a disposer that unregisters the listener before it fires.
     */
    once<K extends keyof E>(name: K, listener: E[K], options?: EventOptions): Disposable<void>;
}
export interface Events {
    /**
     * @experimental
     * @deprecated Use `ctx[Context.components].on('fiber')` instead.
     * @dispatch emit
     * @hidden
     */
    'internal/fiber'(fiber: Fiber): void;
    /**
     * @experimental
     * @deprecated Use `ctx[Context.components].on('replace')` instead.
     * @dispatch emit
     * @hidden
     */
    'internal/replace'(fiber: Fiber): void;
    /**
     * @experimental
     * @deprecated Use `ctx[Context.components].on('status')` instead.
     * @dispatch emit
     * @hidden
     */
    'internal/status'(fiber: Fiber, oldValue: FiberState): void;
    /**
     * @experimental
     * @deprecated Use `ctx[Context.services].on('service')` instead.
     * @dispatch emit
     * @hidden
     */
    'internal/service'(this: Context, name: string, value: any): void;
    /**
     * @experimental
     * @deprecated Use `ctx.fiber.on('update')` instead.
     * @dispatch cascade
     * @hidden
     */
    'internal/update'(this: Fiber, resolvedConfig: any, next: () => Awaitable<void>): Awaitable<void>;
    /**
     * @experimental
     * @deprecated Use `ctx[Context.components].on('config')` instead.
     * @dispatch cascade
     * @hidden
     */
    'internal/config'(fiber: Fiber, next: () => any): any;
    /**
     * @experimental
     * @deprecated Use `ctx[Context.services].on('get')` instead.
     * @dispatch cascade
     * @hidden
     */
    'internal/get'(ctx: Context, name: string, error: Error, next: () => any): any;
    /**
     * @experimental
     * @deprecated Use `ctx[Context.services].on('set')` instead.
     * @dispatch cascade
     * @hidden
     */
    'internal/set'(ctx: Context, name: string, value: any, error: Error, next: () => boolean): boolean;
}
