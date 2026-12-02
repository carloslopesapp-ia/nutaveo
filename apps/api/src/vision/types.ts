/**
 * Adaptador de IA para ler fotos de pratos (como o dos pagamentos):
 * hoje Claude; trocar de modelo ou fornecedor não mexe no resto da API.
 *
 * Regra RGPD: só entra a foto e o idioma. Nunca nome, email, doenças ou alergias.
 */
import type { Locale } from "@nutaveo/i18n";
import type { PhotoType, PlateAnalysis } from "@nutaveo/domain";

export type PlateVision = {
  /** Nome do modelo, guardado em cada leitura (para comparar qualidade depois). */
  model: string;
  analyze(photo: { bytes: Uint8Array; type: PhotoType }, locale: Locale): Promise<PlateAnalysis>;
};
