import z from 'schemastery';
declare namespace Proxy {
    interface Config {
        /** Upstream URL prefix (ending with `/`), scheme (such as `https:`), or empty string for any HTTP(S) URL. */
        target: string;
        /** Filter incoming `Cookie`, strip `Set-Cookie`/`Clear-Site-Data`, and sandbox upstream responses. */
        isolateOrigin?: boolean;
        /** Map each upstream request header name to the incoming header name to forward from. */
        requestHeaders?: Record<string, string>;
    }
}
/** Reverse-proxy HTTP and WebSocket requests from `std:server` to an upstream target. */
declare const Proxy: {
    readonly name: "server:proxy";
    readonly inject: readonly ["std:http", "std:server"];
    readonly Config: z<Proxy.Config>;
    readonly apply: (ctx: import("cordis").Context, config: Proxy.Config) => void;
};
export default Proxy;
