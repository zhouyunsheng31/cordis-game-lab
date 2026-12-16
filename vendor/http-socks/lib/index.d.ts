/** Register SOCKS4/SOCKS5 proxy protocol handlers on `ctx.std.http`. */
declare const HttpSocks: {
    readonly name: "http-socks";
    readonly inject: readonly ["std:http"];
    readonly apply: (ctx: import("cordis").Context) => void;
};
export default HttpSocks;
