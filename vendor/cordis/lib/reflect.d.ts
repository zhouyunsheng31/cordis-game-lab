import { Dict } from 'cosmokit';
import { Context } from './context.ts';
import { EventEmitter } from './events.ts';
import type { Disposable, Fiber } from './fiber.ts';
declare module './context.ts' {
    interface Context extends Pick<ServiceRegistry, 'get' | 'set' | 'provide'> {
    }
}
/**
 * Context property descriptor registered on `ServiceRegistry`.
 * @experimental
 */
export type Property = Property.Service | Property.Accessor;
/** @experimental */
export declare namespace Property {
    interface Service {
        type: 'service';
    }
    interface Accessor {
        type: 'accessor';
        /**
         * Compute the property value. Throwing the provided stack-less `error`
         * placeholder raises a native `Error` carrying its message and caller stack.
         */
        get: (this: Context, receiver: any, error: Error) => any;
        /**
         * Assign the property value; return `false` to reject the write.
         * Throwing `error` raises a native `Error` carrying its message and caller stack.
         */
        set?: (this: Context, value: any, receiver: any, error: Error) => boolean;
    }
}
/**
 * Active service implementation record stored in `ServiceRegistry.store`.
 * @experimental
 */
export interface Impl {
    uid: number;
    name: string;
    ctx: Context;
    dependents: Set<Fiber>;
    release?: () => void;
    value?: any;
    check?: () => boolean;
    isolate: symbol;
}
export declare namespace ServiceRegistry {
    interface Events {
        /**
         * A service binding was refreshed in the matching isolation realm.
         * @experimental
         * @dispatch emit
         */
        service(this: Context, name: string, value: any): void;
        /**
         * Intercept a service property read on a component context.
         * Throwing `error` produces an `Error` with the caller's stack trace.
         * @experimental
         * @dispatch cascade
         */
        get(ctx: Context, name: string, error: Error, next: () => any): any;
        /**
         * Intercept a service property assignment on a context.
         * Throwing `error` produces an `Error` with the caller's stack trace.
         * @experimental
         * @dispatch cascade
         */
        set(ctx: Context, name: string, value: any, error: Error, next: () => boolean): boolean;
    }
}
export interface ServiceRegistry extends Pick<EventEmitter<ServiceRegistry.Events>, 'on'> {
}
/**
 * Service registry installed as `ctx[Context.services]`, managing service registration, resolution and notifications.
 * @instance services
 */
export declare class ServiceRegistry {
    private ctx;
    /** Proxy traps implementing property resolution on `Context`. */
    private static handler;
    /**
     * Map from isolation realm symbols to active service implementation records.
     * @experimental
     * @hidden
     */
    store: Dict<Impl, symbol>;
    private props;
    private _implCounter;
    private _events;
    /** @hidden */
    constructor(ctx: Context);
    /**
     * Get a service value without requiring `inject`.
     * - If no fiber provides the service in the current isolation realm, returns `undefined`.
     * - If the providing fiber is {@link Fiber.isReady | ready}, returns the service.
     * - If the calling fiber or one of its ancestors provides the service, or the calling code has the service injected,
     *   returns the service.
     * - Otherwise, returns `undefined`.
     */
    get<K extends string & keyof Context>(name: K): undefined | Context[K];
    /** @hidden */
    get(name: string): any;
    /** Look up the `Impl` record for `name` in the current isolation realm. */
    private _getImpl;
    /**
     * Replace the value of a service provided by the current fiber.
     * Throws if `name` is not provided in the current realm or is provided by another fiber.
     * @experimental
     */
    set<K extends string & keyof Context>(name: K, value: undefined | Context[K]): boolean;
    /** @hidden */
    set(name: string, value: any): boolean;
    /**
     * Register a service implementation that is removed on unload.
     *
     * - Throws if `name` is already declared on `Context` or already provided in the same isolation realm.
     * - Disposal notifies dependents and waits for all dependent fibers to finish unloading before withdrawing the provision.
     * @param check - optional availability predicate evaluated in a dependent's context.
     * @returns a disposer that unregisters the service.
     * @experimental
     */
    provide<K extends string & keyof Context>(name: K, value?: Context[K], check?: () => boolean): Disposable<Promise<void>>;
    /** @hidden */
    provide(name: string, value?: any, check?: () => boolean): Disposable<Promise<void>>;
    /**
     * Re-evaluate fibers depending on `names` within isolation realms matching `filter`.
     * @experimental
     */
    notify(names: readonly string[], filter?: (ctx: Context, name: string) => boolean): void;
    /**
     * Define a computed context property backed by `get` and optional `set` hooks.
     * Throws if `name` is already declared.
     * @experimental
     * @hidden
     */
    accessor(name: string, options: Omit<Property.Accessor, 'type'>): Disposable<boolean>;
    /**
     * Expose `name:key` as `ctx[name][key]` in the accessing context.
     * @experimental
     * @hidden
     */
    namespace(name: string): Disposable<boolean>;
    /**
     * Forward selected members of service `name` onto `ctx` as accessors.
     * @param mixins - property names to forward as-is, or a map from source keys to context keys.
     * @experimental
     * @hidden
     */
    mixin<K extends keyof Context>(name: K, mixins: readonly (string & keyof Context & keyof Context[K])[] | Dict<string>): Disposable<Promise<void>>;
    /** @hidden */
    mixin<T extends {}>(source: T, mixins: readonly (string & keyof Context & keyof T)[] | Dict<string>): Disposable<Promise<void>>;
    /** @hidden */
    mixin(source: any, mixins: readonly string[] | Dict<string>): Disposable<Promise<void>>;
    private trace;
    private bind;
}
