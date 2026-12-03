import { createContext, useContext } from "react";

/**
 * Como um módulo abre uma ficha de outro (prato -> perigo, produto -> aditivo, perigo -> aditivo...).
 * Analogia: é a campainha do edifício: o módulo toca, o App atende e mostra o ecrã.
 */
export type Nav = { openHazard: (slug: string) => void; openAdditive: (code: string) => void };

export const NavContext = createContext<Nav>({ openHazard: () => undefined, openAdditive: () => undefined });
export const useOpenHazard = () => useContext(NavContext).openHazard;
export const useOpenAdditive = () => useContext(NavContext).openAdditive;
