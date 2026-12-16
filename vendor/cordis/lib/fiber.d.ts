import { Awaitable, Dict } from 'cosmokit';
import { Context } from './context.ts';
import { EventEmitter } from './events.ts';
import { Component } from './component.ts';
declare module './context.ts' {
    interface Context extends Pick<Fiber, 'effect'> {
        /** The fiber associated with this context. */
        fiber: Fiber;
    }
}
export interface AsyncDisposable<T extends Awaitable<void> = Awaitable<void>> extends PromiseLike<() => T> {
    (): T;
}
export type Disposable<T = any> = () => T;
export type Effect<T = any> = SyncEffect<T> | AsyncEffect<T>;
export type SyncEffect<T = any> = Disposable<T> | Iterable<Disposable<T>, void, void>;
export type AsyncEffect<T = any> = Promise<Disposable<T>> | AsyncIterable<Disposable<T>, void, void>;
/** @experimental */
export interface EffectMetadata {
    /** Human-readable label identifying the effect (such as `ctx.on("event")`). */
    label?: string;
    /** Metadata of nested effects collected while this effect executed. */
    children: EffectMetadata[];
}
/** Lifecycle state of a {@link Fiber}. */
export declare const enum FiberState {
    /** Waiting for required services in `inject` to become ready. */
    PENDING = 0,
    /** Executing the component and its initialization effect. */
    LOADING = 1,
    /** Loaded and providing its services. */
    ACTIVE = 2,
    /** Failed during loading or updating. */
    FAILED = 3,
    /** Permanently disposed. */
    DISPOSED = 4,
    /** Waiting for dependent fibers and active tasks, and then reverting registered effects. */
    UNLOADING = 5,
    /** Applying a configuration update while continuing to provide its services. */
    UPDATING = 6
}
/**
 * Error thrown when an operation is invalid for the fiber's current lifecycle state.
 * @instance error
 * @experimental
 */
export declare class FiberError extends Error {
    /** Machine-readable error code. */
    code: FiberError.Code;
    /** @hidden */
    constructor(
    /** Machine-readable error code. */
    code: FiberError.Code, message?: string);
}
/** @experimental */
export declare namespace FiberError {
    type Code = keyof typeof messages;
    /**
     * Machine-readable error codes and their default messages.
     * @hidden
     */
    const messages: {
        NOT_RUNNING: string;
        DISPOSED: string;
        SUPERSEDED: string;
    };
}
export declare namespace Fiber {
    interface Events {
        /**
         * Apply a resolved configuration update to this active fiber.
         *
         * - Calling `next()` marks the execution for restart; omitting `next()` applies the update in place.
         * - Listeners are removed when the current execution of this fiber unloads.
         * @experimental
         * @dispatch cascade
         */
        update(this: Fiber, resolvedConfig: any, next: () => Awaitable<void>): Awaitable<void>;
    }
    /** @experimental */
    interface Options {
        /** Return outer call-site stack frames spliced into errors from this fiber. */
        getStack?: (this: void) => string[];
        /** Custom configuration resolver wrapping the default resolution step. Must not change the fiber's state. */
        config?: (this: Fiber, config: any, resolve: (config: any) => any) => any;
        /** Callback invoked synchronously when a resolved update is applied. Must not change the fiber's state. */
        commit?: (this: Fiber, config: any) => void;
        /** Callback invoked synchronously during fiber disposal. Must not change the fiber's state. */
        dispose?: (this: Fiber) => void;
    }
    /**
     * Lifecycle state of a fiber together with the data associated with that state.
     * @experimental
     */
    type Snapshot<T = unknown> = {
        state: FiberState.PENDING;
        missing: string[];
    } | {
        state: FiberState.LOADING;
        inertia: Promise<void>;
    } | {
        state: FiberState.ACTIVE;
        value: T | undefined;
    } | {
        state: FiberState.UPDATING;
        value: T | undefined;
        inertia: Promise<void>;
    } | {
        state: FiberState.FAILED;
        error: unknown;
    } | {
        state: FiberState.UNLOADING;
        inertia: Promise<void>;
    } | {
        state: FiberState.DISPOSED;
    };
}
export interface Fiber<T = unknown> extends Pick<EventEmitter<Fiber.Events>, 'on'> {
}
/**
 * Represents an instantiation of a component, managing its lifecycle, effects,
 * configuration updates and active tasks.
 * @see https://cordis.dev/guide/cordis/advanced/fiber
 */
