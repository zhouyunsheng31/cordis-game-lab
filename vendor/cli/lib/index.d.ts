import { Context, Service } from 'cordis';
import { Dict } from 'cosmokit';
import { Command, CommandConfig, ParseArgument } from './command.ts';
import { Input } from './parser.ts';
export * from './command.ts';
export * from './parser.ts';
declare module 'cordis' {
    interface Context {
        /**
         * Command-line registration and execution service.
         * @rename std.cli
         */
        'std:cli': Cli;
    }
    interface Events {
        /**
         * Dispatched before resolving a command from `input`; returning a non-`undefined` value intercepts execution.
         * @experimental
         * @dispatch bail
         */
        'cli/execute'(input: Input): any;
        /**
         * Dispatched when `executeArgv()` catches a `CliSyntaxError` to format the error output.
         * @experimental
         * @dispatch cascade
         */
        'cli/error'(command: string, next: (output: string) => string): string;
    }
}
export interface Type<T = any> {
    name?: string;
    parse: Type.Parse<T>;
    greedy?: boolean;
    numeric?: boolean;
}
export declare namespace Type {
    type Parse<T = any> = (source: string) => T;
}
export interface Types {
    string: string;
    text: string;
    boolean: boolean;
    number: number;
    integer: number;
    posint: number;
    natural: number;
    date: Date;
    time: Date;
    datetime: Date;
}
export type TypeInit = RegExp | keyof Types | readonly string[] | Type.Parse | Type | undefined;
export type ResolveTypeInit<T extends TypeInit> = T extends RegExp ? string : T extends readonly (infer T)[] ? T : T extends Type.Parse<infer T> ? T : T extends Type<infer T> ? T : T extends undefined ? string : never;
export type ParamKind = 'argument' | 'option';
export interface Param extends Type {
    kind: ParamKind;
    name: string;
    variadic: boolean;
    required: boolean;
}
export declare namespace Cli {
    interface Config {
        name?: string;
    }
}
/** Service for registering, parsing and executing command-line commands. */
export declare class Cli extends Service {
    /** Configuration options for the CLI service. */
    config: Cli.Config;
    private _builtin;
    private _commands;
    private _aliases;
    constructor(ctx: Context, 
    /** Configuration options for the CLI service. */
    config?: Cli.Config);
    /** Register a named parameter type for command arguments and options. */
    define<K extends keyof Types>(name: K, parse: Type.Parse<Types[K]>, options?: Omit<Type<Types[K]>, 'parse'>): import("cordis").Disposable<boolean>;
    private parseType;
    private parseParams;
    /**
     * Register a command (or dot-separated subcommand) with optional positional argument syntax.
     * @param source - command path followed by `<required>` / `[optional]` argument definitions.
     */
    command<S extends string>(source: S, config?: CommandConfig): Command<ParseArgument<S>>;
    command<S extends string>(source: S, desc: string, config?: CommandConfig): Command<ParseArgument<S>>;
    /**
     * Resolve and execute a command from `input`, returning its output string if any.
     * Throws a `CliSyntaxError` if command resolution or parsing fails.
     */
    execute(input: Input, args?: any[], options?: Dict): Promise<string | undefined>;
    /**
     * Execute `process.argv.slice(2)`, writing output to stdout or formatted errors
     * to stderr and exiting with code `1` on failure.
     */
    executeArgv(): Promise<void>;
}
export default Cli;
