import type { LocationGeocodedAddress } from 'expo-location';
import type { LocationData } from '../types';

function cleanPart(value?: string | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isUsefulDetail(value: string, existing: string[]): boolean {
  if (!value) return false;
  // Skip bare house numbers, postal codes, or raw coordinate strings
  if (/^[\d\s,.-]+$/.test(value)) return false;
  return !existing.some(part => part === value || part.includes(value));
}

export function normalizeLocation(raw: unknown): LocationData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.latitude !== 'number' || typeof obj.longitude !== 'number') return null;
  if (!Number.isFinite(obj.latitude) || !Number.isFinite(obj.longitude)) return null;
  const loc: LocationData = {
    latitude: obj.latitude,
    longitude: obj.longitude,
  };
  if (typeof obj.name === 'string' && obj.name.trim()) loc.name = obj.name.trim();
  if (typeof obj.address === 'string' && obj.address.trim()) loc.address = obj.address.trim();
  if (typeof obj.city === 'string' && obj.city.trim()) loc.city = obj.city.trim();
  if (typeof obj.district === 'string' && obj.district.trim()) loc.district = obj.district.trim();
  return loc;
}

export function formatGeocodedLocation(
  coords: { latitude: number; longitude: number },
  place?: Partial<LocationGeocodedAddress> | null,
): LocationData {
  const result: LocationData = {
    latitude: coords.latitude,
    longitude: coords.longitude,
  };
  if (!place) return result;

  const region = cleanPart(place.region);
  const city = cleanPart(place.city) || region;
  const district = cleanPart(place.district) || cleanPart(place.subregion);
  const street = cleanPart(place.street);
  const streetNumber = cleanPart(place.streetNumber);
  const rawName = cleanPart(place.name);
  const formatted = cleanPart(place.formattedAddress);

  if (city) result.city = city;
  if (district && district !== city) result.district = district;

  const shortParts: string[] = [];
  if (city) shortParts.push(city);
  if (district && !shortParts.some(p => p === district || p.includes(district))) {
    shortParts.push(district);
  }

  const candidateDetail = isUsefulDetail(rawName, shortParts)
    ? rawName
    : isUsefulDetail(street, shortParts)
      ? street
      : '';

  if (candidateDetail) {
    if (shortParts.length >= 2 && `${shortParts.join(' · ')} · ${candidateDetail}`.length > 18) {
      shortParts[shortParts.length - 1] = candidateDetail;
    } else {
      shortParts.push(candidateDetail);
    }
  }

  if (shortParts.length > 0) {
    result.name = shortParts.join(' · ');
  } else if (formatted) {
    result.name = formatted;
  }

  if (formatted) {
    result.address = formatted;
  } else {
    const addrParts: string[] = [];
    for (const part of [region, city, district, street, streetNumber, rawName]) {
      if (part && !addrParts.some(existing => existing === part || existing.includes(part))) {
        addrParts.push(part);
      }
    }
    if (addrParts.length > 0) result.address = addrParts.join(' ');
  }

  return result;
}

export function formatLocationLabel(loc: LocationData): string {
  const name = cleanPart(loc.name);
  if (name) return name;
  const area = [cleanPart(loc.city), cleanPart(loc.district)].filter(Boolean).join(' · ');
  if (area) return area;
  const address = cleanPart(loc.address);
  if (address) return address;
  return '已添加位置';
}

export function formatLocationDetail(loc: LocationData): { title: string; message: string } {
  const title = formatLocationLabel(loc);
  const address = cleanPart(loc.address);
  const message = address && address !== title
    ? `${address}\n\n在地图应用中查看这条记录的位置？`
    : '在地图应用中查看这条记录的位置？';
  return { title, message };
}

export function buildMapUrl(loc: LocationData, platform = 'android'): string {
  const label = cleanPart(loc.name) || cleanPart(loc.address);
  if (platform === 'ios') {
    return label
      ? `maps:?ll=${loc.latitude},${loc.longitude}&q=${encodeURIComponent(label)}`
      : `maps:?q=${loc.latitude},${loc.longitude}`;
  }
  return label
    ? `geo:${loc.latitude},${loc.longitude}?q=${loc.latitude},${loc.longitude}(${encodeURIComponent(label)})`
    : `geo:${loc.latitude},${loc.longitude}`;
}
