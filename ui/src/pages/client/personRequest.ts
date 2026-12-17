import { type EmployeeDoc, phoneKept, type SaveEmployeeRequest, staffConfig } from '@credo/shared';
import { mergeExtra, ownStored } from '../../ownTexts';
import { personalToSend } from '../../personalTexts';
import type { Draft } from '../../profileDraft';
import { personalPhoneOf, phoneOf } from '../../staffNames';

/**
 * What a person's save sends, from the draft against the one the form was drawn with. The form starts from the stored
 * bag: a key it does not show survives, and an emptied field removes its own.
 */
export function personRequest({
  draft,
  first,
  drawn,
  fields,
  customFields,
  sees,
  root,
  language,
  code,
  permissions,
}: {
  draft: Draft;
  first: Draft;
  drawn: EmployeeDoc;
  fields: ReturnType<typeof staffConfig>['fields'];
  customFields: ReturnType<typeof staffConfig>['customFields'];
  /** Personal items go only from who sees them. */
  sees: boolean;
  /** Only the root sends the department, the position and the rights. */
  root: boolean;
  language: string;
  code: string;
  /** The rights as stored, where they moved; none leaves the stored layer as it is. */
  permissions: SaveEmployeeRequest['permissions'];
}): Omit<SaveEmployeeRequest, 'version'> {
  return {
    name: draft.name,
    code,
    extra: mergeExtra(drawn.employee.extra, {
      phone: phoneKept(draft.phone, phoneOf(drawn.employee)).trim() || undefined,
      // a second phone the form drew and the person emptied is sent null, which empties it; one
      // it never drew is left out, so the stored one stays
      ...(fields.personalPhone
        ? {
            personalPhone:
              phoneKept(draft.personalPhone, personalPhoneOf(drawn.employee)).trim() ||
              (first.personalPhone ? null : undefined),
          }
        : {}),
      note: draft.note.trim() || undefined,
      ...ownStored(language, customFields, draft.own, {
        was: first.own,
        extra: drawn.employee.extra,
      }),
    }),
    // an emptied short name is sent empty; personal items only from who sees them
    ...(fields.shortName ? { shortName: draft.shortName.trim() || null } : {}),
    ...(sees ? { personal: personalToSend(fields, draft.personal, first.personal) } : {}),
    ...(root
      ? {
          departmentId: draft.department || null,
          positionId: draft.position || null,
          ...(permissions ? { permissions } : {}),
        }
      : {}),
  };
}
