declare module 'cordis' {
    interface Events {
        /**
         * Dispatched before the daemon worker exits in response to a termination signal or parent IPC disconnect.
         * @experimental
         * @dispatch emitAsync
         */
        'exit'(signal: NodeJS.Signals): Promise<void>;
    }
}
export interface DaemonConfig {
    /** Enable daemon supervision and IPC heartbeats. */
    enabled?: boolean;
    /** Automatically restart the worker process on non-zero exit. */
    autoRestart?: boolean;
    /** Interval in milliseconds between heartbeat IPC messages. */
    heartbeatInterval?: number;
    /** Timeout in milliseconds before an unresponsive worker is killed. */
    heartbeatTimeout?: number;
    /** Maximum time in milliseconds to wait for `exit` listeners before forcing exit. */
    exitTimeout?: number;
}
declare const _default: {
    readonly name: "daemon";
    readonly apply: (ctx: import("cordis").Context, config?: DaemonConfig) => Generator<() => void, void, unknown>;
};
export default _default;
