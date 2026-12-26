import {
  type BoxItem,
  createClientRequestSchema,
  HOME_BOX,
  normaliseClientCode,
  readCompanyFile,
  type CompanyFileRead,
  type Language,
  NAME_MAX,
} from '@credo/shared';
import { FileInput, Stack, Text, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { type SubmitEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BoxChoice } from './BoxChoice';
import { FormMessage } from '../components/molecules/FormMessage';
import { CopyText } from '../components/molecules/CopyText';
import { Panel } from '../components/organisms/Panel';
import { chosenText } from '../chosenFile';
import { TYPE, WIDTHS } from '../design-system/tokens';
import { useStateWord } from '../flow';
import { PageShell } from './PageShell';
import { problemLine, stepName } from './SettingsFile';

type Props = {
  /** Idle, waiting on the service, the last attempt failed, or the code was already taken. */
  status: 'idle' | 'busy' | 'failed' | 'taken';
  /** Every box a company may be put on; one or none means no choice and no list. */
  boxes?: BoxItem[];
  /** The address a company signs itself up at, under the form with a press that copies it; none, no row. */
  signUpLink?: string;
  /** The box is given only when it is not the home box, and the file's text only when one was chosen, so a
   * form with no choice sends neither. */
  onSubmit: (code: string, name: string, ownerName: string, box?: string, file?: string) => void;
};

type Problems = Extract<CompanyFileRead, { kind: 'refused' }>['problems'];
/** The group's file chosen: still being read, refused with why, or read, with the text to send. */
type Group =
  | { kind: 'reading' }
  | { kind: 'refused'; problems: Problems }
  /** `unsaid`: of stock and reconciliation, what the file names no choice of: a new company starts with it off. */
  | { kind: 'read'; text: string; unsaid: ('stock' | 'reconcile')[] };

/** A chosen file read at once, by the function the back end reads it by again. */
async function readGroup(file: File): Promise<Group> {
  const chosen = await chosenText(file);
  if (chosen.kind === 'refused') return chosen;
  const read = readCompanyFile(chosen.text);
  if (read.kind === 'refused') return read;
  const { settings } = read.company;
  const unsaid = (['stock', 'reconcile'] as const).filter((key) => settings[key] === undefined);
  return { kind: 'read', text: chosen.text, unsaid };
}

/** The operator's form: a code, the company's name and its owner's full name, and nothing else a client needs to start. A group's settings file may be picked for it to start from; one refused is told, and nothing is made while it stays. */
export function NewClient({ status, boxes = [], signUpLink, onSubmit }: Props) {
  const { t, i18n } = useTranslation();
  // a refused file says a step by credo's word for it, where it has one
  const step = stepName(undefined, i18n.language as Language, useStateWord());
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [box, setBox] = useState(HOME_BOX);
  const [group, setGroup] = useState<Group | null>(null);
  /** The file chosen last: a read that ends after another choice is not of it and is dropped. */
  const chosenLast = useRef<File | null>(null);
  const choose = (file: File | null) => {
    chosenLast.current = file;
    setGroup(file && { kind: 'reading' });
    if (file) {
      void readGroup(file).then((read) => {
        if (chosenLast.current === file) setGroup(read);
      });
    }
  };

  /** Which fields the last submit found wrong, by the same schema the BFF parses with. */
  const [wrong, setWrong] = useState<{ code: boolean; name: boolean; ownerName: boolean }>({
    code: false,
    name: false,
    ownerName: false,
  });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const checked = createClientRequestSchema.safeParse({
      code: normaliseClientCode(code),
      name,
      ownerName,
      ...(box === HOME_BOX ? {} : { box }),
    });
    const fields = new Set(checked.error?.issues.map((issue) => issue.path[0]));
    setWrong({
      code: fields.has('code'),
      name: fields.has('name'),
      ownerName: fields.has('ownerName'),
    });
    if (!checked.success || (group && group.kind !== 'read')) return;
    const { code: made, name: named, ownerName: owner, box: chosen } = checked.data;
    if (group) onSubmit(made, named, owner, chosen, group.text);
    else if (chosen === undefined) onSubmit(made, named, owner);
    else onSubmit(made, named, owner, chosen);
  };

  return (
    <PageShell
      title={t('operator.newTitle')}
      back={{ href: '/operator/clients', children: t('nav.clients') }}
      status="ready"
    >
      <Stack gap="lg" maw={WIDTHS.column}>
        {status === 'failed' && <FormMessage kind="error">{t('operator.failed')}</FormMessage>}
        {status === 'taken' && <FormMessage kind="warning">{t('operator.taken')}</FormMessage>}
        <form onSubmit={submit} noValidate>
          <Panel>
            <Stack gap="lg">
              <TextInput
                label={t('operator.code')}
                description={t('operator.codeHint')}
                placeholder={t('operator.codePlaceholder')}
                autoCapitalize="none"
                autoComplete="off"
                required
                error={(wrong.code && t('operator.codeInvalid')) || status === 'taken'}
                value={code}
                onChange={(event) => setCode(event.currentTarget.value)}
              />
              <TextInput
                label={t('operator.companyName')}
                maxLength={NAME_MAX}
                required
                error={wrong.name && t('operator.nameInvalid')}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
              <TextInput
                label={t('operator.ownerName')}
                maxLength={NAME_MAX}
                autoComplete="off"
                required
                error={wrong.ownerName && t('operator.ownerNameInvalid')}
                value={ownerName}
                onChange={(event) => setOwnerName(event.currentTarget.value)}
              />
              {boxes.length > 1 && (
                <BoxChoice label={t('operator.box')} boxes={boxes} value={box} onChange={setBox} />
              )}
              <Stack gap="xs">
                <FileInput
                  accept=".json,application/json"
                  clearable
                  label={t('operator.groupFile')}
                  fileInputProps={{ 'aria-label': t('operator.groupFile') }}
                  placeholder={t('import.pickFile')}
                  onChange={choose}
                />
                {group?.kind === 'read' && (
                  <Text {...TYPE.caption}>{t('operator.groupFileNoPictures')}</Text>
                )}
                {group?.kind === 'read' && group.unsaid.length > 0 && (
                  <Text {...TYPE.caption}>
                    {t('operator.groupFileOff', {
                      parts: group.unsaid.map((key) => t(`settings.group.${key}.name`)).join(', '),
                    })}
                  </Text>
                )}
                {group?.kind === 'refused' && (
                  <FormMessage kind="error" title={t('settings.file.problems')}>
                    <Stack gap={0}>
                      {group.problems.map((problem, at) => (
                        <span key={at}>{problemLine(t, problem, step)}</span>
                      ))}
                    </Stack>
                  </FormMessage>
                )}
              </Stack>
              <ActionRow>
                <ActionButton meaning="other" to="/operator/clients">
                  {t('parts.cancel')}
                </ActionButton>
                <ActionButton meaning="main" submit busy={status === 'busy'}>
                  {t('operator.make')}
                </ActionButton>
              </ActionRow>
            </Stack>
          </Panel>
        </form>
        {signUpLink && (
          <Stack gap="xs" align="flex-start">
            <CopyText value={signUpLink} label={t('operator.copySignUpLink')} about={signUpLink} />
          </Stack>
        )}
      </Stack>
    </PageShell>
  );
}
