import { describe, expect, it } from 'vitest';
import { addressAsked } from './addressAsked';

const asked = (address: string) => addressAsked(address)!;

describe('what is asked of the map for a typed address', () => {
  it('asks the street and today’s province, then the district, then the whole', () => {
    expect(asked('327A Hà Huy Giáp, Quận 12, TP. Hồ Chí Minh')).toEqual({
      number: '327A',
      street: '327A Hà Huy Giáp, Thành phố Hồ Chí Minh',
      area: 'Quận 12, Thành phố Hồ Chí Minh',
      whole: '327A Hà Huy Giáp, Quận 12, Thành phố Hồ Chí Minh',
    });
    expect(asked('272 Huỳnh Văn Lũy, Phú Lợi, Thủ Dầu Một, Bình Dương')).toEqual({
      number: '272',
      street: '272 Huỳnh Văn Lũy, Thành phố Hồ Chí Minh',
      area: 'Phú Lợi, Thành phố Hồ Chí Minh',
      whole: '272 Huỳnh Văn Lũy, Phú Lợi, Thủ Dầu Một, Bình Dương',
    });
  });

  it('writes the short forms out, with or without commas', () => {
    for (const written of [
      '77 Lê Văn Khương Q12 TPHCM',
      '77 Lê Văn Khương, Q.12, TP.HCM',
      '77 lê văn khương, q 12, hcm',
      '77 Lê Văn Khương, Quận 12, SG',
    ])
      expect(asked(written).area?.toLowerCase()).toBe('quận 12, thành phố hồ chí minh');
    expect(asked('5 đ. Lê Lợi, P.12, H. Củ Chi, KP3, TX. Bến Cát, P. Tân Định').whole).toBe(
      '5 Đường Lê Lợi, Phường 12, Huyện Củ Chi, Khu phố 3, Thị xã Bến Cát, Phường Tân Định',
    );
  });

  it('renames a province merged into another, and none inside a street’s name', () => {
    expect(asked('30 Đại lộ Bình Dương').street).toBe('30 Đại lộ Bình Dương');
    expect(asked('30 Đại lộ Bình Dương, Bình Dương').street).toBe(
      '30 Đại lộ Bình Dương, Thành phố Hồ Chí Minh',
    );
    expect(asked('1 Lê Lợi, Tỉnh Kon Tum').street).toBe('1 Lê Lợi, Quảng Ngãi');
    expect(asked('1 Lê Lợi, Bà Rịa-Vũng Tàu').street).toBe('1 Lê Lợi, Thành phố Hồ Chí Minh');
    expect(asked('1 Lê Lợi, Hoà Bình').street).toBe('1 Lê Lợi, Phú Thọ');
    expect(asked('1 Lê Lợi, Phường Phú Lợi Bình Dương')).toMatchObject({
      street: '1 Lê Lợi, Thành phố Hồ Chí Minh',
      area: 'Phường Phú Lợi, Thành phố Hồ Chí Minh',
    });
    expect(asked('1 Lê Lợi, Huyện Châu Thành Tỉnh Long An').area).toBe(
      'Huyện Châu Thành, Tây Ninh',
    );
  });

  it('keeps a town that bears its province’s name as the area', () => {
    expect(asked('1 Lê Lợi, Thành phố Bến Tre')).toMatchObject({
      street: '1 Lê Lợi, Vĩnh Long',
      area: 'Thành phố Bến Tre, Vĩnh Long',
    });
  });

  it('asks a town it knows no province of, and leaves a ward out of the first question', () => {
    expect(asked('204 Hai Bà Trưng, Buôn Ma Thuột')).toMatchObject({
      street: '204 Hai Bà Trưng, Buôn Ma Thuột',
      area: 'Buôn Ma Thuột',
    });
    expect(asked('204 Hai Bà Trưng, Thành phố Buôn Ma Thuột').street).toBe(
      '204 Hai Bà Trưng, Buôn Ma Thuột',
    );
    expect(asked('1 Lê Lợi, Quận 1')).toMatchObject({ street: '1 Lê Lợi', area: 'Quận 1' });
    expect(asked('1 Lê Lợi, Phường 5')).toMatchObject({ street: '1 Lê Lợi', area: undefined });
  });

  it('sends nothing before the street, no phone and no words in brackets', () => {
    const address =
      'Nhà xe Kim Long, Bến xe An Sương, 16 Lê Quang Đạo (Quốc lộ 22), Bà Điểm, Hóc Môn (gửi đi Buôn Ma Thuột), SĐT: 0908 500 001, Việt Nam';
    expect(asked(address)).toEqual({
      number: '16',
      street: '16 Lê Quang Đạo, Hóc Môn',
      area: 'Bà Điểm',
      whole: '16 Lê Quang Đạo, Bà Điểm, Hóc Môn',
    });
    expect(asked('Cô Ba 0908.500.001, Đường Lê Lợi, Gò Vấp').whole).toBe('Đường Lê Lợi, Gò Vấp');
  });

  it('reads the house number, and none where there is none', () => {
    expect(asked('Số 12/5 Lê Lợi').number).toBe('12/5');
    expect(asked('327A, Hà Huy Giáp').street).toBe('327A Hà Huy Giáp');
    expect(asked('Hẻm 51 Lê Văn Khương').number).toBeUndefined();
    expect(asked('Chợ Bà Chiểu, Bình Thạnh')).toMatchObject({
      number: undefined,
      street: 'Chợ Bà Chiểu, Bình Thạnh',
    });
  });

  it('asks nothing of an address that holds nothing to ask', () => {
    expect(addressAsked('  (gọi trước), 0908500001 ')).toBeUndefined();
  });
});
