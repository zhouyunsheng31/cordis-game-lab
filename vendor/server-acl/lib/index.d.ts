import z from 'schemastery';
declare module '@cordisjs/server' {
    namespace Route {
        interface Options {
            /** Override allowed `Host` header values for this route (`true` allows any, `false` allows loopback only, array allows loopback plus listed hosts/domain suffixes). */
            allowedHosts?: boolean | string[];
        }
    }
}
declare namespace Acl {
    interface Config {
        /** Default allowed `Host` header values across routes (`true` allows any, `false` allows loopback only, array allows loopback plus listed hosts/domain suffixes). */
        allowedHosts?: boolean | string[];
    }
}
/** Enforce `Host` header access control lists on `std:server` routes. */
declare const Acl: {
    readonly name: "server:acl";
    readonly inject: readonly ["std:server"];
    readonly Config: z<Acl.Config>;
    readonly apply: (ctx: import("cordis").Context, config: Acl.Config) => void;
};
export default Acl;
