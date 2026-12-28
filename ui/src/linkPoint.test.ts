import { describe, expect, it } from 'vitest';
import { linkOfNumbers, pointInLink } from './linkPoint';

const POINT = { lat: 10.8668, lng: 106.6798 };

describe('the point a pasted link holds', () => {
  it('is read from each form a Google Maps link has', () => {
    for (const link of [
      'https://www.google.com/maps/@10.8668,106.6798,17z',
      'https://maps.google.com/?q=10.8668,106.6798',
      'https://maps.google.com/?q=loc:10.8668,+106.6798',
      'https://www.google.com/maps/search/?api=1&query=10.8668%2C106.6798',
      'https://maps.google.com/maps?ll=10.8668,106.6798&z=16',
      'https://www.google.com/maps/place/X/@10.9,106.7,15z/data=!8m2!3d10.8668!4d106.6798',
    ])
      expect(pointInLink(link), link).toEqual(POINT);
  });

  it('is none for a short link, one with words alone, one outside Vietnam or no Google link', () => {
    for (const link of [
      'https://maps.app.goo.gl/abc',
      'https://maps.google.com/?q=Quan+12',
      'https://maps.google.com/?q=35.68,139.76',
      'https://example.com/@10.8668,106.6798',
      '',
    ])
      expect(pointInLink(link), link).toBeUndefined();
  });

  it('is made a link from two numbers copied off a map', () => {
    for (const text of [
      '10.8668, 106.6798',
      '10.8668 106.6798',
      '10.8668°N, 106.6798°E',
      '(10.8668; 106.6798)',
    ])
      expect(linkOfNumbers(text), text).toBe('https://maps.google.com/?q=10.8668,106.6798');
    for (const text of ['12, 14', '10.8668', 'abc', '10,8668 106,6798'])
      expect(linkOfNumbers(text), text).toBeUndefined();
  });
});
