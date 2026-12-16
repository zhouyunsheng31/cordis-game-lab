import z from 'schemastery';
declare namespace Echo {
    interface Config {
    }
}
/** Echo incoming HTTP POST bodies and WebSocket messages on `std:server`. */
declare const Echo: {
    readonly name: "server:echo";
    readonly inject: readonly ["std:server"];
    readonly Config: z<Echo.Config>;
    readonly apply: (ctx: import("cordis").Context) => void;
};
export default Echo;
