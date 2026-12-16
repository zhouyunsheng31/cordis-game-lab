import { Context, Service } from 'cordis';
import z from 'schemastery';
import { AgentInfo } from './agent.ts';
import { DependencyChanges } from './manifest.ts';
import { StateDiff } from './state.ts';
export type { AgentInfo, AgentKind, AgentLayout, AgentName } from './agent.ts';
export type { DependencyChanges } from './manifest.ts';
export type { InstallState, PackageChange, PackageState, StateDiff } from './state.ts';
declare module 'cordis' {
    interface Context {
        /**
         * Package manager service for detecting the workspace package manager and installing dependencies.
         * @rename std.packageManager
         */
        'std:packageManager': PackageManager;
    }
}
/** Service that detects the project package manager and executes transactional dependency installations. */
declare class PackageManager extends Service {
    /**
     * Configuration options for the package manager service.
     * @experimental
     */
    protected config: PackageManager.Config;
    /** Services required by `PackageManager`. */
    static inject: string[];
    /** the real path of the nearest directory with a `package.json` from `ctx.std.fs.baseUrl` */
    protected root: string;
    private _queue;
    constructor(ctx: Context, 
    /**
     * Configuration options for the package manager service.
     * @experimental
     */
    config: PackageManager.Config);
    [Service.init](): AsyncGenerator<never, void, unknown>;
    /** Detect and return metadata for the active package manager at `root`. */
    agent(): Promise<AgentInfo>;
    /**
     * Apply dependency changes to `package.json` and run the package manager install.
     * Concurrent calls are serialized, and failures restore `package.json`, lockfiles and `node_modules`.
     */
    install(changes: DependencyChanges | [string, string | null][], options?: PackageManager.InstallOptions): Promise<PackageManager.InstallResult>;
    private _install;
}
declare namespace PackageManager {
    /**
     * Configuration options for `PackageManager`.
     * @experimental
     */
    interface Config {
        /** Inactivity timeout in milliseconds before terminating the package manager process. */
        timeout: number;
    }
    /**
     * Configuration schema for `PackageManager`.
     * @experimental
     */
    const Config: z<Config>;
    interface InstallOptions {
        /** Abort signal to cancel installation before or during package manager execution. */
        signal?: AbortSignal;
    }
    interface InstallResult extends StateDiff {
        /** Metadata for the package manager that performed the installation. */
        agent: AgentInfo;
    }
}
export default PackageManager;