export declare class Fiber<T = unknown> implements PromiseLike<T | undefined> {
    /**
     * Parent context on which the component was instantiated.
     * @experimental
     * @hidden
     */
    parent: Context;
    /**
     * Raw configuration retained for the fiber.
     * @experimental
     * @hidden
     */
    config: any;
    /**
     * Normalized dependency map of required services and interception metadata.
     * @experimental
     * @hidden
     */
    inject: Dict<any>;
    /**
     * Shared component runtime, or `null` for the root fiber.
     * @experimental
     * @hidden
     */
    runtime: Component.Runtime | null;
    /**
     * Lifecycle hooks and stack-capture options for the fiber.
     * @experimental
     * @hidden
     */
    readonly options: Fiber.Options;
    /**
     * Unique identifier within the registry; `0` for the root fiber and `null` once disposed.
     * @experimental
     * @hidden
     */
    uid: number | null;
    /** Context created for this fiber's component. */
    readonly ctx: Context;
    /** Dispose this fiber (or restart the root fiber) and resolve once teardown completes. */
    readonly dispose: () => Promise<void>;
    private _state;
    private _inertia;
    private committed;
    private readonly provisions;
    private readonly _events;
    private readonly _disposables;
    private readonly _effects;
    private _failure;
    private _execution;
    private _instance;
    private _revision;
    private _runner;
    private _store;
    private _release;
    private _remove;
    private _pendingUpdates;
    /**
     * @experimental
     * @hidden
     */
    constructor(
    /**
     * Parent context on which the component was instantiated.
     * @experimental
     * @hidden
     */
    parent: Context, 
    /**
     * Raw configuration retained for the fiber.
     * @experimental
     * @hidden
     */
    config: any, 
    /**
     * Normalized dependency map of required services and interception metadata.
     * @experimental
     * @hidden
     */
    inject: Dict<any>, 
    /**
     * Shared component runtime, or `null` for the root fiber.
     * @experimental
     * @hidden
     */
    runtime: Component.Runtime | null, 
    /**
     * Lifecycle hooks and stack-capture options for the fiber.
     * @experimental
     * @hidden
     */
    options?: Fiber.Options);
    /**
     * Current lifecycle state of this fiber.
     * @see https://cordis.dev/guide/cordis/advanced/fiber#lifecycle
     */
    get state(): FiberState;
    /**
     * Snapshot of the current lifecycle state of this fiber and its associated data:
     * - {@link FiberState.PENDING}: `missing` lists the required services that are currently unavailable;
     * - {@link FiberState.LOADING} and {@link FiberState.UNLOADING}: `inertia` is the promise for the in-flight phase ({@link Fiber.inertia});
     * - {@link FiberState.ACTIVE}: `value` is the instance of the current execution, if the component is a class;
     * - {@link FiberState.UPDATING}: both `value` and `inertia`, as defined above;
     * - {@link FiberState.FAILED}: `error` is the failure;
     * - {@link FiberState.DISPOSED}: no further information.
     * @experimental
     * @expandType Snapshot
     * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
     */
    get snapshot(): Fiber.Snapshot<T>;
    /**
     * Whether this fiber is in a running lifecycle state ({@link FiberState.LOADING},
     * {@link FiberState.ACTIVE} or {@link FiberState.UPDATING}) and has not been disposed.
     * @see https://cordis.dev/guide/cordis/advanced/fiber#running-states
     */
    get isRunning(): boolean;
    /**
     * Abort signal for the current execution of this fiber, aborted as soon as the fiber stops running.
     * @experimental
     * @see https://cordis.dev/guide/cordis/advanced/fiber#abort-signal
     */
    get signal(): AbortSignal;
    /**
     * Run `callback` as an active task on this fiber, delaying effect disposal during unloading until the task settles.
     * Throws a {@link FiberError} if the fiber is not running.
     * @experimental
     * @see https://cordis.dev/guide/cordis/advanced/fiber#tasks
     */
    task<T>(callback: () => Awaitable<T>): Promise<T>;
    /**
     * Whether this fiber is in a lifecycle state that provides services ({@link FiberState.ACTIVE} or
     * {@link FiberState.UPDATING}).
     * @see https://cordis.dev/guide/cordis/advanced/fiber#ready-states
     */
    get isReady(): boolean;
    /**
     * Promise for the in-flight lifecycle phase ({@link FiberState.LOADING},
     * {@link FiberState.UPDATING} or {@link FiberState.UNLOADING}),
     * or `undefined` when settled.
     * @experimental
     * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
     */
    get inertia(): Promise<void> | undefined;
    /**
     * Detach an effect disposer created by {@link Fiber.effect} from this fiber so that
     * the caller becomes responsible for calling it.
     * @experimental
     */
    leak(dispose: Disposable): void;
    /**
     * Display name inherited from the nearest named ancestor fiber, or `'root'`.
     * @experimental
     * @hidden
     */
    get name(): string;
    /**
     * Throw a {@link FiberError} if this fiber is not running.
     * @experimental
     */
    assertRunning(): void;
    private _resolve;
    /**
     * Resolve the pending updates from the latest one. The first update that
     * resolves is applied and supersedes the earlier ones; an update that fails
     * to resolve is rejected. The result is that of applying the pending updates
     * one by one in the order they were submitted.
     * @returns the resolved config of the applied update, if any
     */
    private _resolveUpdate;
    /**
     * Apply a resolved update: store its config, commit it and fulfill it. A
     * failed commit is only logged, since this runs inside a state transition.
     */
    private _applyUpdate;
    private _reportError;
    /** Call a callback whose failure is only reported. */
    private _callback;
    private _execute;
    private _registerEffect;
    private _collect;
    /**
     * Register a revertible effect on this fiber. Throws a {@link FiberError} if the fiber is not running.
     *
     * @param label - diagnostic label identifying the effect.
     * @returns a function that reverts the effect; for an asynchronous setup, it can also be awaited until setup settles.
     * @expandType Effect
     * @expandType SyncEffect
     * @expandType AsyncEffect
     * @expandType Disposable
     * @expandType AsyncDisposable
     * @see https://cordis.dev/guide/cordis/essentials/effects
     * @hidden
     */
    effect<T>(setup: () => Disposable<T>, label?: string): Disposable<T>;
    /** @hidden */
    effect(setup: () => SyncEffect, label?: string): Disposable<Awaitable<void>>;
    /** @hidden */
    effect(setup: () => AsyncEffect, label?: string): AsyncDisposable<Promise<void>>;
    effect(setup: () => Effect, label?: string): AsyncDisposable<Awaitable<void>>;
    /**
     * Return the diagnostic {@link EffectMetadata} trees of all effects currently registered on this fiber.
     * @experimental
     * @hidden
     */
    getEffects(): EffectMetadata[];
    private _getState;
    private _updateState;
    private _checkImpl;
    private _replace;
    private _refresh;
    private _setEpoch;
    private _reload;
    /**
     * Called when a load or an update of the execution of `epoch` ends. The
     * execution is unloaded if it is no longer the target, and otherwise takes
     * the pending updates, if any.
     */
    private _continue;
    /**
     * Update the loaded execution with the pending updates. An update is
     * resolved before the fiber enters UPDATING; if none resolves, the state is
     * left as is.
     */
    private _updateActive;
    private _unload;
    private _settle;
    /**
     * @deprecated Use `await fiber` or {@link Fiber.then} instead.
     * @hidden
     */
    await(): Promise<T | undefined>;
    /**
     * Wait until the fiber reaches a settled state ({@link FiberState.ACTIVE}, {@link FiberState.PENDING},
     * {@link FiberState.FAILED} or {@link FiberState.DISPOSED}), then call:
     * - `onRejected` with the failure, if {@link FiberState.FAILED};
     * - `onFulfilled` with the instance of the current execution, if {@link FiberState.ACTIVE} and its component is a class;
     * - `onFulfilled` with `undefined` otherwise.
     *
     * Unlike a `Promise`, `onFulfilled` receives a thenable instance as is without unwrapping it;
     * `await fiber` and {@link Fiber.then} without `onFulfilled` still unwrap it through `Promise` resolution.
     * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
     */
    then<R1 = T | undefined, R2 = never>(onFulfilled?: ((value: T | undefined) => R1) | null, onRejected?: ((reason: unknown) => R2) | null): Promise<Awaited<R1 | R2>>;
    private _bump;
    /**
     * Schedule a reload of this fiber with its current configuration.
     * Throws a {@link FiberError} if disposed.
     * @experimental
     */
    restart(): void;
    /**
     * Update an execution that is not loaded and has no work in flight with the
     * pending updates. A fiber that failed is loaded again once an update is
     * applied.
     */
    private _updateInactive;
    /**
     * Queue a configuration update for this fiber and return a promise that
     * settles when the update is applied or rejected.
     *
     * - Updates queued during an in-flight phase are resolved from latest to earliest when the phase ends; superseded updates reject with a {@link FiberError}.
     * - Rejects with a {@link FiberError} if the fiber is disposed, or with any configuration resolution error.
     * - Applying an update dispatches the `update` event on an active fiber or reloads a failed fiber.
     * @experimental
     * @see https://cordis.dev/guide/cordis/advanced/fiber#triggering-an-update
     */
    update(config: any): Promise<void>;
}
