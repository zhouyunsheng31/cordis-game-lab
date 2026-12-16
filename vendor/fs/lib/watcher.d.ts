import { Context } from 'cordis';
import { Awaitable } from 'cosmokit';
export type WatchFilter = string[] | ((path: string, isDirectory: boolean) => boolean);
export interface WatchOptions {
    /**
     * Decides which entries below a watched directory are kept. A `string[]` is a
     * list of glob patterns matched against paths relative to the watched
     * directory (separated by `/`): the last pattern matching an entry or one of
     * its ancestors decides, and a leading `!` excludes matching entries.
     */
    filter?: WatchFilter;
}
export interface WatchEvents {
    /**
     * A file at or below the watched location is modified. A temporary file of
     * an atomic write below it, `.cordis-<12 hexadecimal digits>.tmp`, is not reported.
     */
    change(url: URL): Awaitable<void>;
    /**
     * The initial scan is done. A listener added afterwards is invoked
     * asynchronously on a microtask unless the watch has ended.
     *
     * `ready` does not guarantee that subsequent changes are reported:
     *
     * - On macOS, native directory watches start asynchronously, so changes made
     *   before they start are lost.
     * - On every platform, a directory created afterwards is watched
     *   asynchronously, so changes made before its watch starts are lost.
     *
     * @see https://github.com/libuv/libuv/issues/3866
     * @see https://github.com/nodejs/node/issues/52601
     * @see https://github.com/paulmillr/chokidar/issues/1443
     */
    ready(): Awaitable<void>;
    /** An error is logged as a warning without a listener. */
    error(error: unknown): Awaitable<void>;
}
/**
 * A watch on a location, which ends with the calling fiber. The provider that
 * the location is routed to reports its events, and another provider takes
 * over when the routing changes.
 */
export declare class Watcher {
    private ctx;
    /** Resolved URL of the watched location. */
    url: URL;
    /** Options controlling this watch. */
    options: WatchOptions;
    private _hooks;
    private _ready;
    private _closed;
    /** Ends the watch. */
    dispose: () => Promise<void>;
    /** `connect` starts serving the watch, and returns a function that disposes it. */
    constructor(ctx: Context, 
    /** Resolved URL of the watched location. */
    url: URL, 
    /** Options controlling this watch. */
    options: WatchOptions, connect: (watcher: Watcher) => () => Promise<void>);
    /** Adds a listener, and returns a function that removes it. */
    on<K extends keyof WatchEvents>(name: K, listener: WatchEvents[K]): () => void;
    /**
     * Reports an event, as the provider that serves the watch does. Only the
     * first `ready` is dispatched, so a provider that takes over the watch does
     * not report it again.
     */
    emit<K extends keyof WatchEvents>(name: K, ...args: Parameters<WatchEvents[K]>): void;
    private _isTemporary;
    private _dispatch;
    private _call;
    private _error;
}
