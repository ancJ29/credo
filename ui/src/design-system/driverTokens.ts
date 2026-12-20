import type { CSSProperties } from 'react';
import { flowTone } from './tokens';

/** The colours of the driver's phone (the delivery notes memo, section 4): dark ink on white, a strong outline, the late red, the warning amber and the banners. Written once here; the driver's two pages and their stylesheets read them as variables (`driverVars`). */
const DRIVER = {
  white: '#ffffff',
  line: '#e3e7ec',
  ink: '#0f1620',
  soft: '#2a323d',
  outline: '#1d3350',
  ground: '#f1f3f6',
  segments: '#dfe3e9',
  card: '#c9d1da',
  filterEdge: '#8a93a0',
  lateInk: '#8a0013',
  lateEdge: '#c8393a',
  warnBg: '#feedda',
  warnEdge: '#a06604',
  mapBg: '#e4ebf3',
  barPlain: '#e3e7ec',
  doneBanner: '#00733a',
  cancelBanner: '#b32228',
} as const;

/** The driver's colours as the CSS variables the two pages' stylesheets use, set on each page's own root; `press` is a bottom-bar press's own ground, where the company gave its act a colour. */
export const driverVars = (press?: string): CSSProperties =>
  ({
    '--d-white': DRIVER.white,
    '--d-line': DRIVER.line,
    '--d-ink': DRIVER.ink,
    '--d-soft': DRIVER.soft,
    '--d-outline': DRIVER.outline,
    '--d-ground': DRIVER.ground,
    '--d-segments': DRIVER.segments,
    '--d-card': DRIVER.card,
    '--d-filter-edge': DRIVER.filterEdge,
    '--d-late-ink': DRIVER.lateInk,
    '--d-late-edge': DRIVER.lateEdge,
    '--d-warn-bg': DRIVER.warnBg,
    '--d-warn-edge': DRIVER.warnEdge,
    '--d-map-bg': DRIVER.mapBg,
    '--d-bar-plain': DRIVER.barPlain,
    '--d-done': DRIVER.doneBanner,
    '--d-cancelled': DRIVER.cancelBanner,
    '--d-brand': 'var(--mantine-color-brand-filled)',
    '--d-success': flowTone('success')?.solid,
    '--d-danger': flowTone('danger')?.solid,
    '--press-bg': press,
  }) as CSSProperties;

/** The map a driver is sent to: the customer's own link where there is one, else a Google Maps search for the address; none where there is no address. */
export const mapTarget = (url: string, address: string) =>
  url !== ''
    ? url
    : address.trim() === ''
      ? ''
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
