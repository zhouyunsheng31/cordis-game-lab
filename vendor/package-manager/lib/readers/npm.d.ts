import { InstallState } from '../state.ts';
/** Read the install state of a hoisted layout from the hidden lockfile of npm. */
export declare function readNpmState(root: string): Promise<InstallState>;
