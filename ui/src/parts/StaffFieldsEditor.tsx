import { type StaffSetup, staffConfig } from '@credo/shared';
import { numberingTyped } from '../components/molecules/NumberingFields';
import { type OwnDraft, ownDraftsOf, ownFieldsFrom } from './OwnFieldsEditor';

/** What the company's own fields and the numbering are while being edited:
 * every input as typed. */
export type FieldsDraft = {
  own: OwnDraft[];
  prefix: string;
  digits: string;
};

/** The draft a saved setup starts from. */
export function draftOf(setup: StaffSetup): FieldsDraft {
  const { customFields, numbering } = staffConfig(setup);
  return {
    own: ownDraftsOf(customFields),
    prefix: numbering.prefix,
    digits: String(numbering.digits),
  };
}

/** What a draft saves as, or which of its two parts is refused. */
export function savedFrom(draft: FieldsDraft) {
  const customFields = ownFieldsFrom(draft.own);
  const numbering = numberingTyped(draft);
  if (!customFields.success) return { refused: 'fields' } as const;
  if (!numbering.success) return { refused: 'numbering' } as const;
  return { customFields: customFields.data, numbering: numbering.data };
}
