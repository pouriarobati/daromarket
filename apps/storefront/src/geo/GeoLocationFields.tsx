'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { components } from '@daromarket/api-client';

type S = components['schemas'];

async function read<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
}

function ChevronDown() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        d="m5.75 7.75 4.25 4.5 4.25-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GeoLocationFields({
  disabled = false,
  initialProvinceId = '',
  initialCityId = '',
}: {
  disabled?: boolean;
  initialProvinceId?: string;
  initialCityId?: string;
}) {
  const provinceSelectId = useId();
  const citySelectId = useId();
  const [provinces, setProvinces] = useState<S['GeoProvinceView'][]>([]);
  const [cities, setCities] = useState<S['GeoCityView'][]>([]);
  const [provinceId, setProvinceId] = useState(initialProvinceId);
  const [cityId, setCityId] = useState('');
  const [loadingProvinces, setLoadingProvinces] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void read<S['GeoProvincePage']>('/api/v1/storefront/geo/provinces/')
      .then(
        (value) => {
          if (!cancelled)
            setProvinces([...value.items].sort((a, b) => a.name.localeCompare(b.name, 'fa')));
        },
        () => {
          if (!cancelled) setError('دریافت فهرست استان‌ها انجام نشد.');
        },
      )
      .finally(() => {
        if (!cancelled) setLoadingProvinces(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setCities([]);
    setCityId('');
    if (!provinceId) return;

    let cancelled = false;
    setLoadingCities(true);
    setError('');
    void read<S['GeoCityPage']>(
      '/api/v1/storefront/geo/provinces/' + encodeURIComponent(provinceId) + '/cities/',
    )
      .then(
        (value) => {
          if (!cancelled) {
            setCities(
              [...value.items].sort((a, b) =>
                a.name.localeCompare(b.name, 'fa', { numeric: true }),
              ),
            );
            if (
              provinceId === initialProvinceId &&
              value.items.some((item) => item.id === initialCityId)
            )
              setCityId(initialCityId);
            else if (provinceId === initialProvinceId && initialCityId)
              setError('لطفاً شهر نشانی ذخیره‌شده را از فهرست به‌روز دوباره انتخاب کنید.');
          }
        },
        () => {
          if (!cancelled) setError('دریافت فهرست شهرها انجام نشد.');
        },
      )
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });

    return () => {
      cancelled = true;
    };
  }, [provinceId, initialProvinceId, initialCityId]);

  const duplicateCityNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const city of cities) counts.set(city.name, (counts.get(city.name) ?? 0) + 1);
    return counts;
  }, [cities]);

  return (
    <>
      <div className="geo-location-field">
        <label className="geo-location-label" htmlFor={provinceSelectId}>
          استان
        </label>
        <div
          className={
            'geo-select-shell' +
            (provinceId ? ' geo-select-shell--selected' : '') +
            (disabled || loadingProvinces ? ' geo-select-shell--disabled' : '')
          }
        >
          <select
            id={provinceSelectId}
            className="geo-select"
            name="provinceId"
            required
            autoComplete="address-level1"
            value={provinceId}
            disabled={disabled || loadingProvinces}
            onChange={(event) => setProvinceId(event.currentTarget.value)}
          >
            <option value="">
              {loadingProvinces ? 'در حال دریافت استان‌ها…' : 'استان را انتخاب کنید'}
            </option>
            {provinces.map((province) => (
              <option key={province.id} value={province.id}>
                {province.name}
              </option>
            ))}
          </select>
          <span className="geo-select-chevron">
            <ChevronDown />
          </span>
        </div>
      </div>

      <div className="geo-location-field">
        <label className="geo-location-label" htmlFor={citySelectId}>
          شهر
        </label>
        <div
          className={
            'geo-select-shell' +
            (cityId ? ' geo-select-shell--selected' : '') +
            (disabled || !provinceId || loadingCities ? ' geo-select-shell--disabled' : '')
          }
        >
          <select
            id={citySelectId}
            className="geo-select"
            name="cityId"
            required
            autoComplete="address-level2"
            value={cityId}
            disabled={disabled || !provinceId || loadingCities}
            onChange={(event) => setCityId(event.currentTarget.value)}
          >
            <option value="">
              {!provinceId
                ? 'ابتدا استان را انتخاب کنید'
                : loadingCities
                  ? 'در حال دریافت شهرها…'
                  : 'شهر را انتخاب کنید'}
            </option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {(duplicateCityNames.get(city.name) ?? 0) > 1
                  ? city.name + ' — شهرستان ' + city.countyName
                  : city.name}
              </option>
            ))}
          </select>
          <span className="geo-select-chevron">
            <ChevronDown />
          </span>
        </div>
        {provinceId && !loadingCities && cities.length > 0 && (
          <span className="geo-location-hint">
            فقط شهرهای استان انتخاب‌شده نمایش داده می‌شوند. نام‌های شماره‌دار عیناً از مرجع شهرها
            هستند؛ گزینه مطابق نشانی خود را انتخاب کنید.
          </span>
        )}
      </div>

      {error && (
        <p className="geo-location-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
