/**
 * A brand is a set of differences from the shared system: token values and extra or
 * replaced variants. Resolving one gives an ordinary bundle, so every exporter,
 * preview and check works for a brand without knowing about brands.
 */
import type { Brand, Bundle } from './generated.ts';

export const brandsOf = (bundle: Bundle): Brand[] => bundle.brands ?? [];

/** The brand and what it inherits from, root first. Stops at a missing parent or a loop. */
export function brandChain(bundle: Bundle, brandId: string): Brand[] {
  const chain: Brand[] = [];
  const seen = new Set<string>();
  for (let id: string | undefined = brandId; id && !seen.has(id); ) {
    seen.add(id);
    const brand: Brand | undefined = brandsOf(bundle).find((b) => b.id === id);
    if (!brand) break;
    chain.unshift(brand);
    id = brand.parentId;
  }
  return chain;
}

export function applyBrand(bundle: Bundle, brandId: string | undefined): Bundle {
  const chain = brandId ? brandChain(bundle, brandId) : [];
  const out = structuredClone(bundle);
  delete out.brands;
  for (const brand of chain) {
    const overrides = new Map(brand.overrides.map((o) => [o.tokenId, o.values]));
    for (const collection of out.tokenCollections) {
      for (const token of collection.tokens) {
        const values = overrides.get(token.id);
        if (values) token.values = { ...token.values, ...structuredClone(values) };
      }
    }
    for (const { componentId, variant } of brand.variants) {
      const component = out.components.find((c) => c.id === componentId);
      if (!component) continue;
      const at = component.variants.findIndex((v) => v.id === variant.id);
      if (at < 0) component.variants.push(structuredClone(variant));
      else component.variants[at] = structuredClone(variant);
      // A brand-only option is also an allowed value of its property, for that brand.
      const property = component.properties.find((p) => p.id === variant.propertyId);
      if (property?.type === 'enum') {
        for (const { value } of variant.options) if (!property.allowedValues.some((v) => v.value === value)) property.allowedValues.push({ value });
      }
    }
  }
  return out;
}
