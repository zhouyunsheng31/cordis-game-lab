import { InstallState } from '../state.ts';
/**
 * The versions of yarn whose pnpm linker is supported, `[min, max)`. Yarn
 * records the locations of the packages in the install state since 3.2.0.
 */
export declare const YARN_PNPM_LINKER_VERSIONS: readonly ["3.2.0", "5.0.0"];
/** Read the install state of the node-modules linker from `node_modules/.yarn-state.yml`. */
export declare function readYarnBerryHoistedState(root: string): Promise<InstallState>;
/**
 * Read the install state of the pnpm linker from the install state file,
 * which records the location of every package. Yarn serializes the file with
 * `v8.serialize()` of the Node.js that runs it. The real directory is read
 * only for `SOFT` packages, and the manifest is read for every package whose
 * reference is not `npm:`.
 */
export declare function readYarnBerryIsolatedState(root: string, installStatePath: string): Promise<InstallState>;
