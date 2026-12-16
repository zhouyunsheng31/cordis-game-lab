import { Context, Service } from 'cordis';
import { Awaitable, Dict } from 'cosmokit';
import type { Dispatcher, RequestInit, WebSocketInit } from 'undici';
import z from 'schemastery';
import type { ServerSentEvent } from './event-stream.ts';
export * from './event-stream.ts';
declare module 'cordis' {
    interface Context {
        /**
         * HTTP and WebSocket client service.
         * @rename std.http
         */
        'std:http': Http;
    }
    interface Intercept {
        http: Http.Intercept;
    }
    interface Events {
        /**
         * Dispatched around outgoing HTTP requests before calling `undici.fetch()`.
         * @experimental
         * @dispatch cascade
         */
        'http/fetch'(this: Http, url: URL, init: RequestInit, config: Http.Config, next: () => Promise<Response>): Promise<Response>;
        /**
         * Dispatched around outgoing WebSocket connections before creating an `undici.WebSocket`.
         * @experimental
         * @dispatch cascade
         */
        'http/websocket'(this: Http, url: URL, init: WebSocketInit, config: Http.Config, next: () => WebSocket): WebSocket;
    }
}
/**
 * Error thrown by `Http` on request timeouts, transport failures or rejected HTTP status codes.
 * @experimental
 */
export declare class HttpError extends Error {
    /** Error classification code, if applicable. */
    code?: HttpError.Code | undefined;
    /** Fetch response associated with a status error, if any. */
    response?: Response | undefined;
    /** Test whether `error` is an `HttpError`, including across separate copies of `@cordisjs/http`. */
    static is(error: any): error is HttpError;
    constructor(message?: string, 
    /** Error classification code, if applicable. */
    code?: HttpError.Code | undefined, 
    /** Fetch response associated with a status error, if any. */
    response?: Response | undefined);
}
export declare namespace HttpError {
    /** Error classification code for `HttpError`. */
    type Code = 'TIMEOUT' | 'STATUS_ERROR';
}
export declare namespace Http {
    interface ResponseTypes {
        json: any;
        text: string;
        stream: ReadableStream;
        'event-stream': ReadableStream<ServerSentEvent>;
        blob: Blob;
        formdata: FormData;
        arraybuffer: ArrayBuffer;
        headers: Headers;
    }
    interface Request1 {
        <K extends keyof ResponseTypes>(url: string | URL, config: Http.RequestConfig & {
            responseType: K;
        }): Promise<ResponseTypes[K]>;
        <T = any>(url: string | URL, config: Http.RequestConfig & {
            responseType: Decoder<T>;
        }): Promise<T>;
        <T = any>(url: string | URL, config?: Http.RequestConfig): Promise<T>;
    }
    interface Request2 {
        <K extends keyof ResponseTypes>(url: string | URL, data: any, config: Http.RequestConfig & {
            responseType: K;
        }): Promise<ResponseTypes[K]>;
        <T = any>(url: string | URL, data: any, config: Http.RequestConfig & {
            responseType: Decoder<T>;
        }): Promise<T>;
        <T = any>(url: string | URL, data?: any, config?: Http.RequestConfig): Promise<T>;
    }
    interface Intercept {
        /** Base URL against which relative request URLs are resolved. */
        baseUrl?: string;
        /** Default request headers merged into outgoing requests. */
        headers?: Dict;
        /** Request timeout in milliseconds before aborting with `HttpError('TIMEOUT')`. */
        timeout?: number;
        /**
         * Proxy server URL whose scheme must be registered via `Http.proxy()`.
         * @experimental
         */
        proxyAgent?: string;
        /**
         * Host patterns (such as `localhost`, `.example.com`, `127.0.0.1:8080`, or `*`) that bypass `proxyAgent`.
         * @experimental
         */
        noProxy?: string[];
    }
    interface Config extends Intercept {
    }
    /**
     * Per-request options accepted by `Http` calls and shorthand methods.
     * @experimental
     */
    interface RequestConfig extends Config {
        /** HTTP method name; defaults to `'GET'`. */
        method?: string;
        /** Query parameters appended to the resolved request URL. */
        params?: Dict;
        /** Request payload; plain objects are JSON-encoded unless already a Fetch `BodyInit`. */
        data?: any;
        /** Enable Fetch `keepalive` so the request may outlive the calling context. */
        keepAlive?: boolean;
        /** Fetch redirect handling mode. */
        redirect?: RequestRedirect;
        /** Abort signal to cancel the outgoing request. */
        signal?: AbortSignal;
        /** Registered response decoder key or custom decoder function. */
        responseType?: keyof ResponseTypes | Decoder;
        /** Predicate deciding whether an HTTP status code is accepted by shorthand methods (`get`, `post`, etc.). */
        validateStatus?: (status: number) => boolean;
    }
    interface Response<T = any> {
        url: string;
        data: T;
        status: number;
        statusText: string;
        headers: Headers;
    }
    interface AfterFetch {
        url: URL;
        init: RequestInit;
        config: RequestConfig;
        response?: globalThis.Response;
        error?: any;
    }
    type Decoder<T = any> = (raw: globalThis.Response) => Awaitable<T>;
}
export interface FileOptions {
    timeout?: number | string;
}
export interface Http {
    /** Perform an HTTP request and return the raw Fetch `Response`. */
    (url: string | URL, config?: Http.RequestConfig): Promise<Response>;
    /** Send an HTTP GET request and decode the response body. */
    get: Http.Request1;
    /** Send an HTTP DELETE request and decode the response body. */
    delete: Http.Request1;
    /** Send an HTTP PATCH request with `data` and decode the response body. */
    patch: Http.Request2;
    /** Send an HTTP POST request with `data` and decode the response body. */
    post: Http.Request2;
    /** Send an HTTP PUT request with `data` and decode the response body. */
    put: Http.Request2;
}
/** Callable HTTP and WebSocket client service supporting interceptable defaults, response decoders and custom proxy agents. */
export declare class Http extends Service<Http.Intercept> {
    private config;
    private static _undici;
    /** Configuration schema for the `Http` service. */
    static Config: z<Http.Config>;
    /** Schema for `std:http` intercept configuration. */
    Config: z<Http.Config>;
    private _decoders;
    private _proxies;
    constructor(ctx: Context, config?: Http.Config);
    /**
     * Return the loaded `undici` module, throwing if `undici` is unavailable.
     * @experimental
     */
    get undici(): typeof import("undici");
    /**
     * Register a response decoder for `responseType`, returning a disposer.
     * @experimental
     */
    decoder<K extends keyof Http.ResponseTypes>(type: K, decoder: Http.Decoder<Http.ResponseTypes[K]>): import("cordis").Disposable<boolean>;
    /**
     * Register a proxy dispatcher factory for one or more URL schemes (without trailing `:`), returning a disposer.
     * @experimental
     */
    proxy(name: readonly string[], factory: (url: URL) => Dispatcher): import("cordis").Disposable<void>;
    /**
     * Derive a child `Http` client with `config` merged over this instance's defaults.
     * @experimental
     */
    extend(config?: Http.Config): any;
    private resolveConfig;
    private resolveURL;
    private defaultDecoder;
    [Service.invoke](...args: any[]): Promise<Response>;
    private _resolveDispatcher;
    private _decode;
    /** Send an HTTP HEAD request and return the response `Headers`. */
    head(url: string | URL, config?: Http.RequestConfig): Promise<any>;
    /** Open a context-scoped WebSocket connection that closes automatically when the calling fiber is disposed. */
    ws(url: string | URL, _config?: Http.Config): WebSocket;
}
export default Http;
