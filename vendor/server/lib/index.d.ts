import { Context, DisposableList, Fiber, Service } from 'cordis';
import { Awaitable, Dict } from 'cosmokit';
import { ExtractParams } from 'path-to-regexp-typed';
import { WebSocket } from 'ws';
import { Request, Response } from './body.ts';
import z from 'schemastery';
export * from './body.ts';
declare module 'cordis' {
    interface Context {
        /**
         * HTTP and WebSocket server service.
         * @rename std.server
         */
        'std:server': Server;
    }
    interface Events {
        /**
         * Dispatched for each incoming HTTP request with a well-formed path; default route matching runs at the end of the chain.
         * @experimental
         * @dispatch cascade
         */
        'server/request'(this: Server, req: Request, res: Response, next: () => Promise<void>): Promise<void>;
        /**
         * Dispatched after a route's path matches a request; returning a truthy value rejects the match.
         * @experimental
         * @dispatch bail
         */
        'server/route-check'(this: Server, req: Request, route: Route): boolean | void;
        /**
         * Dispatched around invoking a matched HTTP route handler.
         * @experimental
         * @dispatch cascade
         */
        'server/route-request'(this: Server, req: Request, res: Response, route: HttpRoute, next: () => Promise<globalThis.Response | void>): Promise<globalThis.Response | void>;
        /**
         * Dispatched for each incoming HTTP upgrade request with a well-formed path before WebSocket route matching.
         * @experimental
         * @dispatch cascade
         */
        'server/upgrade'(this: Server, req: Request, next: () => Promise<void>): Promise<void>;
    }
}
export declare namespace Route {
    /**
     * Extensible per-route options merged with matching `std:server` intercept overrides.
     * @experimental
     */
    interface Options {
    }
}
/** Base class for registered HTTP and WebSocket routes. */
export declare abstract class Route {
    /** Owning server service. */
    protected readonly server: Server;
    /** Path pattern or regular expression matched by this route. */
    readonly path: string | RegExp;
    /**
     * Route-level options merged with matching intercept overrides.
     * @experimental
     */
    readonly options: Route.Options;
    private regexp;
    private keys?;
    /** Resolved `std:server` intercept options active when the route was registered. */
    readonly config: Server.Intercept;
    /** Fiber that registered this route, if any. */
    readonly fiber?: Fiber;
    /** Unregister this route from the server. */
    abstract dispose: () => void;
    constructor(
    /** Owning server service. */
    server: Server, label: string, 
    /** Path pattern or regular expression matched by this route. */
    path: string | RegExp, 
    /**
     * Route-level options merged with matching intercept overrides.
     * @experimental
     */
    options: Route.Options);
    /**
     * Match `req` against this route's prefix, pattern and `server/route-check` hooks, returning extracted parameters or `undefined`.
     * @experimental
     */
    check(req: Request): any;
}
export type WsHandler<P = any> = (req: Request & {
    params: P;
}, accept: () => Promise<WebSocket>) => Awaitable<void>;
/** Registered WebSocket route tracking its active client connections. */
export declare class WsRoute extends Route {
    private readonly handle?;
    /** Currently connected WebSocket clients accepted by this route. */
    readonly clients: Set<WebSocket>;
    dispose: () => void;
    constructor(server: Server, path: string | RegExp, handle?: WsHandler | undefined, options?: Route.Options);
}
export type Middleware<P = any> = (req: Request & {
    params: P;
}, res: Response, next: () => Promise<globalThis.Response | void>) => Promise<globalThis.Response | void>;
/** Registered HTTP route bound to an HTTP method (or `'all'`) and middleware callback. */
export declare class HttpRoute extends Route {
    /** Lowercase HTTP method matched by this route, or `'all'` for any method. */
    readonly method: string;
    private readonly callback;
    dispose: () => void;
    constructor(server: Server, 
    /** Lowercase HTTP method matched by this route, or `'all'` for any method. */
    method: string, path: string | RegExp, callback: Middleware, options?: Route.Options);
}
export interface RouteImpl {
    <P extends string>(path: P, middleware: Middleware<ExtractParams<P>>, options?: Route.Options): HttpRoute;
    (path: RegExp, middleware: Middleware<RegExpExecArray>, options?: Route.Options): HttpRoute;
    (path: string | RegExp, middleware: Middleware, options?: Route.Options): HttpRoute;
}
interface Server extends Record<typeof Server.methods[number], RouteImpl> {
}
/** HTTP and WebSocket server service supporting route registration, middleware and path-prefix intercepts. */
declare class Server extends Service<Server.Intercept> {
    private config;
    /** HTTP route registration method names defined on `Server` instances. */
    static readonly methods: readonly ["all", "get", "delete", "head", "post", "put", "patch"];
    /** Schema for `std:server` intercept configuration. */
    Config: z<Server.Intercept>;
    private _http;
    private _ws;
    /**
     * Registered HTTP routes evaluated in registration order.
     * @experimental
     */
    readonly httpRoutes: DisposableList<HttpRoute>;
    /**
     * Registered WebSocket routes evaluated in registration order during upgrade.
     * @experimental
     */
    readonly wsRoutes: DisposableList<WsRoute>;
    /** Bind host address once the server has started listening. */
    host: string;
    /** Bound TCP port once the server has started listening. */
    port: number;
    constructor(ctx: Context, config: Server.Config);
    [Service.init](): AsyncGenerator<(() => Promise<void>) | (() => void | undefined), void, unknown>;
    /** The public URL of the routes in this context, with the path prefix of its intercepts. */
    get publicUrl(): string;
    /**
     * Prepend a top-level HTTP middleware listener on `server/request`, returning a disposer.
     * @experimental
     */
    use(middleware: (req: Request, res: Response, next: () => Promise<void>) => Promise<void>): import("cordis").Disposable<void>;
    /** Register a WebSocket route for `path`, closing connected clients when disposed. */
    ws<P extends string>(path: P, callback?: WsHandler<ExtractParams<P>>, options?: Route.Options): WsRoute;
    ws(path: RegExp, callback?: WsHandler<RegExpExecArray>, options?: Route.Options): WsRoute;
}
declare namespace Server {
    interface Intercept {
        /** Path prefix prepended to routes registered in the intercepted context and appended to `publicUrl`. */
        path?: string;
        /**
         * Per-route option overrides keyed by `"<METHOD> <path>"`.
         * @experimental
         */
        routes?: Dict<Route.Options>;
    }
    interface Config {
        /** IP address or hostname to bind to. */
        host: string;
        /** Initial TCP port to attempt listening on. */
        port: number;
        /** Maximum TCP port to try when `port` is in use or denied. Defaults to `port`. */
        maxPort?: number;
        /** External base URL exposed by `publicUrl`. Defaults to the bound listen address. */
        publicUrl?: string;
    }
    /** Configuration schema for the `Server` service. */
    const Config: z<Config>;
}
export { Server };
export default Server;
