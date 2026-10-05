'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { components } from '@daromarket/api-client';

type S = components['schemas'];

function normalized(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('fa-IR')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ');
}

async function read<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
}

export function GeoLocationFields({ disabled = false }: { disabled?: boolean }) {
  const citySelectId = useId();
  const [provinces, setProvinces] = useState<S['GeoProvinceView'][]>([]);
  const [cities, setCities] = useState<S['GeoCityView'][]>([]);
  const [provinceId, setProvinceId] = useState('');
  const [cityId, setCityId] = useState('');
  const [query, setQuery] = useState('');
  const [loadingProvinces, setLoadingProvinces] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void read<S['GeoProvincePage']>('/api/v1/storefront/geo/provinces')
      .then(
        (value) => {
          if (!cancelled) setProvinces(value.items);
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
    setQuery('');
    if (!provinceId) return;
    let cancelled = false;
    setLoadingCities(true);
    setError('');
    void read<S['GeoCityPage']>(
      '/api/v1/storefront/geo/provinces/' + encodeURIComponent(provinceId) + '/cities',
    )
      .then(
        (value) => {
          if (!cancelled) setCities(value.items);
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
  }, [provinceId]);

  const duplicates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const city of cities) counts.set(city.name, (counts.get(city.name) ?? 0) + 1);
    return counts;
  }, [cities]);

  const filtered = useMemo(() => {
    const term = normalized(query);
    if (!term) return cities;
    return cities.filter((city) => normalized(city.name + ' ' + city.countyName).includes(term));
  }, [cities, query]);

  const visible = useMemo(() => {
    if (!cityId || filtered.some((city) => city.id === cityId)) return filtered;
    const selected = cities.find((city) => city.id === cityId);
    return selected ? [selected, ...filtered] : filtered;
  }, [cities, cityId, filtered]);

  return (
    <>
      <label>
        استان
        <select
          name="provinceId"
          required
          autoComplete="address-level1"
          value={provinceId}
          disabled={disabled || loadingProvinces}
          onChange={(event) => setProvinceId(event.currentTarget.value)}
        >
          <option value="">{loadingProvinces ? 'در حال دریافت استان‌ها…' : 'انتخاب استان'}</option>
          {provinces.map((province) => (
            <option key={province.id} value={province.id}>
              {province.name}
            </option>
          ))}
        </select>
      </label>

      <div className="geo-city-field">
        <label htmlFor={citySelectId}>شهر</label>
        <input
          className="geo-city-search"
          type="search"
          value={query}
          disabled={disabled || !provinceId || loadingCities}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder={provinceId ? 'جست‌وجوی شهر' : 'ابتدا استان را انتخاب کنید'}
          aria-label="جست‌وجوی شهر"
        />
        <select
          id={citySelectId}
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
                : visible.length
                  ? 'انتخاب شهر'
                  : 'شهری با این جست‌وجو پیدا نشد'}
          </option>
          {visible.map((city) => (
            <option key={city.id} value={city.id}>
              {duplicates.get(city.name)! > 1
                ? city.name + ' — شهرستان ' + city.countyName
                : city.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="geo-location-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
