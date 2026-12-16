import type net from 'node:net';
export interface ListenOptions {
    host: string;
    port: number;
    maxPort?: number;
}
export declare function listen(server: net.Server, { host, port, maxPort }: ListenOptions): Promise<number>;
