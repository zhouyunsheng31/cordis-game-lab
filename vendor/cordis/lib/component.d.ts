import { Dict } from 'cosmokit';
import { StandardSchemaV1 } from '@standard-schema/spec';
import { Context } from './context.ts';
import { EventEmitter } from './events.ts';
import { Fiber, FiberState } from './fiber.ts';
import { DisposableList, symbols } from './utils.ts';
export type Inject<M = Dict> = readonly (keyof M)[] | {
    readonly [K in keyof M]?: M[K];
};
export type InjectKey = keyof {
    [K in keyof Context & string as Context[K] extends {
        [symbols.metadata]: any;
    } ? K : never]: any;
};
/**
 * Decorator declaring a required service on a class component or class method.
 *
 * - On a class: adds `name` (with optional intercept metadata `config`) to the static `inject` map, preserving inheritance.
 * - On a method: defers execution through `ctx.inject()` during component initialization until the declared services are available.
 * @experimental
 */
export declare function Inject<K extends InjectKey>(name: K, config?: Context[K] extends {
    [symbols.metadata]: infer T;
} ? T : never): (value: any, decorator: ClassDecoratorContext<any> | ClassMethodDecoratorContext<any>) => void;
export declare namespace Inject {
    /**
     * Normalize an array, object or decorator-inherited `Inject` declaration into
     * a plain map from service name to intercept metadata (or `null`).
     */
    function resolve(inject: Inject | null | undefined, result?: Dict): Dict;
}
/**
 * A component definition passed to {@link Context.use}: a function, a class or an object with an `apply` method.
 *
 * - All three shapes receive `(ctx, config)` and accept the metadata properties of {@link Component.Base}.
 * - A function or `apply` method may return an effect (such as a cleanup function) that is reverted on unload; a class component can define `[Service.init]()` for the same purpose.
 * @expandType Component.Function code
 * @expandType Component.Constructor code
 * @expandType Component.Object code
 * @expandType Component.Base section
 */
export type Component<T = any> = Component.Function<T> | Component.Constructor<T> | Component.Object<T>;
export declare namespace Component {
    /**
     * Shared metadata properties accepted on any {@link Component} shape.
     * @instance component
     */
    interface Base<T = any> {
        /** Display name used for fiber diagnostics and default logger names. */
        name?: string;
        /** {@link https://standardschema.dev/ | Standard Schema} validator applied to configuration before activation or update. */
        Config?: StandardSchemaV1<any, T>;
        /** Services required before the component activates, as an array of service names or a map from service name to interception metadata. */
        inject?: Inject;
    }
    interface Transform<S, T> {
        schema?: true;
        Config: (config: S) => T;
    }
    interface Function<T = any> extends Base<T> {
        (ctx: Context, config: T): any;
    }
    interface Constructor<T = any> extends Base<T> {
        new (ctx: Context, config: T): any;
    }
    interface Object<T = any> extends Base<T> {
        apply(ctx: Context, config: T): any;
    }
    /**
     * Shared runtime record tracking all live fibers for a registered component callback.
     * @experimental
     * @hidden
     */
    interface Runtime {
        /** Display name copied from the first registered component shape. */
        name?: string;
        /** Live fibers currently associated with this component runtime. */
        fibers: DisposableList<Fiber>;
        /** Executable function identifying this runtime in the registry. */
        callback: globalThis.Function;
        /** Standard Schema validator applied to each fiber's configuration. */
        Config?: StandardSchemaV1;
    }
    type Parameters<P> = P extends (ctx: Context, ...args: infer R) => any ? R : P extends new (ctx: Context, ...args: infer R) => any ? R : P extends {
        apply(ctx: Context, ...args: infer R): any;
    } ? R : never;
    type Config<P> = P extends Transform<infer S, any> ? S : Parameters<P>[0];
    type Instance<P> = P extends new (...args: any) => infer I ? I : P extends {
        apply: new (...args: any) => infer I;
    } ? I : void;
    type Args<P> = undefined extends Config<P> ? [config?: Config<P>] : [config: Config<P>];
    /** Define an object component with contextual typing and preserved component shape. */
    function define<const P extends Component.Object>(component: P): P;
}
declare module './context.ts' {
    interface Context extends Pick<ComponentRegistry, 'inject' | 'use' | 'plugin'> {
    }
}
export declare namespace ComponentRegistry {
    interface Events {
        /**
         * A component fiber was registered in the registry, or removed on disposal.
         * Listeners must not change the fiber's state.
         * @experimental
         * @dispatch emit
         */
        fiber(fiber: Fiber): void;
        /**
         * A fiber was reassigned to a replacement component by {@link ComponentRegistry.replace},
         * after its dependencies are re-checked and before the fiber restarts.
         * Listeners must not change the fiber's state.
         * @experimental
         * @dispatch emit
         */
        replace(fiber: Fiber): void;
        /**
         * A fiber transitioned to a new {@linkcode FiberState}.
         * Listeners must not change the fiber's state.
         * @experimental
         * @dispatch emit
         */
        status(fiber: Fiber, oldValue: FiberState): void;
        /**
         * Resolve a fiber's raw configuration before activation or update.
         * The built-in listener validates the result of `next()` against the component's `Config` schema.
         * Listeners must not change the fiber's state.
         * @experimental
         * @dispatch cascade
         */
        config(fiber: Fiber, next: () => any): any;
        /**
         * An error that cannot be thrown to a caller occurred in `fiber`, such as a failed disposal or a rejected asynchronous listener.
         * Errors thrown and promises rejected by the listeners of this event are dropped.
         * @experimental
         * @dispatch emit
         */
        error(fiber: Fiber, error: unknown): void;
    }
}
export interface ComponentRegistry extends Pick<EventEmitter<ComponentRegistry.Events>, 'on'> {
}
/**
 * Component registry installed as `ctx[Context.components]`, managing registered components and their fibers.
 * @instance components
 */
