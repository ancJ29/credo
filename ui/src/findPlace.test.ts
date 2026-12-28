import { describe, expect, it } from 'vitest';
import { findPlaceBy } from './findPlace';
import type { Ask } from './lookups';

const SHOP = { lat: 10.87, lng: 106.66 };

/** An answer of the map's, `north` metres north of the shop. */
const hit = (name: string, north: number, number?: string, rank = number ? 30 : 26) => ({
  lat: String(SHOP.lat + north / 111_320),
  lon: String(SHOP.lng),
  display_name: `${name}, 71000, Việt Nam`,
  category: rank === 26 ? 'highway' : rank < 26 ? 'boundary' : 'place',
  place_rank: rank,
  address: number ? { house_number: number } : {},
});

/** A lookup over stand-in answers, by the words asked; the words asked are kept in order. */
function standIn(answers: Record<string, unknown>) {
  const sent: string[] = [];
  const ask: Ask = (_key, url, read) => {
    const words = new URL(url).searchParams.get('q')!;
    sent.push(words);
    const answer = words in answers ? answers[words] : [];
    return Promise.resolve(answer === null ? null : read(answer));
  };
  return { sent, find: (address: string) => findPlaceBy(ask)(address, SHOP, 'vi') };
}

const HCM = 'Thành phố Hồ Chí Minh';

