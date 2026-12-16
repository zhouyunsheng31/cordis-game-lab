import { Dict } from 'cosmokit';
/**
 * name → spec. A spec is written to the manifest as it is; `null` removes
 * the dependency.
 */
export type DependencyChanges = Dict<string | null>;
export declare function normalizeChanges(changes: DependencyChanges | [string, string | null][]): [string, string | null][];
/**
 * Apply the changes to a manifest object. A dependency is updated in every
 * field of `FIELDS` that declares it (`peerDependencies` is omitted), and is
 * added to `dependencies` otherwise. A removed dependency is removed from
 * every field of `FIELDS`. A field whose keys were sorted stays sorted.
 */
export declare function applyChanges(manifest: any, changes: [string, string | null][]): any;
/** Serialize a manifest with the indentation and line endings of its original text. */
export declare function stringifyManifest(manifest: any, original: string): string;
