import { createContext, useContext } from "react";

/**
 * Como um módulo abre uma ficha de outro (prato -> perigo, produto -> aditivo, perigo -> aditivo...).
 * Analogia: é a campainha do edifício: o módulo toca, o App atende e mostra o ecrã.
 */
export type Nav = {
  openHazard: (slug: string) => void;
  openAdditive: (code: string) => void;
  openFood: (source: string, code: string) => void;
  /** Abre o manual da diabetes (Módulo 8), numa lição se for dada. */
  openDiabetes: (lesson?: string) => void;
};

export const NavContext = createContext<Nav>({ openHazard: () => undefined, openAdditive: () => undefined, openFood: () => undefined, openDiabetes: () => undefined });
export const useOpenHazard = () => useContext(NavContext).openHazard;
export const useOpenAdditive = () => useContext(NavContext).openAdditive;
export const useOpenFood = () => useContext(NavContext).openFood;
export const useOpenDiabetes = () => useContext(NavContext).openDiabetes;