describe('the place of a written address', () => {
  it('is the door where the answer holds the very number typed, at the first question', async () => {
    const map = standIn({ [`327A Hà Huy Giáp, ${HCM}`]: [hit('327A, Hà Huy Giáp', 0, '327a')] });
    expect(await map.find('327A Hà Huy Giáp, Quận 12, TP. Hồ Chí Minh')).toEqual({
      point: SHOP,
      words: '327A, Hà Huy Giáp',
      at: 'door',
    });
    // the map does not know the district: the door stands
    expect(map.sent).toEqual([`327A Hà Huy Giáp, ${HCM}`, `Quận 12, ${HCM}`]);
  });

  it('takes a door of the first answer near the district typed, and none far from it', async () => {
    const written = '15 Lê Lợi, Thuận An, Bình Dương';
    const district = { [`Thuận An, ${HCM}`]: [hit('Thuận An', 0, undefined, 14)] };
    const inside = standIn({ ...district, [`15 Lê Lợi, ${HCM}`]: [hit('in', 9000, '15')] });
    expect(await inside.find(written)).toMatchObject({ words: 'in', at: 'door' });
    expect(inside.sent).toHaveLength(2);
    const far = { ...district, [`15 Lê Lợi, ${HCM}`]: [hit('old city', 15_000, '15')] };
    const outside = standIn(far);
    expect(await outside.find(written)).toMatchObject({ words: 'Thuận An', at: 'area' });
    expect(outside.sent).toEqual([`15 Lê Lợi, ${HCM}`, `Thuận An, ${HCM}`, written]);
    // the whole address still gives the door, or the street near the district
    const door = standIn({ ...far, [written]: [hit('right', 500, '15')] });
    expect(await door.find(written)).toMatchObject({ words: 'right', at: 'door' });
    const street = standIn({ ...far, [written]: [hit('Lê Lợi', 500)] });
    expect(await street.find(written)).toMatchObject({ words: 'Lê Lợi', at: 'street' });
  });

  it('is the street where no answer holds the number', async () => {
    const map = standIn({ [`77 Lê Văn Khương, ${HCM}`]: [hit('Lê Văn Khương', 100)] });
    expect((await map.find('77 Lê Văn Khương, TPHCM'))?.at).toBe('street');
    // "30/13" is not number 30
    const other = standIn({ [`30 Đại lộ Bình Dương, ${HCM}`]: [hit('30/13', 0, '30/13')] });
    expect((await other.find('30 Đại lộ Bình Dương, Bình Dương'))?.at).toBe('street');
  });

  it('takes the door the whole address gives, in at most three calls', async () => {
    const whole = '272 Huỳnh Văn Lũy, Phú Lợi, Thủ Dầu Một, Bình Dương';
    const map = standIn({
      [`272 Huỳnh Văn Lũy, ${HCM}`]: [hit('Huỳnh Văn Lũy', 900)],
      [`Phú Lợi, ${HCM}`]: [hit('Phú Lợi', 0, undefined, 18)],
      [whole]: [hit('272, Huỳnh Văn Lũy', 500, '272')],
    });
    expect(await map.find(whole)).toMatchObject({ words: '272, Huỳnh Văn Lũy', at: 'door' });
    expect(map.sent).toEqual([`272 Huỳnh Văn Lũy, ${HCM}`, `Phú Lợi, ${HCM}`, whole]);
  });

  it('chooses among doors far apart the one nearest the district, none beyond 10 km', async () => {
    const answers = {
      [`100 Gia Long, ${HCM}`]: [hit('far', 30_000, '100'), hit('near', 2000, '100')],
      [`Lái Thiêu, ${HCM}`]: [hit('Lái Thiêu', 0, undefined, 18)],
    };
    const map = standIn(answers);
    expect(await map.find('100 Gia Long, Lái Thiêu, Bình Dương')).toMatchObject({
      words: 'near',
      at: 'door',
    });
    expect(map.sent).toHaveLength(2);
    // no district to choose by: one of several doors is not sure
    expect((await standIn(answers).find('100 Gia Long, Bình Dương'))?.at).toBe('street');
    const away = standIn({
      ...answers,
      [`100 Gia Long, ${HCM}`]: [hit('far', 30_000, '100'), hit('farther', 50_000, '100')],
    });
    // both beyond 10 km of the district: the district alone
    expect((await away.find('100 Gia Long, Lái Thiêu, Bình Dương'))?.at).toBe('area');
  });

  it('takes doors standing together as one', async () => {
    const map = standIn({ '5 Lê Lợi': [hit('a', 0, '5'), hit('b', 500, '5')] });
    expect(await map.find('5 Lê Lợi')).toMatchObject({ words: 'a', at: 'door' });
  });

  it('chooses by the district among the doors the whole address gives too', async () => {
    const whole = '3 Gia Long, Lái Thiêu, Bình Dương';
    const map = standIn({
      [`Lái Thiêu, ${HCM}`]: [hit('Lái Thiêu', 0, undefined, 18)],
      [whole]: [hit('north', 3000, '3'), hit('nearer', -1500, '3')],
    });
    expect(await map.find(whole)).toMatchObject({ words: 'nearer', at: 'door' });
  });

  it('reads an answer with no words of its own', async () => {
    const map = standIn({ '1 Lê Lợi': [{ lat: '10.8', lon: '106.6', place_rank: 30 }] });
    expect(await map.find('1 Lê Lợi')).toEqual({
      point: { lat: 10.8, lng: 106.6 },
      words: '',
      at: 'street',
    });
  });

  it('gives the area where nothing else is found, and none where nothing is', async () => {
    const district = standIn({
      [`Quận 12, ${HCM}`]: [hit('Quận 12', 0, undefined, 14)],
    });
    expect((await district.find('Quận 12, TPHCM'))?.at).toBe('area');
    expect((await district.find('9 Phố Không Có, Quận 12, TPHCM'))?.at).toBe('area');
    expect(await standIn({}).find('9 Phố Không Có')).toBeNull();
    expect(await standIn({}).find(' ')).toBeNull();
  });

  it('asks no more once a call failed', async () => {
    const map = standIn({ [`1 Lê Lợi, ${HCM}`]: null });
    expect(await map.find('1 Lê Lợi, Quận 1, TPHCM')).toBeNull();
    expect(map.sent).toHaveLength(1);
  });

  it('keeps what it has where a later call failed', async () => {
    const map = standIn({
      [`1 Lê Lợi, ${HCM}`]: [hit('Lê Lợi', 0)],
      [`Lái Thiêu, ${HCM}`]: null,
      '1 Lê Lợi, Lái Thiêu, Bình Dương': null,
    });
    expect((await map.find('1 Lê Lợi, Lái Thiêu, Bình Dương'))?.at).toBe('street');
    expect(map.sent).toHaveLength(3);
  });

  it('reads an answer that is no list, or holds no point, as nothing', async () => {
    const map = standIn({ '1 Lê Lợi': { error: 'no' }, '2 Lê Lợi': [{ lat: '', lon: '1' }, 3] });
    expect(await map.find('1 Lê Lợi')).toBeNull();
    expect(await map.find('2 Lê Lợi')).toBeNull();
  });

  it('asks with no preference where the shop has no place', async () => {
    let url = '';
    const ask: Ask = (_key, asked) => {
      url = asked;
      return Promise.resolve(null);
    };
    await findPlaceBy(ask)('1 Lê Lợi', undefined, 'en');
    expect(url).toContain('addressdetails=1&limit=5&countrycodes=vn&accept-language=en&q=');
    expect(url).not.toContain('viewbox');
  });
});
