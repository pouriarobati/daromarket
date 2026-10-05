import type { components } from '@daromarket/api-client';

type PriceFacet = components['schemas']['DiscoveryPriceFacet'];
type AvailabilityFacet = components['schemas']['DiscoveryAvailabilityFacet'];

function tomanHint(value: string | null): string {
  if (!value) return '—';
  const toman = BigInt(value) / 10n;
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(toman) + ' تومان';
}

export function CommerceFacetFilter({
  action,
  hidden = {},
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
  priceFacet,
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
      <fieldset>
        <legend>بازه قیمت</legend>
        <p className="commerce-facet-filter__range">
          بازه نتایج: {tomanHint(priceFacet.minIrr)} تا {tomanHint(priceFacet.maxIrr)}
        </p>
        <label>
          حداقل قیمت (تومان)
          <input
            name="minPriceToman"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            defaultValue={minPriceToman}
          />
        </label>
        <label>
          حداکثر قیمت (تومان)
          <input
            name="maxPriceToman"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            defaultValue={maxPriceToman}
          />
        </label>
      </fieldset>
      <label className="commerce-facet-filter__stock">
        <input type="checkbox" name="availability" value="inStock" defaultChecked={inStockOnly} />
        <span>فقط کالاهای موجود</span>
        <small>{new Intl.NumberFormat('fa-IR').format(availabilityFacet.inStockCount)} محصول</small>
      </label>
      <button type="submit">اعمال فیلتر</button>
    </form>
  );
}
