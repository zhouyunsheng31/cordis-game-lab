import { Env } from './process.ts';
import { InstallState } from './state.ts';
export type AgentName = 'npm' | 'pnpm' | 'yarn';
export type AgentKind = 'npm' | 'pnpm' | 'yarn-classic' | 'yarn-berry';
/**
 * The layout of `node_modules`. A hoisted layout installs packages in place,
 * while an isolated layout installs registry packages in a store entry and
 * links them into the `node_modules` folders from which they are resolved. A
 * `link:`, `portal:` or workspace package resolves to its own directory in
 * either layout.
 */
export type AgentLayout = 'hoisted' | 'isolated';
export interface AgentInfo {
    kind: AgentKind;
    name: AgentName;
    spec: string;
    version: string;
    executable: string;
    layout: AgentLayout;
}
/** A detected layout and the reader of its install state. */
export interface Layout {
    name: AgentLayout;
    readState(root: string): Promise<InstallState>;
}
/** The capabilities of a kind of agent, independent of a project. */
export interface Adapter {
    installArgs: string[];
    recoverArgs: string[];
    /**
     * The lockfiles of the project root, one of which must exist. They are
     * restored after a failed installation, as is `package.json`.
     */
    lockfiles: string[];
    /** the other files of the project root that are restored after a failed installation */
    restoredFiles: string[];
    /** Detect the layout, and reject an unsupported one before the project is modified. */
    detectLayout(info: Omit<AgentInfo, 'layout'>, root: string, env: Env, manifest: any): Promise<Layout>;
}
/** The agent of a project with its detected layout. */
export interface Agent {
    info: AgentInfo;
    adapter: Adapter;
    readState(): Promise<InstallState>;
}
export declare const adapters: Record<AgentKind, Adapter>;
export declare function detectAgent(root: string, env: Env): Promise<Agent>;
