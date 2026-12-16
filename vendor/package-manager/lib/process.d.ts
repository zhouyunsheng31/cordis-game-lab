export type Env = Record<string, string | undefined>;
export declare function createEnv(base?: Env): Env;
export declare function which(command: string, env: Env): string | undefined;
export interface RunOptions {
    cwd: string;
    env: Env;
    signal?: AbortSignal;
    timeout?: number;
    /** The maximum number of characters retained of the combined output. */
    limit?: number;
    onOutput?: (chunk: string) => void;
}
export interface RunResult {
    stdout: string;
    /** the tail of stdout and stderr in the order of arrival */
    output: string;
}
export declare class RunError extends Error {
    output: string;
    code?: number | null | undefined;
    constructor(message: string, output: string, code?: number | null | undefined);
}
export declare function run(file: string, args: string[], options: RunOptions): Promise<RunResult>;
