import type { Auth } from "./auth";
import type { Db } from "./db/client";
import type { PaymentProvider } from "./payments/types";
import type { PlateVision } from "./vision/types";
import type { PhotoStore } from "./storage/photos";
import type { ProductVision } from "./vision/products";
import type { ProductCatalog } from "./catalog/openfoodfacts";
import type { ImageGenerator } from "./ai/images";
import type { CostEstimator } from "./ai/cost";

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
    /** Fotos dos pratos e dos produtos (R2). */
    photos: PhotoStore;
    /** Módulo 4: IA que lê frescos, rótulos e datas (null sem ANTHROPIC_API_KEY). */
    productVision: ProductVision | null;
    /** Módulo 4: catálogo de embalados pelo código de barras (Open Food Facts). */
    catalog: ProductCatalog;
    /** Emails com acesso ao painel admin (segredo ADMIN_EMAILS). */
    adminEmails: string[];
    /** Painel: IA que gera fotos de receitas (null sem OPENAI_API_KEY). */
    imageGen: ImageGenerator | null;
    /** Painel: IA que pesquisa o custo das receitas no país (null sem ANTHROPIC_API_KEY). */
    costEstimator: CostEstimator | null;
  };
};
