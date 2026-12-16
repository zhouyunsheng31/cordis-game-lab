/**
 * An event of a `text/event-stream` response.
 * @see https://html.spec.whatwg.org/multipage/server-sent-events.html
 */
export interface ServerSentEvent {
    /** the `event` field of the event, or `message` if it has none */
    event: string;
    /** the `data` fields of the event, joined by line feeds */
    data: string;
    /** the last event ID, which the `id` field of this or a previous event sets */
    id: string;
    /** the reconnection time in milliseconds, which the last valid `retry` field before the event sets */
    retry?: number;
}
/**
 * Parses a `text/event-stream` body into its events, according to the
 * interpretation of the WHATWG HTML Standard. An event is enqueued when the
 * blank line that ends it is received; an unterminated event at the end of
 * the body is discarded. Cancelling the result cancels the body.
 */
export declare function parseEventStream(body: ReadableStream<Uint8Array> | null): ReadableStream<ServerSentEvent>;
