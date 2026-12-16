import { IncomingMessage, ServerResponse } from 'node:http';
import type { StandardSchemaV1 } from '@standard-schema/spec';
export interface Request {
    /** Read the request body as an `ArrayBuffer`. */
    arrayBuffer(): Promise<ArrayBuffer>;
    /** Read the request body as a `Blob`. */
    blob(): Promise<Blob>;
    /** Read the request body as a `Uint8Array`. */
    bytes(): Promise<Uint8Array>;
    /** Parse the request body as `FormData`. */
    formData(): Promise<FormData>;
    /** Parse the request body as JSON. */
    json(): Promise<any>;
    /** Parse the request body as JSON and validate it with a {@link https://standardschema.dev/ | Standard Schema} validator, throwing `ValidationError` on failure. */
    json<S extends StandardSchemaV1>(schema: S): Promise<StandardSchemaV1.InferOutput<S>>;
    /** Read the request body as UTF-8 text. */
    text(): Promise<string>;
}
/** Incoming HTTP request wrapper exposing URL metadata, headers, content negotiation and body readers. */
export declare class Request {
    /**
     * Underlying Node.js HTTP incoming message.
     * @experimental
     */
    _req: IncomingMessage;
    /** Raw request target URL as received from the HTTP server (path and query string). */
    readonly url: string;
    /** Uppercase HTTP request method (for example, `GET` or `POST`). */
    readonly method: string;
    /** Request pathname without the query string. */
    readonly path: string;
    /** Parsed query parameters from the request URL. */
    readonly query: URLSearchParams;
    /** Request headers normalized into a Fetch `Headers` instance. */
    readonly headers: Headers;
    private _accepts?;
    private _bodyImpl;
    constructor(
    /**
     * Underlying Node.js HTTP incoming message.
     * @experimental
     */
    _req: IncomingMessage);
    /** Return the media types accepted by the request `Accept` header, ordered by preference. */
    accepts(): string[];
    /** Return the best matching media type from `types` against the request `Accept` header, or `false` if none match. */
    accepts(types: readonly string[]): string | false;
    /** Return the best matching media type from `types` against the request `Accept` header, or `false` if none match. */
    accepts(...types: string[]): string | false;
    /** Readable byte stream of the request body. */
    get body(): ReadableStream<Uint8Array<ArrayBuffer>> | null;
    /** Whether the request body stream has already been consumed. */
    get bodyUsed(): boolean;
}
export interface Response {
    /** Read the current response body as an `ArrayBuffer`. */
    arrayBuffer(): Promise<ArrayBuffer>;
    /** Set the response body to binary data and mark the response as claimed. */
    arrayBuffer(data: BufferSource): this;
    /** Read the current response body as a `Blob`. */
    blob(): Promise<Blob>;
    /** Set the response body to a `Blob` and mark the response as claimed. */
    blob(data: Blob): this;
    /** Read the current response body as a `Uint8Array`. */
    bytes(): Promise<Uint8Array>;
    /** Set the response body to raw bytes and mark the response as claimed. */
    bytes(data: Uint8Array): this;
    /** Read the current response body as `FormData`. */
    formData(): Promise<FormData>;
    /** Encode `FormData` as `multipart/form-data`, set the response body and mark the response as claimed. */
    formData(data: FormData): this;
    /** Read and parse the current response body as JSON. */
    json(): Promise<any>;
    /** Serialize `data` as JSON, default `content-type` to `application/json`, set the response body and mark the response as claimed. */
    json(data: any): this;
    /** Read the current response body as UTF-8 text. */
    text(): Promise<string>;
    /** Set the response body to UTF-8 text and mark the response as claimed. */
    text(data: string): this;
}
/** Outgoing HTTP response builder with status, headers and body helpers. */
export declare class Response {
    /**
     * Underlying Node.js HTTP server response.
     * @experimental
     */
    _res: ServerResponse;
    /** Response headers sent when the response is finalized. */
    readonly headers: Headers;
    private _bodyInit?;
    private _claimed;
    /** The content type generated for the last form data body. */
    private _formType?;
    constructor(
    /**
     * Underlying Node.js HTTP server response.
     * @experimental
     */
    _res: ServerResponse);
    /** HTTP status code of the response. Assigning a status marks the response as claimed. */
    get status(): number;
    set status(value: number);
    /** HTTP reason phrase for the response status line. */
    get statusText(): string;
    set statusText(value: string);
    /** Whether `status` is in the 2xx range (200–299). */
    get ok(): boolean;
    /** Whether `status` is in the 3xx range (300–399). */
    get redirected(): boolean;
    /** Response body stream. Reading tees an active `ReadableStream`; assigning marks the response as claimed. */
    get body(): BodyInit | null;
    set body(value: BodyInit | null);
    /** Whether a handler has set `status`, `body` or written a body through a helper method. */
    get claimed(): boolean;
    private _write;
    private _end;
}
