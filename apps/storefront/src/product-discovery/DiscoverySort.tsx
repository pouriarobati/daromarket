export type DiscoveryPriceSort = '' | 'priceAsc' | 'priceDesc' | 'newest';

interface Props {
  active: DiscoveryPriceSort;
  defaultHref: string;
  ascendingHref: string;
  descendingHref: string;
  newestHref?: string;
}

const options = [
  { value: '' as const, label: 'پیش‌فرض', href: 'defaultHref' as const },
  { value: 'priceAsc' as const, label: 'قیمت: کم به زیاد', href: 'ascendingHref' as const },
  { value: 'priceDesc' as const, label: 'قیمت: زیاد به کم', href: 'descendingHref' as const },
  { value: 'newest' as const, label: 'جدیدترین', href: 'newestHref' as const },
];

export function DiscoverySort(props: Props) {
  return (
    <nav className="discovery-sort" aria-label="مرتب‌سازی محصولات">
      <span className="discovery-sort__label">مرتب‌سازی:</span>
      <ul className="discovery-sort__options" role="list">
        {options
          .filter((option) => option.href !== 'newestHref' || props.newestHref)
          .map((option) => (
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
  );
}
