import { move } from '../reorder.js';

export function ReorderList({
  ids,
  label,
  onChange,
}: {
  ids: string[];
  label: (id: string) => string;
  onChange: (update: (ids: string[]) => string[]) => void;
}) {
  return (
    <div className="selection-list">
      {ids.map((id, index) => {
        const name = label(id) || id;
        return (
          <div className="selection-list__item" key={id}>
            <span>{name}</span>
            <div>
              <button
                type="button"
                aria-label={`انتقال «${name}» به بالا`}
                disabled={index === 0}
                onClick={() => onChange((values) => move(values, index, -1))}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`انتقال «${name}» به پایین`}
                disabled={index === ids.length - 1}
                onClick={() => onChange((values) => move(values, index, 1))}
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={`حذف «${name}»`}
                onClick={() => onChange((values) => values.filter((value) => value !== id))}
              >
                حذف
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
