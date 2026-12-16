import { ModuleLoader } from './internal.ts';
/**
 * The modules that Node has loaded, in its ESM load cache and its CJS module
 * cache. A module is identified by its URL. A CJS module imported through
 * `import()` is in both caches under the URL of its file.
 *
 * The load cache, Node's `LoadCache`, is accessed through `Map.prototype`:
 * - an entry is `{ [type]: ModuleJob }`, one job per value of the `type`
 *   import attribute;
 * - its own `delete(url)` only clears the `javascript` slot and keeps the entry;
 * - it extends Node's internal `SafeMap`, which has the internal slots of
 *   `Map`, although `loadCache instanceof Map` is false.
 */
export declare class ModuleCaches {
    private _loader;
    private _cjs;
    constructor(_loader: ModuleLoader);
    /** Whether a module is loaded under `url` in either cache. */
    has(url: string): boolean;
    /** The URLs of the loaded modules, in either cache. */
    urls(): Set<string>;
    /**
     * The namespace of the module job of `url` imported without the `type`
     * attribute, if its module is evaluating or evaluated. A module that is
     * instantiated has a namespace but may never be evaluated, e.g. when the
     * evaluation of a module before it in the same graph fails.
     */
    namespace(url: string): unknown;
    /**
     * The exports of the CJS module of `url`, or `undefined` if there is no
     * such module or it has not finished loading.
     */
    exports(url: string): unknown;
    /**
     * The direct dependencies of a module: the modules linked by its module
     * jobs in every type slot, and the children of its CJS module. A job that
     * is not linked or failed to link contributes no dependencies.
     */
    edges(url: string): Promise<Set<string>>;
    /** The URLs of the children of the CJS module of `url`. */
    children(url: string): string[];
    /**
     * Remove the module jobs that failed to load, link or evaluate, each from
     * its own type slot, so that the next import of their modules tries again.
     * Node keeps such a job in the load cache, and every later import of the
     * module throws its error again. A job in progress has not failed and is
     * kept. The CJS module cache is left alone: Node removes a CJS module whose
     * evaluation failed.
     *
     * A job has failed if
     * - its module is errored,
     * - its `modulePromise`, `linked` or `instantiated` promise has been
     *   rejected, which runs the handlers before the next macrotask, or
     * - its `linked` is an array and its module fails to instantiate, which is
     *   checked only if no job in the load cache is linked asynchronously.
     *
     * The last condition detects a failed instantiation of a `ModuleJobSync`,
     * which sets no `instantiated` promise. V8 returns a module whose
     * instantiation failed to the uninstantiated status, which is also the
     * status of a module whose instantiation has not been attempted.
     *
     * A job whose `linked` is an array has linked its own module, but the jobs
     * that it links may be linked asynchronously, with a promise as `linked`:
     * - if no job in the load cache has such a promise, every module in the
     *   graph of the job is linked, and its instantiation has a determined
     *   outcome;
     * - otherwise, a module in the graph may still be linking, and its
     *   instantiation may fail only for that reason. This is the case for
     *   `require(esm)` in a process that has imported a module on Node 22 and 23.
     *
     * In the first case, the sweep instantiates every such module that is
     * uninstantiated:
     * - if this throws, the job has failed;
     * - otherwise, the module stays instantiated, which its next import
     *   accepts. Instantiation runs no user code.
     */
    sweep(): Promise<void>;
    /**
     * Remove modules from both caches, so that their next import evaluates
     * their files again. Existing references keep the old instances.
     * @returns a backup of the removed entries
     */
    evict(urls: Iterable<string>): ModuleBackup;
    private _delete;
}
/** The entries removed by {@link ModuleCaches.evict}. */
export interface ModuleBackup {
    /**
     * Put the removed entries of `urls` back in place of the current ones. A
     * module that was not loaded when it was evicted is removed again.
     */
    restore(urls: Iterable<string>): void;
}
