import { Context, Service } from 'cordis';
import { camelize, Dict } from 'cosmokit';
import { Param, ResolveTypeInit, TypeInit, Types } from './index.ts';
import { Input } from './parser.ts';
export interface CommandConfig {
    unknownNegative?: 'option' | 'string';
    unknownOption?: 'allow' | 'error';
    hidden?: boolean;
}
export interface CommandAlias {
    options?: {};
    args?: any[];
}
export type CommandAction<A extends any[] = any[], O extends {} = {}> = ((argv: Argv<A, O>, ...args: A) => string | void | Promise<string | void>);
export interface OptionConfig<T extends TypeInit = TypeInit> {
    type?: T;
    default?: any;
    descPath?: string;
    hidden?: boolean;
}
export interface TypedOptionConfig<T extends TypeInit> extends OptionConfig<T> {
    type: T;
}
export interface Option extends Omit<OptionConfig, 'type'> {
    source: string;
    description: string;
    names: string[];
    param?: Param;
}
export interface Argv<A extends any[] = any[], O extends {} = {}> {
    args: A;
    options: O;
    command: Command<A, O>;
}
export type TakeUntil<S extends string, D extends string, O extends string = ''> = S extends `${infer C}${infer S}` ? C extends D ? [O, S, C] : TakeUntil<S, D, `${O}${C}`> : [O, S];
export type ParseParamType<S extends string, D extends string, T> = TakeUntil<S, ':' | D> extends [string, infer S extends string, infer C] ? C extends ':' ? TakeUntil<S, D> extends [infer K extends keyof Types, infer S extends string, D] ? [Types[K], S] : [] : C extends D ? [T, S] : [] : [];
export type ParseOptionType<S extends string, D extends string, T> = ParseParamType<S, D, T> extends [infer T, string] ? S extends `..${string}` ? T[] : T : never;
export type ParseOption<S extends string, T, K extends string = never> = S extends `${infer C}${infer S}` ? C extends ' ' | ',' | '-' ? ParseOption<S, T, K> : C extends '<' ? {
    [P in K]: ParseOptionType<S, '>', T>;
} : C extends '[' ? {
    [P in K]?: ParseOptionType<S, ']', T>;
} : TakeUntil<S, ' ' | ',', C> extends [infer P extends string, infer R extends string, any?] ? ParseOption<R, T, K | camelize<P>> : never : {
    [P in K]?: boolean;
};
export type ParseArgument<S extends string, A extends any[] = []> = S extends `${infer C}${infer S}` ? C extends '<' ? ParseParamType<S, '>', string> extends [infer T, infer R extends string] ? S extends `..${string}` ? [...A, ...T[]] : ParseArgument<R, [...A, T]> : never : C extends '[' ? ParseParamType<S, ']', string> extends [infer T, infer R extends string] ? S extends `..${string}` ? [...A, ...T[]] : ParseArgument<R, [...A, T?]> : never : ParseArgument<S, A> : A;
/** Error thrown when command resolution or argument/option parsing fails. */
export declare class CliSyntaxError extends Error {
    /** Name of the command being parsed or resolved when the error occurred. */
    command: string;
}
/** Registered command supporting typed arguments, options, aliases and an action handler. */
export declare class Command<A extends any[] = any[], O extends {} = {}> {
    private ctx;
    /** Configuration options for this command. */
    config: CommandConfig;
    private _arguments;
    private _optionList;
    private _optionDict;
    private _aliases;
    private _action?;
    /** Human-readable summary displayed in help output. */
    description: string;
    /** Remove this command and its aliases from the CLI service. */
    dispose: () => void;
    constructor(ctx: Context, name: string, source: string, desc: string, 
    /** Configuration options for this command. */
    config: CommandConfig);
    [Service.init](): Generator<() => void, void, unknown>;
    /** Register an alias for this command with optional preset arguments and options. */
    alias(name: string, alias: CommandAlias): import("cordis").Disposable<void | Promise<void>>;
    /**
     * Declare an option on this command (e.g. `'-f, --force'` or `'--port <port:posint>'`).
     * Throws a `TypeError` if the option syntax is invalid or duplicates an existing option name.
     */
    option<S extends string, const T extends TypeInit = undefined>(def: S, config?: OptionConfig<T>): Command<A, O & ParseOption<S, ResolveTypeInit<T>>>;
    option<S extends string, const T extends TypeInit = undefined>(def: S, desc: string, config?: OptionConfig<T>): Command<A, O & ParseOption<S, ResolveTypeInit<T>>>;
    /**
     * Parse positional arguments and options from `input` against this command's declarations.
     * Throws a `CliSyntaxError` on unknown options or missing/excess arguments.
     */
    parse(input: Input, args?: any[], options?: Dict): Argv;
    /** Set the handler invoked when this command executes. */
    action(action: CommandAction<A, O>): void;
    /** Invoke this command's action handler with parsed `argv`. */
    execute(argv: Argv<A, O>): Promise<string | void | undefined>;
}
