import { Context, Service } from 'cordis';
declare module 'cordis' {
    interface Context extends Pick<TimerService, 'interval' | 'timeout' | 'throttle' | 'debounce' | 'setTimeout' | 'setInterval'> {
        /**
         * Scoped timer service providing timeout, interval, throttle and debounce helpers.
         * @rename std.timer
         */
        'std:timer': TimerService;
    }
}
export type Scheduled<F extends (...args: any[]) => any> = ((...args: Parameters<F>) => void) & {
    dispose: () => void;
};
/**
 * Service managing context-scoped timers that automatically clear when the calling fiber is disposed.
 * @instance timer
 */
export declare class TimerService extends Service {
    /** @hidden */
    constructor(ctx: Context);
    /**
     * @deprecated use `ctx.timeout()` instead
     * @hidden
     */
    setTimeout(callback: () => void, delay: number): () => void;
    /**
     * @deprecated use `ctx.interval()` instead
     * @hidden
     */
    setInterval(callback: () => void, delay: number): () => void;
    /** Invoke `callback` once after `delay` milliseconds, returning a disposer that cancels the timer. */
    timeout(callback: () => void, delay: number): () => void;
    /** Resolve after `delay` milliseconds, rejecting if the calling fiber is disposed first. */
    timeout(delay: number): Promise<void>;
    /** Invoke `callback` repeatedly every `delay` milliseconds, returning a disposer that stops the interval. */
    interval(callback: () => void, delay: number): () => void;
    /** Yield every `delay` milliseconds as an async iterator, rejecting pending reads if the calling fiber is disposed. */
    interval<R = any>(delay: number): AsyncIterableIterator<void, R, void>;
    private _schedule;
    /**
     * Wrap `callback` so it executes at most once per `delay` milliseconds, scheduling a trailing call unless `noTrailing` is set.
     * @expandType Scheduled
     */
    throttle<F extends (...args: any[]) => any>(callback: F, delay: number, noTrailing?: boolean): Scheduled<F>;
    /**
     * Wrap `callback` so it executes `delay` milliseconds after the most recent invocation.
     * @expandType Scheduled
     */
    debounce<F extends (...args: any[]) => any>(callback: F, delay: number): Scheduled<F>;
}
export default TimerService;
