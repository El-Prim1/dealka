export const PAGE_SIZE = 18;

export const STORE_DOT: Record<string, string> = {
  Kaspi: "#F14635",
  Ozon: "#005BFF",
  Wildberries: "#CB11AB",
};

/** Dot color for the store badge; unknown stores get a neutral gray. */
export function storeColor(store: string): string {
  return STORE_DOT[store] ?? "#9AA1AD";
}
