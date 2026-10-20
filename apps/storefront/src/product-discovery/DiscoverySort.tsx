import { ArrowDownUp, ChevronDown } from 'lucide-react';
import { MobileSheetDetails } from './MobileSheetDetails.tsx';

export type DiscoveryPriceSort = '' | 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling';

interface Props {
  active: DiscoveryPriceSort;
  defaultHref: string;
  ascendingHref: string;
  descendingHref: string;
  newestHref?: string;
  bestSellingHref?: string;
}

const options = [
  { value: '' as const, label: 'پیش‌فرض', href: 'defaultHref' as const },
  { value: 'bestSelling' as const, label: 'پرفروش‌ترین', href: 'bestSellingHref' as const },
  { value: 'newest' as const, label: 'جدیدترین', href: 'newestHref' as const },
  { value: 'priceAsc' as const, label: 'ارزان‌ترین', href: 'ascendingHref' as const },
  { value: 'priceDesc' as const, label: 'گران‌ترین', href: 'descendingHref' as const },
];

export function DiscoverySort(props: Props) {
  const visible = options.filter((option) => {
    if (option.href === 'newestHref') return Boolean(props.newestHref);
    if (option.href === 'bestSellingHref') return Boolean(props.bestSellingHref);
    return true;
  });
  const activeLabel = visible.find((option) => option.value === props.active)?.label ?? 'پیش‌فرض';

  return (
    <>
      <nav className="discovery-sort discovery-sort--desktop" aria-label="مرتب‌سازی محصولات">
        <span className="discovery-sort__label">مرتب‌سازی:</span>
        <ul className="discovery-sort__options" role="list">
          {visible.map((option) => (
            <li key={option.value || 'default'}>
              {props.active === option.value ? (
                <span className="discovery-sort__option" aria-current="true">
                  {option.label}
                </span>
              ) : (
                <a className="discovery-sort__option" href={props[option.href]}>
                  {option.label}
                </a>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <MobileSheetDetails className="discovery-sort-mobile" title="مرتب‌سازی محصولات">
        <summary>
          <span className="discovery-sort-mobile__icon">
            <ArrowDownUp aria-hidden="true" />
          </span>
          <span>
            <small>مرتب‌سازی</small>
            <strong>{activeLabel}</strong>
          </span>
          <ChevronDown className="discovery-sort-mobile__chevron" aria-hidden="true" />
        </summary>
        <div className="discovery-sort-mobile__sheet">
          <p>مرتب‌سازی محصولات</p>
          <ul role="list">
            {visible.map((option) => (
              <li key={option.value || 'default'}>
                {props.active === option.value ? (
                  <span aria-current="true">{option.label}</span>
                ) : (
                  <a href={props[option.href]}>{option.label}</a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </MobileSheetDetails>
    </>
  );
}

export function DiscoverySortChoices(props: Props) {
  const visible = options.filter((option) =>
    option.href === 'newestHref'
      ? Boolean(props.newestHref)
      : option.href === 'bestSellingHref'
        ? Boolean(props.bestSellingHref)
        : true,
  );
  return (
    <nav className="discovery-sort-choices" aria-label="مرتب‌سازی محصولات">
      <strong>مرتب‌سازی</strong>
      <ul role="list">
        {visible.map((option) => (
          <li key={option.value || 'default'}>
            {props.active === option.value ? (
              <span aria-current="true">{option.label}</span>
            ) : (
              <a href={props[option.href]}>{option.label}</a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
