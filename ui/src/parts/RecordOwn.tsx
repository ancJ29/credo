import {
  type CustomField,
  extraIsValid,
  fieldValueIsValid,
  fieldValueToStore,
  fieldValueToText,
  type Language,
} from '@credo/shared';
import { Box, SimpleGrid, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { DetailField } from '../components/molecules/DetailField';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { SectionCard } from '../components/organisms/SectionCard';
import { PHONE_QUERY, TYPE, WEIGHTS } from '../design-system/tokens';
import { mergeExtra, ownStored, ownTextsOf, type OwnTexts, refusedFields } from '../ownTexts';
import { ownValueShown } from '../ownValue';
import type { PageProps } from '../page';
import { useMatches } from '../useMatches';
import { useOpenedOn } from '../useOpenedOn';
import { useSave } from '../useSave';
import { OwnFieldInput } from './ownFields';
import { StepSays } from './StepSays';

/** Up to this many fields stand open; more stand in one fold, so that thirty leave a page as long as one row. */
const OPEN_FIELDS = 3;

/** Texts typed in one language as another writes them: a number that reads is written anew, the rest stand. */
function ownRewritten(
  fields: readonly CustomField[],
  { texts, language }: { texts: OwnTexts; language: string },
  shown: string,
) {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const text = texts[field.key];
      if (text === undefined) return [];
      const anew = field.kind === 'number' && fieldValueIsValid(field, text, language);
      return [
        [
          field.key,
          anew ? fieldValueToText(fieldValueToStore(field, text, language), shown) : text,
        ],
      ];
    }),
  );
}

/**
 * What a form's boxes of a record's own fields hold: only what the person typed is kept, over what `extra`
 * holds now, so a newer record shows through every box not touched. `stored` is what a save sends: `extra`
 * itself while nothing changed, else with the typed values put in and the values of fields not drawn kept.
 * `take` is asked at the press: it gives `stored`, or none where a box is refused or the values are too
 * long, which the boxes then say.
 */
export function useOwnBoxes(
  fields: readonly CustomField[],
  extra: Record<string, unknown>,
  /** What was typed before, and the language it was typed in: a number is written anew the way the one shown writes it. */
  start?: { texts: OwnTexts; language: string },
) {
  const { i18n } = useTranslation();
  const language = i18n.language;
  const [typed, setTyped] = useState<OwnTexts>(() =>
    start ? ownRewritten(fields, start, language) : {},
  );
  const [tried, setTried] = useState(false);
  const was = ownTextsOf(language, fields, extra);
  const texts = { ...was, ...typed };
  const changed = fields.some((field) => texts[field.key] !== was[field.key]);
  const stored = changed
    ? mergeExtra(
        extra,
        ownStored(language, fields, texts, { was, extra }) as Parameters<typeof mergeExtra>[1],
      )
    : extra;
  const bad = refusedFields(language, fields, texts, was);
  return {
    fields,
    texts,
    changed,
    /** What differs from what `extra` holds, as typed. */
    typedChanges: Object.fromEntries(
      fields.flatMap(({ key }) => (texts[key] !== was[key] ? [[key, texts[key]]] : [])),
    ),
    stored,
    /** A box holds what cannot be stored, so `stored` does not show it: still typed, and not to be lost. */
    invalid: bad.length > 0,
    refused: tried ? bad : [],
    tooLong: tried && !extraIsValid(stored),
    set: (key: string, value: string) => setTyped((held) => ({ ...held, [key]: value })),
    take: () => {
      setTried(true);
      return bad.length === 0 && extraIsValid(stored) ? stored : null;
    },
    reset: () => {
      setTyped({});
      setTried(false);
    },
  };
}

type Own = ReturnType<typeof useOwnBoxes>;

/** The boxes of a form, one a field: none where there is no field. `bare` is inside a window, whose title
 * names them: no heading and no fold. */
