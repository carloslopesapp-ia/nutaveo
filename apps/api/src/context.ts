import type { Auth } from "./auth";
import type { Db } from "./db/client";
import type { PaymentProvider } from "./payments/types";

/** O que cada pedido tem disponível (preparado em app.ts). */
export type AppEnv = {
  Variables: {
    db: Db;
    auth: Auth;
    healthKey: string;
    userId: string;
    /** Fornecedor de pagamentos (null enquanto não houver chaves configuradas). */
    payments: PaymentProvider | null;
    appOrigin: string;
    apiOrigin: string;
  };
};
