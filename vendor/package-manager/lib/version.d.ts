/** Compare two versions of the form `major.minor.patch`, ignoring a prerelease or build suffix. */
export declare function compareVersions(a: string, b: string): number;
/** Whether a version is in the range `[min, max)`. */
export declare function isInRange(version: string, [min, max]: readonly [string, string]): boolean;
