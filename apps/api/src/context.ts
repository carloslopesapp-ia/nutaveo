import type { Auth } from "./auth";
import type { Db } from "./db/client";
import type { PaymentProvider } from "./payments/types";
import type { PlateVision } from "./vision/types";
import type { PhotoStore } from "./storage/photos";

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
    /** IA que lê os pratos (null enquanto não houver chave ANTHROPIC_API_KEY). */
    vision: PlateVision | null;
    /** Fotos dos pratos (R2). */
    photos: PhotoStore;
  };
};
