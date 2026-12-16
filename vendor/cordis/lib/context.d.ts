import { Dict } from 'cosmokit';
import { EventEmitter, Events } from './events.ts';
import { ServiceRegistry } from './reflect.ts';
import { ComponentRegistry, InjectKey } from './component.ts';
import { symbols } from './utils.ts';
import './fiber.ts';
/**
 * The properties `N:foo` of `C`, as the properties `foo` of an object.
 * Properties whose remaining names contain a colon are excluded.
 */
export type Namespace<C, N extends string> = {
    [K in keyof C as K extends `${N}:${infer R}` ? R extends `${string}:${string}` ? never : R : never]: C[K];
};
export interface Context {
    /** The root context of the application, shared by all child contexts. */
    [symbols.root]: this;
    /** Isolation map from service name to realm symbol. */
    [symbols.isolate]: Dict<symbol>;
    /** Interception map from service name to interception metadata. */
    [symbols.intercept]: Dict;
    /**
     * Event bus, whose dispatch and subscription methods are mixed onto the context.
     * @experimental
     * @hidden
     */
    [symbols.events]: EventEmitter<Events>;
    /**
     * Service registry.
     * @experimental
     */
    [symbols.services]: ServiceRegistry;
    /**
     * Component registry.
     * @experimental
     */
    [symbols.components]: ComponentRegistry;
    /** Namespace proxy exposing `std:*` services. */
    std: Namespace<this, 'std'>;
}
/**
 * The context through which a component interacts with its environment.
 * @instance ctx
 */
export declare class Context {
    /** Symbol key for the root context ({@linkcode ctx[Context.root]}). */
    static readonly root: unique symbol;
    /**
     * Symbol key for a context's listener filter predicate consulted during event dispatch.
     * @experimental
     * @hidden
     */
    static readonly filter: unique symbol;
    /** Symbol key for the service isolation map ({@linkcode ctx[Context.isolate]}). */
    static readonly isolate: unique symbol;
    /** Symbol key for the service interception map ({@linkcode ctx[Context.intercept]}). */
    static readonly intercept: unique symbol;
    /**
     * Symbol key for the event bus ({@linkcode ctx[Context.events]}).
     * @experimental
     * @hidden
     */
    static readonly events: unique symbol;
    /**
     * Symbol key for the service registry ({@linkcode ctx[Context.services]}).
     * @experimental
     */
    static readonly services: unique symbol;
    /**
     * Symbol key for the component registry ({@linkcode ctx[Context.components]}).
     * @experimental
     */
    static readonly components: unique symbol;
    /** Test whether `value` is a Cordis context. */
    static is(value: any): value is Context;
    /** Create a root context. */
    constructor();
    /**
     * Create a child context inheriting from this context with own properties of
     * `meta` shadowing inherited ones, without mutating the parent.
     */
    extend(meta?: {}): this;
    /**
     * Create a child context with an isolated realm for service `name`.
     *
     * - Reads, writes and provisions of `name` beneath the returned context resolve against `label` (a fresh unique symbol when omitted).
     * - Passing the same `label` to separate `isolate()` calls joins their realms.
     */
    isolate(name: string, label?: symbol): this;
    /**
     * Create a child context that adds interception metadata for service `name`
     * for components instantiated beneath it, without mutating the parent.
     */
    intercept<K extends InjectKey>(name: K, config: Context[K] extends {
        [symbols.metadata]: infer T;
    } ? T : never): this;
    /** @hidden */
    intercept(name: string, config: any): this;
}
