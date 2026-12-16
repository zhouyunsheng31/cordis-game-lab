/** The dependency path of a reference in a lockfile, as `refToRelative()` of `@pnpm/deps.path`. */
export declare function refToRelative(reference: string, alias: string): string;
export interface ParsedDepPath {
    name: string;
    /** the version of a registry package, or `undefined` for another source */
    version?: string;
    /** whether the dependency is a `file:` directory, whose store entry pnpm updates in place */
    local: boolean;
}
export declare function parseDepPath(depPath: string): ParsedDepPath | undefined;
/**
 * Create `depPathToFilename()` of `@pnpm/deps.path` for a version of pnpm,
 * which names the store entry of a dependency path. The versions differ:
 *
 * - since pnpm 11.28.0, trailing dots and spaces are escaped;
 * - since pnpm 11.28.5, a name whose escaped location is ambiguous is hashed.
 *
 * A later version of pnpm 11 is treated as pnpm 11.28.5.
 */
export declare function createDepPathToFilename(version: string): (depPath: string, maxLength: number) => string;
/**
 * Whether a store entry name may belong to a `file:` dependency, judged from
 * the name alone. This holds for:
 *
 * - a name that contains the escaped protocol, i.e. starts with `file+` or contains `@file+`;
 * - a hashed name that pnpm truncated to `maxLength - 33` characters, which may have removed the protocol.
 */
export declare function mayBeFileDirectory(directory: string, maxLength: number): boolean;
