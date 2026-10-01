import type { components } from '@daromarket/api-client';

type BrandFacetView = components['schemas']['BrandFacet'];

interface Props {
  facet: BrandFacetView;
  activeBrandId?: string;
  allHref: string;
  brandHref: (brandId: string) => string;
}

export function BrandFacet({ facet, activeBrandId = '', allHref, brandHref }: Props) {
  if (!facet.values.length) return null;
  const active = facet.values.find((value) => value.brandId === activeBrandId);
  return (
    <details className="brand-facet" open={Boolean(active)}>
      <summary>{active ? `برند: ${active.name}` : 'فیلتر برند'}</summary>
      {facet.truncated && (
        <p>
          بخشی از گزینه‌ها نمایش داده می‌شود؛ برای محدود کردن نتایج، جستجوی دقیق‌تری انجام دهید.
        </p>
      )}
      <nav aria-label="فیلتر برند">
        {active && (
          <a className="brand-facet__clear" href={allHref}>
            حذف فیلتر برند
          </a>
        )}
        <ul className="brand-facet__values" role="list">
          {facet.values.map((value) => (
            <li key={value.brandId}>
              {value.brandId === activeBrandId ? (
                <span className="brand-facet__option" aria-current="true">
                  {value.name} ({formatFaInteger(value.count)})
                </span>
              ) : (
                <a className="brand-facet__option" href={brandHref(value.brandId)}>
                  {value.name} ({formatFaInteger(value.count)})
                </a>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}
