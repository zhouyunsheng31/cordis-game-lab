import { Document, LineCounter, Range, SchemaOptions, YAMLParseError } from 'yaml';
export declare const yamlOptions: SchemaOptions;
export declare function dumpYaml(data: unknown): string;
/** JSON is parsed as YAML too, for node ranges and line positions. */
export interface Syntax {
    document: Document;
    lines: LineCounter;
}
export declare function parseSyntax(content: string): Syntax;
/**
 * The parser accepts an alias without a preceding anchor, which only fails in
 * `toJS()` with an unlocated `ReferenceError`. Nodes are visited in document
 * order, so an anchor is known exactly when it precedes the alias.
 */
export declare function unresolvedAliases(document: Document): YAMLParseError[];
export declare function seek(document: Document, path: PropertyKey[]): Range | null | undefined;
/** The position of the `offset`-th character of the expression `expr` written at `path`. */
export declare function seekExpr(content: string, document: Document, path: PropertyKey[], expr: string, offset: number): number | undefined;
