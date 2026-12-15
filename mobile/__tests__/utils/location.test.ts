import {
  buildMapUrl,
  formatGeocodedLocation,
  formatLocationDetail,
  formatLocationLabel,
  normalizeLocation,
} from '../../src/utils/location';

describe('location utils', () => {
  it('normalizes legacy and rich location objects safely', () => {
    expect(normalizeLocation(null)).toBeNull();
    expect(normalizeLocation({ latitude: 'bad', longitude: 120 })).toBeNull();
    expect(normalizeLocation({ latitude: 30.25, longitude: 120.16 })).toEqual({
      latitude: 30.25,
      longitude: 120.16,
    });
    expect(
      normalizeLocation({
        latitude: 30.25,
        longitude: 120.16,
        name: '  西湖边  ',
        address: '杭州市西湖区',
        city: '杭州市',
        district: '西湖区',
      }),
    ).toEqual({
      latitude: 30.25,
      longitude: 120.16,
      name: '西湖边',
      address: '杭州市西湖区',
      city: '杭州市',
      district: '西湖区',
    });
  });

  it('formats geocoded address without duplicating municipality names', () => {
    const loc = formatGeocodedLocation(
      { latitude: 31.23, longitude: 121.47 },
      {
        region: '上海市',
        city: '上海市',
        district: '静安区',
        street: '南京西路',
        name: '静安寺',
      },
    );
    expect(loc.city).toBe('上海市');
    expect(loc.district).toBe('静安区');
    expect(loc.name).toBe('上海市 · 静安区 · 静安寺');
    expect(loc.address).toContain('上海市');
    expect(loc.address).toContain('静安区');
  });

  it('ignores bare house numbers when building short label', () => {
    const loc = formatGeocodedLocation(
      { latitude: 30.25, longitude: 120.16 },
      {
        city: '杭州市',
        district: '西湖区',
        name: '128',
        street: '北山街',
      },
    );
    expect(loc.name).toBe('杭州市 · 西湖区 · 北山街');
  });

  it('falls back to friendly label instead of raw coordinates', () => {
    const legacy = { latitude: 30.25, longitude: 120.16 };
    expect(formatLocationLabel(legacy)).toBe('已添加位置');
    expect(formatLocationDetail(legacy)).toEqual({
      title: '已添加位置',
      message: '在地图应用中查看这条记录的位置？',
    });
  });

  it('includes readable address in detail and label in map URLs', () => {
    const loc = {
      latitude: 30.25,
      longitude: 120.16,
      name: '西湖边',
      address: '浙江省杭州市西湖区北山街',
    };
    expect(formatLocationDetail(loc)).toEqual({
      title: '西湖边',
      message: '浙江省杭州市西湖区北山街\n\n在地图应用中查看这条记录的位置？',
    });
    expect(buildMapUrl(loc, 'ios')).toBe(
      `maps:?ll=30.25,120.16&q=${encodeURIComponent('西湖边')}`,
    );
    expect(buildMapUrl(loc, 'android')).toBe(
      `geo:30.25,120.16?q=30.25,120.16(${encodeURIComponent('西湖边')})`,
    );
  });
});
