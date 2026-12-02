/** IA simulada para testes e para correr no computador sem chave. */
import type { PlateAnalysis } from "@nutaveo/domain";
import type { PlateVision } from "./types";

/** Bacalhau com batata e grão: um prato português típico. */
export const samplePlate: PlateAnalysis = {
  isFood: true,
  confidence: "high",
  foods: [
    {
      name: "Bacalhau cozido",
      grams: 150,
      nutrients: { energyKcal: 160, proteinG: 35, carbsG: 0, sugarsG: 0, fatG: 1.5, saturatedFatG: 0.3, fiberG: 0, saltG: 1.8, calciumMg: 40, ironMg: 0.7, potassiumMg: 450, magnesiumMg: 45 },
      allergens: ["fish"],
      tags: ["fish"],
    },
    {
      name: "Batata cozida",
      grams: 200,
      nutrients: { energyKcal: 170, proteinG: 4, carbsG: 38, sugarsG: 1.6, fatG: 0.2, saturatedFatG: 0, fiberG: 3.6, saltG: 0.2, calciumMg: 10, ironMg: 0.6, potassiumMg: 760, magnesiumMg: 40 },
      allergens: [],
      tags: ["vegetable"],
    },
    {
      name: "Grão-de-bico",
      grams: 80,
      nutrients: { energyKcal: 130, proteinG: 7, carbsG: 22, sugarsG: 3.8, fatG: 2, saturatedFatG: 0.2, fiberG: 6, saltG: 0.3, calciumMg: 40, ironMg: 2.3, potassiumMg: 230, magnesiumMg: 38 },
      allergens: [],
      tags: ["legume"],
    },
    {
      name: "Azeite",
      grams: 10,
      nutrients: { energyKcal: 90, proteinG: 0, carbsG: 0, sugarsG: 0, fatG: 10, saturatedFatG: 1.4, fiberG: 0, saltG: 0, calciumMg: 0, ironMg: 0, potassiumMg: 0, magnesiumMg: 0 },
      allergens: [],
      tags: [],
    },
  ],
};

export function fakeVision(result: () => PlateAnalysis | Promise<PlateAnalysis> = () => samplePlate): PlateVision & { calls: number } {
  const v = {
    model: "fake",
    calls: 0,
    async analyze() {
      v.calls++;
      return result();
    },
  };
  return v;
}
