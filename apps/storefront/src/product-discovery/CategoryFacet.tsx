import type { components } from '@daromarket/api-client';

type CategoryFacetView = components['schemas']['CategoryFacet'];

interface Props {
  facet: CategoryFacetView;
  activeCategoryId?: string;
  allHref: string;
  categoryHref: (categoryId: string) => string;
}

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}

export function CategoryFacet({ facet, activeCategoryId = '', allHref, categoryHref }: Props) {
  if (!facet.values.length) return null;
  const active = facet.values.find((value) => value.categoryId === activeCategoryId);
  return (
    <details className="brand-facet" open={Boolean(active)}>
      <summary>{active ? `کتگوری: ${active.name}` : 'فیلتر کتگوری'}</summary>
      {facet.truncated && (
        <p>
          بخشی از گزینه‌ها نمایش داده می‌شود؛ برای محدود کردن نتایج، جستجوی دقیق‌تری انجام دهید.
        </p>
      )}
      <nav aria-label="فیلتر کتگوری">
        {active && (
          <a className="brand-facet__clear" href={allHref}>
            حذف فیلتر کتگوری
          </a>
        )}
        <ul className="brand-facet__values" role="list">
          {facet.values.map((value) => (
            <li key={value.categoryId}>
              {value.categoryId === activeCategoryId ? (
                <span className="brand-facet__option" aria-current="true">
                  {value.name} ({formatFaInteger(value.count)})
                </span>
              ) : (
                <a className="brand-facet__option" href={categoryHref(value.categoryId)}>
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
