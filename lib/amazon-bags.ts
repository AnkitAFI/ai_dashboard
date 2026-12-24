export const AMAZON_BAGS = "Bags & Handbags";

// Temporary display filter for mixed Amazon results. Leave stored categories intact.
const bagTitle = /\b(?:(?:hand|sling|school|travel|shoulder|crossbody|laptop|tote|duffel|duffle|gym)?bags?|back[ -]?packs?|rucksacks?|daypacks?|purses?|wallets?|clutch(?:es)?|totes?|duffels?|duffles?|suitcases?|luggage|satchels?|pouch(?:es)?|potlis?)\b/i;

export function filterAmazonBags<T extends { title?: string; product_title?: string }>(
  products: T[],
  category: string,
  isFlipkart: boolean,
): T[] {
  if (isFlipkart || category !== AMAZON_BAGS) return products;
  return products.filter((p) => bagTitle.test(p.title || p.product_title || ""));
}
