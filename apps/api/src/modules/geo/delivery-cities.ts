type City = {
  id: string;
  province_id: string;
  county_id: string;
  district_id: string;
  name_fa: string;
};
const normalize = (value: string) =>
  value
    .normalize('NFKC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[\s\u200c\u200f]/g, '');

/** Delivery selector projection only. Preserve raw rows and legacy foreign keys.
 * Upstream classifies numbered zones by a unique unnumbered city in the same
 * province, county AND district: sajaddp/list-of-cities-in-Iran, urban-zones.
 * Ambiguous matches and standalone numeric names remain selectable.
 */
export function deliveryCities<T extends City>(cities: readonly T[]): T[] {
  const normalized = cities.map((city) => ({ city, name: normalize(city.name_fa) }));
  return normalized
    .filter(({ city, name }) => {
      if (!/[0-9۰-۹٠-٩]+$/.test(name)) return true;
      const base = name.replace(/[0-9۰-۹٠-٩]+$/, '');
      const candidates = normalized.filter(
        (candidate) =>
          candidate.name === base &&
          candidate.city.province_id === city.province_id &&
          candidate.city.county_id === city.county_id &&
          candidate.city.district_id === city.district_id,
      );
      return candidates.length !== 1;
    })
    .map(({ city }) => city);
}
