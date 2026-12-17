import { PERMISSIONS } from '@credo/shared';
import { createI18n } from '../src/i18n';
import { rightsBoxes } from '../src/permissionLabels';

/** The permission editor's boxes, read from the catalogue. */
export const RIGHTS_BOXES = rightsBoxes(createI18n('en').getFixedT('en'));

/** How many ticks the editor draws: every right, and the tick before each box of more than one right. */
export const RIGHT_TICKS =
  PERMISSIONS.length +
  RIGHTS_BOXES.filter((one) => one.first.length + one.second.length > 1).length;
