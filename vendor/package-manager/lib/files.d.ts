/**
 * The real path as Node resolves modules. Node's module resolution uses the
 * implementation of `fs.realpath` that resolves the links along the path one
 * by one and keeps the rest of the path as given. `fs.promises.realpath` uses
 * the libuv implementation, which on Windows also expands 8.3 short names and
 * normalizes the case, so that its result can differ from module URLs.
 */
export declare const realpath: (path: string) => Promise<string>;
/** Whether a path is a directory or below it, without resolving links. */
export declare function isWithin(path: string, dir: string): boolean;
/**
 * Create a function that converts a path below the project root to the
 * spelling of `realRoot`, which `realpath` resolves. On Windows, `realpath`
 * keeps the 8.3 short names and the letter case of the given path, while an
 * agent may record absolute paths in the spelling of the libuv implementation
 * of `realpath`, which expands the short names and normalizes the letter case.
 * A path below neither spelling of the root is kept.
 */
export declare function createRootSpelling(realRoot: string): Promise<(path: string) => string>;
/** Read a text file, or `undefined` if it does not exist. */
export declare function readText(path: string): Promise<string | undefined>;
/** The fields of a `package.json` manifest that the readers use. A field of another type is absent. */
export interface Manifest {
    name?: string;
    version?: string;
}
/**
 * Create a reader of `package.json` manifests, which reads each directory
 * once and reads a missing or invalid manifest as `undefined`. Each reading
 * of an install state creates its own reader, so that the states before and
 * after an installation do not share manifests.
 */
export declare function createManifestReader(): {
    readManifest: (dir: string) => Promise<Manifest | undefined>;
    readName: (dir: string) => Promise<string | undefined>;
};
/**
 * Create a function that computes the real directory of a location in a
 * hoisted layout:
 *
 * - for a local package, including a link at the location itself;
 * - for another package, only from the real directory of the parent, which
 *   is resolved once for all siblings.
 */
export declare function createLocator(root: string): Promise<(location: string, local: boolean) => Promise<string>>;
