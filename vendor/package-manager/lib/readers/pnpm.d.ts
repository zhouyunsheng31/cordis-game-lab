import { InstallState } from '../state.ts';
/** the versions of pnpm whose isolated layout is supported, `[min, max)` */
export declare const PNPM_ISOLATED_VERSIONS: readonly ["10.0.0", "12.0.0"];
/** Read the install state of a hoisted layout from `.modules.yaml`, which records the locations of the packages. */
export declare function readPnpmHoistedState(root: string): Promise<InstallState>;
/**
 * Read the install state of an isolated layout from the records of pnpm in
 * `node_modules`:
 *
 * - the current lockfile `.pnpm/lock.yaml`, which records the dependencies
 *   of every importer and every store entry;
 * - `.modules.yaml`, which records the hoisted links and the version of pnpm
 *   that installed the packages, whose rules name the store entries;
 * - `.pnpm-workspace-state-v1.json`, when present, which records whether the
 *   installation was filtered and whether workspace packages were hoisted.
 *
 * The installed packages are read only for the real directory and the
 * manifest of a local target, and for the links of the importers after a
 * filtered installation.
 */
export declare function readPnpmIsolatedState(root: string): Promise<InstallState>;
