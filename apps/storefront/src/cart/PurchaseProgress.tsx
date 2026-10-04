const steps = [
  { id: 'cart', label: 'سبد خرید' },
  { id: 'details', label: 'اطلاعات دریافت‌کننده' },
  { id: 'delivery', label: 'ارسال و مرور سفارش' },
] as const;

type Step = (typeof steps)[number]['id'];

export function PurchaseProgress({ active }: { active: Step }) {
  const activeIndex = steps.findIndex((step) => step.id === active);
  return (
    <nav className="purchase-progress" aria-label="مراحل خرید">
      <ol>
        {steps.map((step, index) => (
          <li
            key={step.id}
            className={
              index < activeIndex ? 'is-complete' : index === activeIndex ? 'is-current' : undefined
            }
            aria-current={index === activeIndex ? 'step' : undefined}
          >
            <span className="purchase-progress__number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="purchase-progress__label">{step.label}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
