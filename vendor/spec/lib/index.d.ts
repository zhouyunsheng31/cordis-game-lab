import { Context, Fiber, FiberState, Inject } from 'cordis';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Dict } from 'cosmokit';
import { JsExpr, SourceLocation } from './expression.ts';
export { isJsExpr, isRawValue } from './expression.ts';
export type { JsExpr, RawValue, SourceLocation } from './expression.ts';
export { getImporter, importModule, setImporter, unwrapExports } from './import.ts';
export type { Importer } from './import.ts';
declare module 'cordis' {
    interface Context {
        /**
         * The nearest `Spec` instance of this context.
         * `Spec` is a thenable, so awaiting it or returning it from an async function settles with its declaration.
         * @experimental
         */
        spec: Spec;
        /**
         * Active `Spec` instance bound to this context, if any.
         * @experimental
         */
        [Spec.key]?: Spec;
        /**
         * Host capabilities provided to specs within this context.
         * @experimental
         */
        [Spec.hostKey]?: SpecHost;
    }
}
export interface SpecConfig {
    id?: string;
    name: string;
    config?: any;
    disabled?: boolean | JsExpr | null;
    intercept?: Dict | null;
    inject?: Inject | JsExpr | null;
    isolate?: Dict<true | string> | null;
}
/**
 * The capabilities that a container provides to the specs within its context through `ctx[Spec.hostKey]`.
 * @experimental
 */
export interface SpecHost {
    /** Host context whose `std:fs` resolves relative `name` values and whose `std:logger` reports errors. */
    ctx: Context;
    /** Locate a value (or an offset inside a JS expression) of the declaration of `spec` in its source. */
    locate?(spec: Spec, path: readonly PropertyKey[], offset?: number): SourceLocation | undefined;
    /** Report a lifecycle step of the inner fiber of `spec`. */
    report?(type: 'apply' | 'reload' | 'unload', fiber: Fiber, spec: Spec): void;
    /**
     * Persist a change written back by the component of `spec`:
     * - `{ config }` for a self-update;
     * - `{ disabled: true }` for a self-disposal.
     */
    commit?(spec: Spec, patch: Partial<SpecConfig>): void;
    /** Register `spec`, called on its construction. */
    attach?(spec: Spec): void;
    /** Notify that `spec` is unloading, where `task` settles once it has unloaded. */
    detach?(spec: Spec, task: Promise<void>): void;
    /** Wait until every declaration of the host has settled. */
    settle?(): Promise<void>;
}
/**
 * Validate `value` against the `SpecConfig` structure and return any {@link https://standardschema.dev/ | Standard Schema} issues.
 * @experimental
 */
export declare function validateSpecConfig(value: unknown): StandardSchemaV1.Issue[];
/**
 * Realizes the declaration of a component within the lifecycle of its spec fiber,
 * exposing `update()` to reconcile it and `then()` to await its settlement.
 */
