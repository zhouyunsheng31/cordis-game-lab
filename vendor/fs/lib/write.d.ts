import type { Stats } from './entry.ts';
import type { FsProvider } from './index.ts';
export declare function isTemporaryFile(name: string): boolean;
interface Attempts {
    retried?: boolean;
}
/**
 * Creates a temporary file beside `dest` by `create`, which creates the file
 * at the given location exclusively, and returns its location. An
 * `AlreadyExists` of that location is retried under another name, once for
 * all `attempts` of an operation; another failure is thrown as it is.
 */
export declare function createTemporary(dest: URL, owns: (url: URL) => boolean, create: (url: URL) => Promise<unknown>, attempts?: Attempts): Promise<URL>;
export declare function reserveFile(dest: URL, provider: FsProvider & Required<Pick<FsProvider, 'write' | 'remove'>>, owns: (url: URL) => boolean, mode?: number): Promise<{
    url: URL;
    mode: number | undefined;
}>;
/**
 * Find the file that a write to `url` gives content to, with its metadata if
 * it exists.
 *
 * - A location whose path ends with `/` names a directory, which is returned
 *   without metadata.
 * - Without `realpath()`, the provider resolves no link, and `url` is the file.
 * - With `realpath()`, the provider resolves the links, also a dangling one in
 *   the last component:
 *   - A location with a parent directory below the root of its mount is
 *     resolved as a whole, since a link in a parent directory may lead out of
 *     the mount. The root is the prefix of a mount at a URL, or the root path
 *     of the location for a mount at a scheme. A mount at the empty prefix is
 *     excluded, since it serves every location.
 *   - Otherwise, the last component is queried through `stat()`, and the
 *     location is resolved only if it is a link. Without `stat()`, the
 *     location is resolved as a whole.
 *   - The resolved file has to be a location of the same mount, or the write
 *     fails with `CrossesDevices`.
 *
 * A file to be `staged`, with a temporary file beside it, has to be at a
 * location with a hierarchical path.
 */
export declare function fileTarget(url: URL, { prefix, provider }: {
    prefix: string;
    provider: FsProvider;
}, owns: (url: URL) => boolean, staged: boolean): Promise<{
    url: URL;
    stats?: Stats;
}>;
export {};
