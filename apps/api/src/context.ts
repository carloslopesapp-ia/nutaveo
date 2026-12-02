import type { Auth } from "./auth";
import type { Db } from "./db/client";

/** O que cada pedido tem disponível (preparado em app.ts). */
export type AppEnv = {
  Variables: {
    db: Db;
    auth: Auth;
    healthKey: string;
    userId: string;
  };
};
