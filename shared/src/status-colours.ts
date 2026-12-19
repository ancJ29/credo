import type { FlowColour, FlowIcon } from './flow-config';

/** The five fixed values of one colour name, and its Vietnamese and English names: `tint` (a badge's ground), `border` (a badge's edge), `text` (a badge's words and icon, and the words of a plain-ground button), `solid` (a filled button's ground and an outline button's words and edge), `hover` (a filled button's ground pressed). Contrast checked WCAG AA by the design agent's memo (2026-12-19). */
export type StatusColour = {
  tint: string;
  border: string;
  text: string;
  solid: string;
  hover: string;
  label: { vi: string; en: string };
};

/**
 * The thirteen colour names a status may take and what each is drawn in, everywhere a status shows (its badge, its
 * filled and its outline button, the picker). Fixed values: never made from the company's main colour or from the
 * theme's colours. The one table; every part reads it through `colourValues` (never a copy).
 */
export const STATUS_COLOURS: Record<FlowColour, StatusColour> = {
  info: {
    tint: '#e7f1ff',
    border: '#b8d7fe',
    text: '#00468c',
    solid: '#2474cf',
    hover: '#0961bb',
    label: { vi: 'Xanh dương', en: 'Blue' },
  },
  success: {
    tint: '#dcf9e1',
    border: '#afe4b9',
    text: '#025725',
    solid: '#00873c',
    hover: '#047333',
    label: { vi: 'Xanh lá', en: 'Green' },
  },
  warning: {
    tint: '#feedda',
    border: '#f7cc9b',
    text: '#643e03',
    solid: '#a06604',
    hover: '#8a5601',
    label: { vi: 'Hổ phách', en: 'Amber' },
  },
  danger: {
    tint: '#feebe9',
    border: '#fec4be',
    text: '#8a0013',
    solid: '#c8393a',
    hover: '#b32228',
    label: { vi: 'Đỏ', en: 'Red' },
  },
  'hue-1': {
    tint: '#ebf1f8',
    border: '#cfd5dc',
    text: '#414851',
    solid: '#6d7580',
    hover: '#5c646f',
    label: { vi: 'Xám đá', en: 'Slate' },
  },
  'hue-2': {
    tint: '#edefff',
    border: '#cbd0fe',
    text: '#3c3892',
    solid: '#6565cf',
    hover: '#5552bb',
    label: { vi: 'Chàm', en: 'Indigo' },
  },
  'hue-3': {
    tint: '#f6ecfe',
    border: '#e4c6fc',
    text: '#5f2980',
    solid: '#9154b9',
    hover: '#7f42a6',
    label: { vi: 'Tím', en: 'Purple' },
  },
  'hue-4': {
    tint: '#feeaf2',
    border: '#febfdc',
    text: '#7b1852',
    solid: '#b54481',
    hover: '#a13170',
    label: { vi: 'Hồng', en: 'Pink' },
  },
  'hue-5': {
    tint: '#d0fbf4',
    border: '#96e6db',
    text: '#01544d',
    solid: '#058379',
    hover: '#017067',
    label: { vi: 'Xanh ngọc', en: 'Teal' },
  },
  'hue-6': {
    tint: '#daf6ff',
    border: '#97e1f9',
    text: '#025062',
    solid: '#017e9a',
    hover: '#056b83',
    label: { vi: 'Xanh lơ', en: 'Cyan' },
  },
  'hue-7': {
    tint: '#e9f6d5',
    border: '#c8dea4',
    text: '#3b5001',
    solid: '#5f7e01',
    hover: '#516b03',
    label: { vi: 'Xanh rêu', en: 'Moss' },
  },
  'hue-8': {
    tint: '#feece1',
    border: '#f9c9a9',
    text: '#623e25',
    solid: '#95694c',
    hover: '#82583b',
    label: { vi: 'Nâu', en: 'Brown' },
  },
  'hue-9': {
    tint: '#f9f1cf',
    border: '#e4d498',
    text: '#564700',
    solid: '#8a7304',
    hover: '#766202',
    label: { vi: 'Vàng đất', en: 'Ochre' },
  },
};

/** A colour's values by its name; none where the name is not one of the thirteen (a stored name an older or newer release made, or an inherited one such as `constructor`). */
export const colourValues = (name: string): StatusColour | undefined =>
  Object.hasOwn(STATUS_COLOURS, name) ? STATUS_COLOURS[name as FlowColour] : undefined;

/** The colour and icon of each stage's own status (and of a delivery's), read where a company listed none: the memo's defaults. */
export const STAGE_LOOKS: Record<string, { colour: FlowColour; icon: FlowIcon }> = {
  draft: { colour: 'hue-1', icon: 'pencil' },
  confirmed: { colour: 'info', icon: 'file-plus' },
  fulfilled: { colour: 'success', icon: 'package-export' },
  cancelled: { colour: 'danger', icon: 'circle-x' },
  waiting: { colour: 'hue-9', icon: 'clock' },
  delivered: { colour: 'success', icon: 'package-export' },
};
