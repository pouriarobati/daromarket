import { useEffect, useMemo, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { ProductPresentationIcon } from './ProductPresentationIcon.js';

type S = components['schemas'];
type Definition = S['ProductPresentationDefinitionView'];
type QuickView = S['ProductQuickViewPresentation'];
type Kind = S['ProductPresentationDefinitionKind'];

const limits: Record<Kind, number> = {
  tag: 8,
  fact: 4,
  marketing_label: 4,
};

const titles: Record<Kind, string> = {
  tag: 'تگ‌های ویژگی',
  fact: 'مشخصات کلیدی',
  marketing_label: 'لیبل‌های بازاریابی',
};

const hints: Record<Kind, string> = {
  tag: 'تگ‌های تعریف‌شده را انتخاب کنید؛ برای تگ‌های مقداردار فقط مقدار این محصول را وارد کنید.',
  fact: 'لیبل مشخصه را انتخاب کنید و مقدار محصول را وارد کنید.',
  marketing_label: 'لیبل‌های بازاریابی تعریف‌شده را انتخاب کنید. داروتایم از Promotion می‌آید.',
};

function initialValues(initial: QuickView | undefined, kind: Kind): Record<string, string> {
  const items = kind === 'tag' ? initial?.tags : kind === 'fact' ? initial?.facts : initial?.labels;
  return Object.fromEntries(
    (items ?? [])
      .filter((item) => item.definitionId)
      .map((item) => [item.definitionId!, item.value ?? '']),
  );
}

function legacyItems(initial: QuickView | undefined, kind: Kind) {
  const items = kind === 'tag' ? initial?.tags : kind === 'fact' ? initial?.facts : initial?.labels;
  return (items ?? []).filter((item) => item.definitionId === null);
}

export function ProductPresentationSelector({
  definitions,
  initial,
  onChange,
}: {
  definitions: Definition[];
  initial?: QuickView;
  onChange?: (value: Pick<QuickView, 'tags' | 'facts' | 'labels'>) => void;
}) {
  const [values, setValues] = useState<Record<Kind, Record<string, string>>>(() => ({
    tag: initialValues(initial, 'tag'),
    fact: initialValues(initial, 'fact'),
    marketing_label: initialValues(initial, 'marketing_label'),
  }));

  useEffect(() => {
    setValues({
      tag: initialValues(initial, 'tag'),
      fact: initialValues(initial, 'fact'),
      marketing_label: initialValues(initial, 'marketing_label'),
    });
  }, [initial]);

  const byKind = useMemo(() => {
    const selected = {
      tag: new Set(
        (initial?.tags ?? []).flatMap((item) => (item.definitionId ? [item.definitionId] : [])),
      ),
      fact: new Set(
        (initial?.facts ?? []).flatMap((item) => (item.definitionId ? [item.definitionId] : [])),
      ),
      marketing_label: new Set(
        (initial?.labels ?? []).flatMap((item) => (item.definitionId ? [item.definitionId] : [])),
      ),
    };
    const available = (item: Definition, kind: Kind) =>
      item.kind === kind && (item.status === 'active' || selected[kind].has(item.id));
    return {
      tag: definitions.filter((item) => available(item, 'tag')),
      fact: definitions.filter((item) => available(item, 'fact')),
      marketing_label: definitions.filter((item) => available(item, 'marketing_label')),
    };
  }, [definitions, initial]);

  const current = useMemo(() => {
    const item = (definition: Definition, value: string): S['ProductQuickViewItem'] => ({
      definitionId: definition.id,
      label: definition.name,
      iconKey: definition.iconKey,
      value: definition.valueMode === 'text' ? value.trim() || null : null,
    });
    return {
      tags: [
        ...legacyItems(initial, 'tag'),
        ...byKind.tag
          .filter((definition) => Object.hasOwn(values.tag, definition.id))
          .map((definition) => item(definition, values.tag[definition.id] ?? '')),
      ],
      facts: [
        ...(initial?.facts ?? []).filter((item) => item.definitionId === null),
        ...byKind.fact
          .filter((definition) => Object.hasOwn(values.fact, definition.id))
          .map((definition): S['ProductQuickViewFact'] => ({
            definitionId: definition.id,
            label: definition.name,
            iconKey: definition.iconKey,
            value: (values.fact[definition.id] ?? '').trim(),
          })),
      ],
      labels: [
        ...legacyItems(initial, 'marketing_label'),
        ...byKind.marketing_label
          .filter((definition) => Object.hasOwn(values.marketing_label, definition.id))
          .map((definition) => item(definition, values.marketing_label[definition.id] ?? '')),
      ],
    };
  }, [byKind, initial, values]);

  useEffect(() => {
    onChange?.(current);
  }, [current, onChange]);

  function toggle(kind: Kind, definition: Definition, selected: boolean) {
    setValues((state) => {
      const group = { ...state[kind] };
      if (selected) {
        if (!Object.hasOwn(group, definition.id) && Object.keys(group).length >= limits[kind])
          return state;
        group[definition.id] = group[definition.id] ?? '';
      } else delete group[definition.id];
      return { ...state, [kind]: group };
    });
  }

  function setValue(kind: Kind, id: string, value: string) {
    setValues((state) => ({
      ...state,
      [kind]: { ...state[kind], [id]: value },
    }));
  }

  return (
    <div className="presentation-selector">
      <input
        type="hidden"
        name="quickLegacyPresentation"
        value={JSON.stringify({
          tags: legacyItems(initial, 'tag'),
          facts: legacyItems(initial, 'fact'),
          labels: legacyItems(initial, 'marketing_label'),
        })}
      />
      {(['tag', 'fact', 'marketing_label'] as const).map((kind) => {
        const selectedCount = Object.keys(values[kind]).length;
        const fieldName =
          kind === 'tag'
            ? 'quickTagDefinition'
            : kind === 'fact'
              ? 'quickFactDefinition'
              : 'quickMarketingDefinition';
        const valuePrefix =
          kind === 'tag'
            ? 'quickTagValue:'
            : kind === 'fact'
              ? 'quickFactValue:'
              : 'quickMarketingValue:';
        return (
          <section
            className={'quick-pdp-editor-block presentation-selector__group--' + kind}
            key={kind}
          >
            <div className="quick-pdp-editor-block__heading">
              <div>
                <b>{titles[kind]}</b>
                <small>{hints[kind]}</small>
              </div>
              <span className="presentation-selector__counter">
                {selectedCount}/{limits[kind]}
              </span>
            </div>
            <div className="presentation-selector__grid">
              {byKind[kind].map((definition) => {
                const selected = Object.hasOwn(values[kind], definition.id);
                const full = !selected && selectedCount >= limits[kind];
                const unavailable = definition.status !== 'active' && !selected;
                return (
                  <div
                    className={selected ? 'presentation-choice is-selected' : 'presentation-choice'}
                    key={definition.id}
                  >
                    <label className="presentation-choice__main">
                      <input
                        type="checkbox"
                        name={fieldName}
                        value={definition.id}
                        checked={selected}
                        disabled={full || unavailable}
                        onChange={(event) => toggle(kind, definition, event.currentTarget.checked)}
                      />
                      <span className="presentation-choice__icon">
                        <ProductPresentationIcon iconKey={definition.iconKey} />
                      </span>
                      <span>
                        <b>{definition.name}</b>
                        <small>
                          {definition.code}
                          {definition.status !== 'active' ? ' · غیرفعال' : ''}
                        </small>
                      </span>
                    </label>
                    {selected && definition.valueMode === 'text' && (
                      <input
                        className="presentation-choice__value"
                        name={valuePrefix + definition.id}
                        value={values[kind][definition.id] ?? ''}
                        maxLength={160}
                        required
                        placeholder={kind === 'fact' ? 'مقدار این محصول' : 'مقدار'}
                        onChange={(event) =>
                          setValue(kind, definition.id, event.currentTarget.value)
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {byKind[kind].length === 0 && (
              <p className="muted">تعریف فعالی برای این گروه وجود ندارد.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