export declare class ComponentRegistry {
    private ctx;
    private _counter;
    private _internal;
    private _aliases;
    private _events;
    /** @hidden */
    constructor(ctx: Context);
    private _reportError;
    private get counter();
    /**
     * Extract the identifying executable function from `component`.
     * @returns the executable function, or `undefined` if `component` is invalid.
     * @experimental
     * @hidden
     */
    resolve(component: Component): Function | undefined;
    private _forward;
    private _create;
    /**
     * Return the runtime record for `component` (following replacement aliases), or `undefined` if not registered.
     * @experimental
     * @hidden
     */
    get(component: Component): Component.Runtime | undefined;
    /**
     * Return whether `component` (or its replacement alias) has a registered runtime.
     * @experimental
     * @hidden
     */
    has(component: Component): boolean;
    private _unregister;
    /**
     * Replace `oldComponent` with `newComponent`.
     *
     * - Reassigns and restarts all live fibers of `oldComponent` under `newComponent`.
     * - Redirects subsequent calls using `oldComponent` (such as `ctx.use(oldComponent)`) to `newComponent`.
     * @returns the live fibers that were reassigned.
     * @experimental
     */
    replace(oldComponent: Component, newComponent: Component): Fiber[];
    /**
     * Iterate the identifying callback functions of registered runtimes.
     * @experimental
     * @hidden
     */
    keys(): MapIterator<Function>;
    /**
     * Iterate the registered `Component.Runtime` records.
     * @experimental
     * @hidden
     */
    values(): MapIterator<Component.Runtime>;
    /**
     * Iterate `[callback, runtime]` pairs of registered runtimes.
     * @experimental
     * @hidden
     */
    entries(): MapIterator<[Function, Component.Runtime]>;
    /**
     * Invoke `callback` for each registered runtime and its identifying callback.
     * @experimental
     * @hidden
     */
    forEach(callback: (value: Component.Runtime, key: Function) => void): void;
    /**
     * Run `callback` as a child component whenever all services in `deps` are
     * available, unloading and re-running it when a dependency changes.
     * Shorthand for `ctx.use({ inject: deps, apply: callback })`.
     */
    inject(deps: Inject, callback: Component.Function<void>): Fiber<void>;
    /**
     * @deprecated Use {@linkcode Context.use} instead.
     * @hidden
     */
    plugin<P extends Component>(component: P, ...args: Component.Args<P>): Fiber<Component.Instance<P>>;
    /**
     * @deprecated Use {@linkcode Context.use} instead.
     * @hidden
     */
    plugin<P extends Component>(component: P, config: any, options: Fiber.Options | undefined): Fiber<Component.Instance<P>>;
    /**
     * Instantiate `component` in the current context and return its {@linkcode Fiber}.
     * Awaiting the returned fiber waits until it settles; see {@link Fiber.then}.
     * @hidden
     */
    use<P extends Component>(component: P, ...args: Component.Args<P>): Fiber<Component.Instance<P>>;
    use<P extends Component>(component: P, config: any, 
    /**
     * lifecycle hooks and stack-capture options for the fiber.
     * @experimental
     * @hidden
     */
    options: Fiber.Options | undefined): Fiber<Component.Instance<P>>;
}
