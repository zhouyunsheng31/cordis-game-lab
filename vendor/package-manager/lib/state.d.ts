/** A package installed at a location. */
export interface PackageState {
    /** the name in the installed manifest, which differs from the directory name for an alias */
    name: string;
    version?: string;
    /**
     * An identifier of the content of a package that is not local: two such
     * states with equal resolutions have equal contents. In an isolated layout,
     * it is the real directory of a store entry, whose name identifies the
     * content. The resolution of a local package does not identify its content.
     */
    resolution: string;
    /**
     * Whether the install state does not identify the content, so that every
     * installation reports the package as updated. This holds for:
     *
     * - a `file:`, `link:`, `portal:` or workspace dependency, and a package bundled in one;
     * - a yarn classic package whose version has several sources;
     * - in an isolated layout, a package outside the store, a store entry that
     *   the agent updates in place, and a store entry of unknown source.
     */
    local: boolean;
    /**
     * The real directory of the location when the state was read, as Node
     * resolves modules. It differs from the location for a link at the location
     * or at an ancestor, and a removed link keeps its last target.
     */
    realpath: string;
}
/** The packages of a project by location, i.e. the path relative to the project root with `/` as the separator. */
export type InstallState = Map<string, PackageState>;
/** Split a specifier `<name>@<rest>`, whose name may be scoped. */
export declare function splitName(spec: string): [string, string];
/** the dependency name of a location, i.e. the path below its last `node_modules` folder */
export declare function nameOf(location: string): string;
/** The package that a location resolves to in an isolated layout. */
export interface Target {
    name: string;
    version?: string;
    realpath: string;
    local: boolean;
}
/**
 * Create an install state of an isolated layout, to which a package is added
 * by its absolute location. The resolution of a package is its real
 * directory, prefixed with `link:` if the package is local.
 */
export declare function createIsolatedState(realRoot: string): {
    state: InstallState;
    add: (path: string, { name, version, realpath, local }: Target) => void;
};
/** A package added, removed or updated at a location. */
export interface PackageChange {
    /** the dependency name, i.e. the directory name under `node_modules` */
    name: string;
    /**
     * The location below the real project root. Node resolves dependencies
     * from the real paths of modules, so a dependency name is resolved through
     * this path. A link at the location itself is not resolved.
     */
    path: string;
    before?: PackageState;
    after?: PackageState;
}
export interface StateDiff {
    added: PackageChange[];
    removed: PackageChange[];
    updated: PackageChange[];
}
export declare function diffState(root: string, before: InstallState, after: InstallState): StateDiff;
