import type { SettingsShown } from '@credo/shared';
import type { TFunction } from 'i18next';
import {
  type CompanyGroupId,
  DELETE_ROW,
  namesOn,
  OPERATOR_ROWS,
  ROOT_ROW,
  STAFF_ROW,
} from './companyGroups';
import { GROUPS } from './settingsGroups';

/** Every page of a company's settings, in the order the routes are made. */
export const COMPANY_PAGES: readonly CompanyGroupId[] = [
  ROOT_ROW.id,
  ...GROUPS.map((group) => group.operator),
  STAFF_ROW.id,
  ...OPERATOR_ROWS.map((row) => row.id),
  DELETE_ROW.id,
];

/** The sections of the company's Settings its root may set, each with the word that names it, in the order of `GROUPS`. */
export const SHOWN_WORDS = GROUPS.map(
  (group) => [group.id, `settings.group.${group.id}.name`] as const,
);

/** Up to this many sections the root may set are named after the count. */
const NAMED_UP_TO = 2;

/** What the root may set: how many of the sections, then their names while they are few ("1/10 · Thương hiệu"), and the count alone from three. */
export const shownLine = (shown: SettingsShown, t: TFunction): string => {
  const on = GROUPS.filter((group) => shown[group.id]);
  const count = t('operator.shownCount', { on: on.length, all: GROUPS.length });
  return on.length === 0 || on.length > NAMED_UP_TO
    ? count
    : `${count} · ${namesOn(on.map((group) => t(`settings.group.${group.id}.name`)))}`;
};

/** Whether "Root" marks a section: the company's root may set it, and not all eleven are set (with all eleven set the tag would say nothing, and the count says it). */
export const rootTagged = (shown: SettingsShown, id: keyof SettingsShown): boolean =>
  shown[id] && !GROUPS.every((group) => shown[group.id]);
