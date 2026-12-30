import { type SettingsShown, type TenantConfig } from './config';
import { sameValue } from './equal';
import { type CustomField, type StaffSwitches } from './fields';
import { DEFAULT_LINE, flowOfLine, type Line } from './line';
import {
  type FilePresses,
  mergeStaff,
  pressesProblems,
  readSettingsFile,
  SETTINGS_FILE_MAX_BYTES,
  type SettingsFileProblem,
} from './settingsFile';
import { type SignInMethods } from './sign-in-methods';
import { baseSetup, type SaveStaffSetupRequest } from './staff';

/** What a new company takes from a group's settings file. Not the settings that are the source company's own
 * (its name, its other texts, its mark's letters, its shop's place, the phone printed on its paper slip or the one its customers call), not
 * the pictures and no person. A part the file does not
 * hold is left out, and the company starts as one made without a file does. */
export type CompanyFile = {
  settings: Partial<TenantConfig>;
  shown: Partial<SettingsShown>;
  signInMethods?: SignInMethods;
  staffSwitches?: StaffSwitches;
  /** The departments and positions (with no id: they are minted where the company is made), the own
   * fields and the numbering. */
  staff: SaveStaffSetupRequest['setup'];
  customerFields?: CustomField[];
  productFields?: CustomField[];
  orderFields?: CustomField[];
  deliveryFields?: CustomField[];
  /** Absent where the file holds credo's default, which the company then stays on. */
  line?: Line;
  presses?: FilePresses;
};

export type CompanyFileRead =
  | { kind: 'read'; company: CompanyFile }
  | { kind: 'refused'; problems: (SettingsFileProblem | { kind: 'tooBig' })[] };

/** A settings file read for a company that is yet to be made, by the page that adds it and by the back end
 * alike: what the company takes from it, or everything that keeps it out. */
export function readCompanyFile(text: string): CompanyFileRead {
  if (new TextEncoder().encode(text).length > SETTINGS_FILE_MAX_BYTES) {
    return { kind: 'refused', problems: [{ kind: 'tooBig' }] };
  }
  const read = readSettingsFile(text);
  if (read.kind === 'refused') return read;
  const { parts } = read;
  const {
    name: _name,
    formattedName: _formattedName,
    description: _description,
    markLetters: _markLetters,
    shopPlace: _shopPlace,
    deliverySlip,
    customerTracking,
    ...settings
  } = parts.settings ?? ({} as Partial<TenantConfig>);
  const { setup } = mergeStaff(parts, baseSetup());
  const problems = pressesProblems(parts.presses, {
    stored: {},
    departments: setup.departments,
    flow: flowOfLine(parts.line ?? DEFAULT_LINE),
  });
  if (problems.length > 0) return { kind: 'refused', problems };
  const { shown, signInMethods, staffSwitches, customerFields, productFields, line, presses } =
    parts;
  const { orderFields, deliveryFields } = parts;
  return {
    kind: 'read',
    company: {
      // whether slips are printed is a rule of the trade; a slip with no phone draws no phone line
      settings: {
        ...settings,
        ...(deliverySlip ? { deliverySlip: { on: deliverySlip.on } } : {}),
        ...(customerTracking ? { customerTracking: { on: customerTracking.on } } : {}),
      },
      shown: shown ?? {},
      staff: setup,
      ...(signInMethods ? { signInMethods } : {}),
      ...(staffSwitches ? { staffSwitches } : {}),
      ...(customerFields ? { customerFields } : {}),
      ...(productFields ? { productFields } : {}),
      ...(orderFields ? { orderFields } : {}),
      ...(deliveryFields ? { deliveryFields } : {}),
      ...(line && !sameValue(line, DEFAULT_LINE) ? { line } : {}),
      ...(presses ? { presses } : {}),
    },
  };
}
