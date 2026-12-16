import { Dict } from 'cosmokit';
import z from 'schemastery';
declare namespace Static {
    interface Config {
        /** Root directory to serve, resolved against `ctx.std.fs.baseUrl`. */
        root: string;
        /** `Content-Disposition` mode (`'attachment'` or `'inline'`); omitted when unset. */
        disposition?: 'attachment' | 'inline';
        /** Pass requests for missing files to the next route instead of responding with 404. */
        fallthrough?: boolean;
        /** Glob patterns relative to `root` for files to exclude from serving. */
        exclude: string[];
        /** Index filenames tried in order when serving a directory. */
        index: string[];
        /** Redirect directory requests without a trailing slash with HTTP 301. */
        redirect: boolean;
        /** Fallback extensions appended in order when a requested file is missing. */
        extensions: string[];
        /** Custom error pages relative to `root`, keyed by HTTP status code. */
        errorPages: Dict<string>;
    }
}
/** Serve static files from `std:fs` over `std:server`. */
declare const Static: {
    readonly name: "server:static";
    readonly inject: readonly ["std:server", "std:fs"];
    readonly Config: z<Static.Config>;
    readonly apply: (ctx: import("cordis").Context, config: Static.Config) => void;
};
export default Static;
