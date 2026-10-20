import type { components } from '@daromarket/api-client';

type PriceFacet = components['schemas']['DiscoveryPriceFacet'];
type AvailabilityFacet = components['schemas']['DiscoveryAvailabilityFacet'];

export function CommerceFacetFilter({
  action,
  hidden = {},
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
  availabilityFacet,
}: {
  action: string;
  hidden?: Record<string, string>;
  minPriceToman?: string;
  maxPriceToman?: string;
  inStockOnly?: boolean;
  priceFacet: PriceFacet;
  availabilityFacet: AvailabilityFacet;
}) {
  return (
    <form className="commerce-facet-filter" method="get" action={action}>
      {Object.entries(hidden).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      {minPriceToman && <input type="hidden" name="minPriceToman" value={minPriceToman} />}
      {maxPriceToman && <input type="hidden" name="maxPriceToman" value={maxPriceToman} />}
      <label className="commerce-facet-filter__stock">
        <input type="checkbox" name="availability" value="inStock" defaultChecked={inStockOnly} />
        <span>فقط کالاهای موجود</span>
        <small>{new Intl.NumberFormat('fa-IR').format(availabilityFacet.inStockCount)} محصول</small>
      </label>
      <button type="submit">اعمال فیلتر</button>
    </form>
  );
}
