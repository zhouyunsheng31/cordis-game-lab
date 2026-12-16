import { Context, Fiber, Service } from 'cordis';
import { SourceLocation, Spec, SpecConfig, SpecHost } from '@cordisjs/spec';
import { PatchOptions } from './patch.ts';
export type { PatchOptions } from './patch.ts';
/**
 * Pipeline stage at which loading a configuration file can fail.
 * @experimental
 */
export type ConfigStage = 'read' | 'parse' | 'validate';
/**
 * Structured issue reported by `ConfigFileError`.
 * @experimental
 */
export interface ConfigIssue {
    message: string;
    /** Absent when the issue cannot be located, e.g. in a patch without an outer declaration. */
    location?: SourceLocation;
}
/**
 * Error thrown when reading, parsing or validating an included configuration file fails.
 * @experimental
 */
export declare class ConfigFileError extends Error {
    /** Pipeline stage at which the failure occurred. */
    readonly stage: ConfigStage;
    /** Structured issues with optional source locations associated with the failure. */
    readonly issues: readonly ConfigIssue[];
    constructor(
    /** Pipeline stage at which the failure occurred. */
    stage: ConfigStage, path: string, cause: unknown, 
    /** Structured issues with optional source locations associated with the failure. */
    issues?: readonly ConfigIssue[]);
}
export declare namespace Include {
    interface Config {
        /** Path to the YAML or JSON configuration file, resolved against `ctx.std.fs.baseUrl`. */
        path: string;
        /** Initial declarations written to disk if the configuration file does not yet exist. */
        initial?: SpecConfig[];
        /** Patches applied on top of the file declarations without modifying the underlying file. */
        patches?: PatchOptions[];
        /** Log component lifecycle transitions (`apply`, `reload`, `unload`). */
        logger?: boolean;
        /** Watch the configuration file for external changes and reconcile automatically. */
        watch?: boolean;
    }
}
/**
 * Realizes the declarations of a config file as a root group, and writes the
 * changes made at runtime back to the file. It is the spec host of these
 * declarations.
 */
export declare class Include implements SpecHost {
    /** Configuration options for this include instance. */
    protected config: Include.Config;
    /** Services required by `Include`. */
    static inject: string[];
    /** The host context, whose `std:fs` resolves against the directory of the file. */
    ctx: Context;
    /** Resolved URL of the included configuration file. */
    readonly url: URL;
    private filename;
    private type;
    /** The last file state we read or wrote. */
    private cache?;
    /** Changes that have not reached the file yet. */
    private journal;
    /** Changes that are being written; merged into `cache` on success, and back into `journal` on failure. */
    private _writing?;
    /** The last accepted effective tree, with its owner index and the patches it is built from. */
    private _applied?;
    private dirtyRead;
    private dirtyWrite;
    private _draining?;
    private _seq;
    /** `stop()` has begun, and the root group is not reconciled anymore. */
    private _disposed;
    private _rootFiber?;
    /** Incremented on each update of the root group. */
    private _revision;
    /** The live declarations: id → the current `Spec` of the id. */
    private _specs;
    /** The unloading of the dying declarations, removed once settled. */
    private _dying;
    constructor(ctx: Context, 
    /** Configuration options for this include instance. */
    config: Include.Config);
    private get _logger();
    private warn;
    [Service.init](): AsyncGenerator<() => Promise<void>, void, unknown>;
    private stop;
    /**
     * Wait until the running read and write loop has finished. After a failed
     * read, the loop stops with any pending write retained for the next trigger.
     */
    protected flush(): Promise<void>;
    /**
     * Re-read the file, reconcile the tree with it, and wait for the read and write loop to finish.
     * @experimental
     */
    refresh(): Promise<void>;
    /** @experimental */
    locate(spec: Spec, path: readonly PropertyKey[], offset?: number): SourceLocation | undefined;
    /** @experimental */
    report(type: 'apply' | 'reload' | 'unload', fiber: Fiber, spec: Spec): void;
    /** @experimental */
    commit(spec: Spec, patch: Partial<SpecConfig>): void;
    /** @experimental */
    attach(spec: Spec): void;
    /** @experimental */
    detach(spec: Spec, task: Promise<void>): void;
    /**
     * Wait until the read and write loop has finished, the root group has no
     * pending update, the dying declarations have unloaded, and every current
     * declaration has settled in the last round in which the tree did not
     * change. Rejects with the failures of the current declarations.
     */
    settle(): Promise<void>;
    /** Return the live `Spec` instance with the given declaration `id`, if present. */
    resolve(id: string): Spec | undefined;
    /**
     * Add a new declaration to the configuration, reconcile the runtime tree and
     * schedule a file write, returning its assigned `id`.
     */
    create(config: Omit<SpecConfig, 'id'> & {
        id?: string;
    }, parent?: string | null, position?: number): string;
    /**
     * Patch an existing declaration by `id` (optionally moving it to `parent` at
     * `position`), reconcile the runtime tree and schedule a file write.
     */
    update(id: string, patch: Omit<Partial<SpecConfig>, 'id'>, parent?: string | null, position?: number): void;
    /** Remove the declaration with the given `id`, reconcile the runtime tree and schedule a file write. */
    remove(id: string): void;
    private _commit;
    private _flatten;
    private _generateId;
    private _validate;
    /** Whether the entry `id` is a member of `ancestor`, directly or not. */
    private _isWithin;
    /** Whether `spec` is created by the root group, or by the group of a registered group entry. */
    private _owns;
    /**
     * Reconcile the root group with the accepted input. With `patches`, try
     * them in place of the accepted patches first, which keeps the accepted
     * input if they are rejected. Returns whether the root group is updated.
     */
    private _scheduleApply;
    /** Check the entry lists of `patches` (3.8, step 1). */
    private _checkPatches;
    /** Check an effective tree whose sources are valid on their own (3.8, step 2). */
    private _checkTree;
    /** Log `issues` and return `true`, or return `false` if there is none. */
    private _logIssues;
    /** Where the value at `path` of the entry `id` is written. */
    private _route;
    /** The location of a route; a route into the outer declaration is located by the outer host. */
    private _at;
    private _locate;
    private _readInitial;
    private _drain;
    private _loop;
    private _read;
    private _readText;
    private _write;
    /** Persist the patches through the outer declaration, keeping the `RawValue` wrapper of `patches`. */
    private _persistPatches;
    /**
     * Write through a temp file and a rename, so that no reader ever sees a
     * truncated file. When `expected` is given, the rename (and every retry of
     * it) only goes ahead while the file still holds that content.
     */
    private _writeText;
    private dump;
}
export default Include;