export declare class Spec {
    /** Current declaration configuration managed by this spec. */
    config: SpecConfig;
    /**
     * Context property symbol binding a `Spec` instance to its fiber context.
     * @experimental
     */
    static readonly key: unique symbol;
    /**
     * Context property symbol providing a `SpecHost` to descendant specs.
     * @experimental
     */
    static readonly hostKey: unique symbol;
    /** {@link https://standardschema.dev/ | Standard Schema} validator for `SpecConfig`. */
    static Config: StandardSchemaV1<SpecConfig>;
    /** The host of this spec, read from `ctx[Spec.hostKey]` on construction. */
    readonly host: SpecHost;
    /**
     * The context of this declaration, which is the isolation boundary: it owns
     * the isolate map of the declaration, and its `fiber` is the spec fiber.
     * @experimental
     */
    ctx: Context;
    private _baseUrl?;
    /** The local realm: the symbol of each service isolated with `true`. */
    private _realm;
    /** The realm in which this spec provides itself as the `spec` service. */
    private _specRealm;
    /** The resolved `inject`. */
    private _inject?;
    /**
     * The current `SpecRuntime`, which is constructed
     * - by the `apply` of the outer fiber, if there is one, and is absent until then;
     * - otherwise, on `ctx` by `_start()`.
     */
    private _runtime?;
    /** The fiber that declares the services of `inject`, present whenever `_inject` is non-empty. */
    private _outerFiber?;
    /**
     * The inner fiber of this declaration:
     * - while its `uid` is non-null, it is live and belongs to `_runtime`;
     * - otherwise, it is unloading, and is cleared once it settles.
     */
    private _innerFiber?;
    private _failure?;
    private _locate?;
    constructor(ctx: Context, 
    /** Current declaration configuration managed by this spec. */
    config: SpecConfig);
    /** The `id` of the declaration, if any. */
    get id(): string | undefined;
    /**
     * Get the specs from the outermost one to this spec, through the specs that contain their hosts.
     * - The ids of the returned specs locate this spec under the host of the first one.
     * - The walk stops before a spec without an id.
     * - Returns `undefined` if this spec has no id.
     * @experimental
     */
    path(): Spec[] | undefined;
    /**
     * The inner fiber of this spec, which runs the component specified by `name`.
     * @experimental
     */
    get fiber(): Fiber | undefined;
    /**
     * The lifecycle state of this spec, which is `snapshot?.state`.
     * @experimental
     */
    get state(): FiberState | undefined;
    /**
     * Snapshot of the lifecycle state of this spec, which is the first that applies of:
     * - the snapshot of the spec fiber, if it is not `ACTIVE`;
     * - the snapshot of `fiber`, if its `uid` is `null` and it has not settled (e.g. `UNLOADING` after the component is disabled);
     * - `FAILED`, if `inject` fails to evaluate;
     * - the snapshot of the fiber that declares the services of `inject`, if it is not `ACTIVE` (e.g. `PENDING` while waiting for them);
     * - `FAILED`, if any other field of the config fails to evaluate, or the component fails to import;
     * - `LOADING`, while the component specified by `name` is being imported;
     * - the snapshot of `fiber`, if its `uid` is not `null`;
     * - `undefined` otherwise, as no component is running.
     *
     * A settled state implies that no work of this spec is in flight.
     * @experimental
     */
    get snapshot(): Fiber.Snapshot | undefined;
    /**
     * Evaluate a JavaScript expression in the context where this spec evaluates `disabled`, `intercept` and `config`.
     * Errors of the expression are thrown as is.
     * - Throws a `FiberError` with code `DISPOSED` if this spec is disposed.
     * - Throws a `FiberError` with code `NOT_RUNNING` while the services of `inject` are unavailable.
     * @experimental
     */
    evaluate(expr: string): unknown;
    /** Update the declaration through the spec fiber. */
    update(options: SpecConfig): Promise<void>;
    /**
     * The frames of this declaration: the frame located by the host, if any,
     * followed by the frames of the spec fiber.
     */
    private _getStack;
    private _update;
    /** Evaluate `inject` into `_inject`, and return whether the set of names is unchanged. */
    private _resolveInject;
    private _start;
    private _stop;
    /**
     * Apply `isolate` to the isolation boundary: swap its isolate map, transfer
     * the impls that go with the boundary, and notify the affected fibers.
     * The change is completed synchronously, so that a later change of the
     * isolation computes its diff from a consistent registry.
     */
    private _updateIsolate;
    /**
     * The pending work of this declaration, or `undefined` when it is idle.
     * @experimental
     */
    get inertia(): Promise<unknown> | undefined;
    private _settle;
    /**
     * Wait until this spec settles, then call:
     * - `onRejected` with the failure, if `state` is `FAILED`;
     * - `onFulfilled` with the component instance, if `state` is `ACTIVE` and the component is a class;
     * - `onFulfilled` with `undefined` otherwise.
     *
     * Unlike a `Promise`, `onFulfilled` receives a thenable instance as is without unwrapping it;
     * `await spec` and `spec.then()` without `onFulfilled` still unwrap it through `Promise` resolution.
     * @experimental
     */
    then<R1 = unknown, R2 = never>(onFulfilled?: ((value: unknown) => R1) | null, onRejected?: ((reason: unknown) => R2) | null): Promise<Awaited<R1 | R2>>;
}
export default Spec;
