import z from 'schemastery';
declare module 'cordis' {
    interface Context {
        /**
         * Frozen environment variables merged from `.env` files and `process.env`.
         * @rename std.env
         */
        'std:env': Readonly<Record<string, string | undefined>>;
    }
}
declare namespace Env {
    interface Config {
        /** Also assign variables loaded from `.env` files to `process.env` while active. */
        populate?: boolean;
    }
}
/**
 * Component that loads `.env` files, merges them with `process.env`, and provides
 * the frozen map on `ctx.std.env`.
 *
 * - Files are merged from lowest to highest priority: `.env`, `.env.local`, `.env.{mode}`, `.env.{mode}.local` (missing files are skipped).
 * - Variables already present in `process.env` take precedence over file values.
 * - When `config.populate` is enabled, loaded variables are written to `process.env` and restored on unload if unchanged.
 */
declare const Env: {
    readonly name: "env";
    readonly inject: readonly ["std:fs"];
    readonly Config: z<Env.Config>;
    readonly apply: (ctx: import("cordis").Context, config?: Env.Config) => Promise<void>;
};
export default Env;
