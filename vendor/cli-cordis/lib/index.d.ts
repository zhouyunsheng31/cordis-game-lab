import type { Config } from './worker/index.ts';
/** Component that registers the root `--version` option and `run` command on `ctx.std.cli`. */
declare const CliCordis: {
    readonly name: "cli-cordis";
    readonly inject: readonly ["std:cli", "std:fs"];
    readonly apply: (ctx: import("cordis").Context, config: Config) => void;
};
export default CliCordis;