function OwnBoxes({ own, bare = false }: { own: Own; bare?: boolean }) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const { fields, texts, refused, tooLong } = own;
  if (fields.length === 0) return null;
  const boxes = (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        {fields.map((field) => (
          <OwnFieldInput
            key={field.key}
            field={field}
            value={texts[field.key]}
            refused={refused.includes(field.key)}
            readOnly={false}
            onChange={(value) => own.set(field.key, value)}
          />
        ))}
      </SimpleGrid>
      {tooLong && <FormMessage kind="error">{t('lists.tooLong')}</FormMessage>}
    </Stack>
  );
  if (bare) return boxes;
  if (fields.length <= OPEN_FIELDS) {
    return (
      <Stack gap="sm">
        <Text fw={WEIGHTS.title}>{t('own.title')}</Text>
        {boxes}
      </Stack>
    );
  }
  const count = fields.filter((field) => texts[field.key] !== '').length;
  return (
    <Fold
      title={t('own.title')}
      titleProps={phone ? TYPE.rowTitle : undefined}
      line={count > 0 ? t(count === 1 ? 'person.heldCountOne' : 'person.heldCount', { count }) : ''}
      reveal={refused.length > 0 || tooLong}
      ruled={phone}
    >
      {boxes}
    </Fold>
  );
}

/** The fields that hold a value in `extra`, each with the value as every screen shows it. */
export function ownHeld(
  fields: readonly CustomField[],
  extra: Record<string, unknown>,
  language: Language,
) {
  return fields
    .map((field) => ({ field, value: ownValueShown(field, extra[field.key], language) }))
    .filter(({ value }) => value !== '');
}

/** One list of fields and the record's `extra` that holds their values. */
export type OwnSource = { fields: readonly CustomField[]; extra: Record<string, unknown> };

/**
 * A record's own values read: name and value of each field that holds one, two a row from 768; nothing
 * where none does. With more fields than stand open they are one fold, its grey line the number held.
 * `titled` says the section's name over values standing open; `folded` puts them in the fold however
 * many there are, on a page that is folds already; `act` is the press that changes them, under them, and
 * stands alone where nothing is held.
 */
function OwnRows({
  sources,
  titled,
  folded,
  act,
}: {
  sources: readonly OwnSource[];
  titled?: boolean;
  folded?: boolean;
  act?: { words: string; onPress: () => void } | undefined;
}) {
  const { t, i18n } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const language = i18n.language as Language;
  const all = sources.reduce((sum, { fields }) => sum + fields.length, 0);
  const held = sources.flatMap(({ fields, extra }, at) =>
    ownHeld(fields, extra, language).map((one) => ({ ...one, at })),
  );
  const press = act && (
    <div>
      <ActionButton meaning="other" onClick={act.onPress}>
        {act.words}
      </ActionButton>
    </div>
  );
  // On a page that is folds the bare press keeps its room from the fold lines round it.
  if (held.length === 0) return press && folded ? <Box py="sm">{press}</Box> : press || null;
  const rows = (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        {held.map(({ field, value, at }) => (
          <DetailField
            key={`${at}:${field.key}`}
            label={field.label[language]}
            value={value}
            badge={field.kind === 'choice'}
          />
        ))}
      </SimpleGrid>
      {press}
    </Stack>
  );
  // On a page that is folds, a few values held stand open from 768, as that page's other sections do.
  if (folded && !phone && held.length <= OPEN_FIELDS)
    return (
      <SectionCard plain title={t('own.title')}>
        {rows}
      </SectionCard>
    );
  if (!folded && all <= OPEN_FIELDS) {
    return titled ? (
      <Stack gap="xs">
        <Text {...TYPE.caption}>{t('own.title')}</Text>
        {rows}
      </Stack>
    ) : (
      rows
    );
  }
  const count = held.length;
  return (
    <Fold
      title={t('own.title')}
      titleProps={phone ? TYPE.rowTitle : undefined}
      line={t(count === 1 ? 'person.heldCountOne' : 'person.heldCount', { count })}
      ruled={phone}
    >
      {rows}
    </Fold>
  );
}

