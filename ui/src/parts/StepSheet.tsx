import { FLOW_LIMITS, type FlowColour, type Language, LANGUAGES } from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { LANGUAGE_NAMES } from '../i18n';
import type { StepChange, Words } from '../lineView';
import { ColourPicker } from './ColourPicker';

/** A step as its sheet opens on it: its name, the company's words for its button (empty where the button says credo's), what the button says then, and its colour. */
export type StepDraft = {
  name: Words;
  act: Words;
  hint: Words;
  colour: FlowColour;
};

const blank = (words: Words) => words.vi.trim() === '' && words.en.trim() === '';

/** What was typed, a language left empty taking the other's words. */
const filled = ({ vi, en }: Words): Words => ({
  vi: vi.trim() || en.trim(),
  en: en.trim() || vi.trim(),
});

/**
 * "Sửa bước": one step's name, its button's name and its colour, a sheet on a phone and a window from 768. A box
 * a language where the company uses both; with one, what is typed is said in both. Only what was changed is
 * saved. Mount it anew for each step.
 */
export function StepSheet({
  draft,
  languages = LANGUAGES,
  keys,
  busy,
  problem,
  onSave,
  onClose,
}: {
  draft: StepDraft;
  /** The languages the company uses. */
  languages?: readonly Language[];
  /** Each colour's code name beside its own, for the one who writes the file. */
  keys?: boolean;
  busy?: boolean;
  problem?: string;
  onSave: (change: StepChange) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  // the step is called by its name in the language read
  const called = draft.name[i18n.language as Language];
  const [name, setName] = useState(draft.name);
  const [act, setAct] = useState(draft.act);
  const [colour, setColour] = useState(draft.colour);
  const single = languages.length === 1;
  const typed = (was: Words, language: Language, text: string): Words =>
    single ? { vi: text, en: text } : { ...was, [language]: text };
  const labelOf = (label: 'flow.sheet.name' | 'flow.sheet.button', language: Language) =>
    single ? t(label) : `${t(label)} (${LANGUAGE_NAMES[language]})`;

  const save = () => {
    const change: StepChange = {
      ...(name === draft.name ? {} : { word: filled(name) }),
      ...(act === draft.act ? {} : { act: blank(act) ? null : filled(act) }),
      ...(colour === draft.colour ? {} : { colour }),
    };
    onSave(change);
  };

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('flow.sheet.title')}
      subject={called}
      problem={problem}
      acts={{
        main: { label: t('parts.save'), onClick: save, busy, disabled: blank(name) },
      }}
    >
      <Stack gap="md">
        {languages.map((language) => (
          <TextInput
            key={`name-${language}`}
            label={labelOf('flow.sheet.name', language)}
            maxLength={FLOW_LIMITS.name}
            value={name[language]}
            onChange={({ currentTarget }) => setName(typed(name, language, currentTarget.value))}
          />
        ))}
        {languages.map((language) => (
          <TextInput
            key={`act-${language}`}
            label={labelOf('flow.sheet.button', language)}
            maxLength={FLOW_LIMITS.name}
            placeholder={draft.hint[language]}
            value={act[language]}
            onChange={({ currentTarget }) => setAct(typed(act, language, currentTarget.value))}
          />
        ))}
        <Group gap="sm">
          <Text span>{t('flow.sheet.colour')}</Text>
          <ColourPicker value={colour} name={called} onChange={setColour} keys={keys} />
        </Group>
      </Stack>
    </Dialog>
  );
}
