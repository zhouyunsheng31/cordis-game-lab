import { SpecConfig } from '@cordisjs/spec';
import { DaemonConfig } from './daemon.ts';
export type { DaemonConfig };
export interface Config {
    /** Base URL used to initialize the filesystem service. */
    baseUrl?: string;
    /** Extra Node.js arguments passed when spawning a daemon worker. */
    execArgv?: string[];
    /** Entry configuration path passed to `@cordisjs/include`. */
    path: string;
    /** Daemon supervision options. */
    daemon: DaemonConfig;
    /** Spec components loaded before the entry configuration. */
    prelude?: SpecConfig[];
}
/**
 * Boot a Cordis application context inside the worker process, installing the
 * logger service, stdio error guards, filesystem services, prelude specs, the
 * entry configuration and, once these have loaded, optional daemon supervision.
 * @experimental
 */
export declare function start(config: Config): Promise<void>;