/** See its gallery entry. */
export function RecordOwn({
  own,
  bare,
  sources,
  titled,
  folded,
  act,
}: {
  own?: Own;
  bare?: boolean;
  sources?: readonly OwnSource[];
  titled?: boolean;
  folded?: boolean;
  act?: { words: string; onPress: () => void } | undefined;
}) {
  return own ? (
    <OwnBoxes own={own} bare={bare} />
  ) : (
    <OwnRows sources={sources!} titled={titled} folded={folded} act={act} />
  );
}

type Written<Doc> = { kind: 'done'; doc: Doc } | { kind: 'conflict'; current?: unknown };

/**
 * The window that changes a record's own values on its page: one box a field, "Hủy" and "Lưu", the refusal
 * of the last press inside it. `act` is the press that opens it, given to whoever `may` while there is a
 * field: "Sửa" where a value is held, else "Thêm". `says` is what the page says once saved. The state is
 * held where this is called, so that a page that draws again at another width keeps it.
 */
export function useOwnWindow<
  Saved extends { v: string },
  Theirs extends { v: string; record: { extra: Record<string, unknown> } },
>(
  page: PageProps,
  {
    fields,
    record,
    may,
    write,
    onSaved,
    onTheirs,
  }: {
    fields: readonly CustomField[];
    /** The record as read: its version and the `extra` its values are in; none while it is not read. */
    record: { v: string; extra: Record<string, unknown> } | null;
    may: boolean;
    write: (extra: Record<string, unknown>, version: string) => Promise<Written<Saved>>;
    onSaved: (saved: Saved) => void;
    onTheirs: (current: Theirs) => void;
  },
) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const saving = useSave<Theirs>(page);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const own = useOwnBoxes(fields, record?.extra ?? {});
  const offered = may && record !== null && fields.length > 0;
  const opened = useOpenedOn(
    open && record ? { v: record.v, values: record.extra } : null,
    Object.keys(own.typedChanges),
  );
  // what was typed and what the last press said go with the window, at its opening as at its closing
  const show = (next: boolean) => {
    own.reset();
    saving.clear();
    setOpen(next);
  };
  const save = async () => {
    const extra = own.take();
    if (extra === null) return;
    setSaved(null);
    const result = await saving.run(
      () =>
        write(extra, opened.v) as Promise<
          { kind: 'done'; doc: Saved } | { kind: 'conflict'; current?: Theirs }
        >,
    );
    if (result) {
      onSaved(result.doc);
      setSaved(result.doc.v);
      show(false);
    }
  };
  const held = record !== null && ownHeld(fields, record.extra, language).length > 0;
  return {
    act: offered
      ? { words: t(held ? 'own.edit' : 'own.add'), onPress: () => show(true) }
      : undefined,
    window:
      open && offered ? (
        <Dialog
          opened
          quiet
          onClose={() => show(false)}
          title={t('own.title')}
          acts={{
            main: {
              label: t('parts.save'),
              onClick: () => void save(),
              busy: saving.busy,
              disabled: !own.changed,
            },
            others: [{ label: t('parts.cancel'), onClick: () => show(false) }],
          }}
        >
          <RecordOwn own={own} bare />
          <StepSays
            save={saving}
            failed={t('own.failed')}
            forbidden={t('own.forbidden')}
            onTheirs={(current) => {
              opened.shown({ v: current.v, values: current.record.extra });
              onTheirs(current);
            }}
          />
        </Dialog>
      ) : null,
    // said of the record as that save left it alone: any later act on it saves a new version
    says: saved !== null && saved === record?.v && (
      <FormMessage kind="success">{t('own.saved')}</FormMessage>
    ),
    clear: saving.clear,
  };
}
