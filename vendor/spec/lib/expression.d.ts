/** JavaScript expression wrapper evaluated against the declaration context. */
export interface JsExpr {
    /**
     * Source text of the JavaScript expression.
     * @experimental
     */
    __jsExpr: string;
}
/** Wrapper preserving a literal value without expression interpolation. */
export interface RawValue<T = any> {
    /**
     * Uninterpolated literal value.
     * @experimental
     */
    __rawValue: T;
}
/** Test whether `value` is a `JsExpr` wrapper. */
export declare function isJsExpr(value: any): value is JsExpr;
/** Test whether `value` is a `RawValue` wrapper. */
export declare function isRawValue(value: any): value is RawValue;
/** 1-based, with columns in UTF-16 code units. */
export interface SourceLocation {
    filename: string;
    line: number;
    column: number;
}
/** Where an expression is written, and the frames of the declaration that contains it. */
export interface ExprTrace {
    label: string;
    locate: (offset: number) => SourceLocation | undefined;
    getStack: () => string[];
}
/** Evaluate an expression. With `trace`, frames of a thrown error are relocated to the expression source. */
export declare function evaluate(ctx: object, expr: string, trace?: ExprTrace): any;
/** Evaluate the expressions in a value, skipping `RawValue` nodes. With `getLocation`, see `evaluate()`. */
export declare function interpolate(ctx: object, value: any, path: PropertyKey[], getLocation?: (path: PropertyKey[], offset?: number) => SourceLocation | undefined, getStack?: () => string[]): any;
export declare function swap<T extends {}>(target: T, source?: T | null): void;
export declare function formatLocation(location: SourceLocation): string;
export declare function formatIssue(message: string, location?: SourceLocation, path?: string): string;
export interface Issue {
    message: string;
    path: PropertyKey[];
}
export type Locate = (path: PropertyKey[]) => SourceLocation | undefined;
export declare function formatIssues(title: string, issues: readonly Issue[], locate?: Locate): string;
export declare function relocate(error: Error, message: string, frames: string[]): void;
