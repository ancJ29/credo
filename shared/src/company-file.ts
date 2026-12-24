import { type SettingsShown, type TenantConfig } from './config';
import { sameValue } from './equal';
import { type CustomField, type StaffSwitches } from './fields';
import { checkFlow, type FlowConfig } from './flow-config';
import { FLOW_KINDS } from './kinds';
import { DEFAULT_FLOW } from './orders-flow';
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
 * (its name, its other texts, its mark's letters), not the pictures and no person. A part the file does not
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
  /** Absent where the file holds credo's default, which the company then stays on. */
  flow?: FlowConfig;
  presses?: FilePresses;
};

export type CompanyFileRead =
  | { kind: 'read'; company: CompanyFile }
  | { kind: 'refused'; problems: (SettingsFileProblem | { kind: 'tooBig' })[] };

const isDefault = (flow: FlowConfig) => {
  const checked = checkFlow(FLOW_KINDS, DEFAULT_FLOW);
  return 'flow' in checked && sameValue(checked.flow, flow);
};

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
    ...settings
  } = parts.settings ?? ({} as Partial<TenantConfig>);
  const { setup } = mergeStaff(parts, baseSetup());
  const problems = pressesProblems(parts.presses, {
    stored: {},
    departments: setup.departments,
    flow: parts.flow ?? DEFAULT_FLOW,
  });
  if (problems.length > 0) return { kind: 'refused', problems };
  const { shown, signInMethods, staffSwitches, customerFields, productFields, flow, presses } =
    parts;
  return {
    kind: 'read',
    company: {
      settings,
      shown: shown ?? {},
      staff: setup,
      ...(signInMethods ? { signInMethods } : {}),
      ...(staffSwitches ? { staffSwitches } : {}),
      ...(customerFields ? { customerFields } : {}),
      ...(productFields ? { productFields } : {}),
      ...(flow && !isDefault(flow) ? { flow } : {}),
      ...(presses ? { presses } : {}),
    },
  };
}
