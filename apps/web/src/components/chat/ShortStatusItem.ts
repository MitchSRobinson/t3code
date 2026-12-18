import { createContext, use } from "react";

export const ShortStatusItem = createContext<boolean | null>(null);
export function useShortStatusItem(fallback = false) {
  return use(ShortStatusItem) ?? fallback;
}
