import { InstallState } from '../state.ts';
/**
 * Read the install state of yarn classic. The records of yarn classic do not
 * contain the locations of the packages, so the `node_modules` folders are read.
 */
export declare function readYarnClassicState(root: string): Promise<InstallState>;
