export interface Token {
    content: string;
    quotes?: [string, string];
}
export interface Input {
    isEmpty(): boolean;
    drain(): string;
    next(): Token;
    unshift(token: Token): void;
}
export declare namespace Input {
    /** Token stream that parses whitespace-delimited and quoted arguments from a string. */
    class String implements Input {
        private buffer;
        private input;
        constructor(input: string);
        isEmpty(): boolean;
        drain(): string;
        next(): Token;
        unshift(token: Token): void;
    }
    /** Token stream backed by a pre-split argument array (defaulting to `process.argv.slice(2)`). */
    class Argv implements Input {
        private input;
        private buffer;
        constructor(input?: string[]);
        isEmpty(): boolean;
        drain(): string;
        next(): Token;
        unshift(token: Token): void;
    }
}
