import {
  type BoxItem,
  clientAddress,
  codeCandidates,
  codeFromName,
  codeTyped,
  createClientRequestSchema,
  freeCode,
  HOME_BOX,
  KEPT_CODES,
  type OwnerPhoneReply,
  phoneIsValid,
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
import { ClientCode, type CodeBox } from './ClientCode';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { FormMessage } from '../components/molecules/FormMessage';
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
  /** The codes that a company or a waiting request holds. */
  held?: string[];
  /** The codes the server refused since the form was opened, the last one last. */
  refused?: string[];
  /** A code found taken that an unanswered press sent: the company may be the one just made. */
  maybeMade?: string | null;
  /** The companies the typed phone already opens, `failed` where it could not be asked, none while
   * no answer of this number has come. */
  found?: OwnerPhoneReply | 'failed' | null;
  /** The owner's phone as its box holds it, at every change. */
  onPhone?: (phone: string) => void;
  /** The box is given only when it is not the home box, and the file's text only when one was chosen. */
  onSubmit: (
    code: string,
    name: string,
    ownerName: string,
    box: string | undefined,
    file: string | undefined,
    ownerPhone: string,
  ) => void;
};

/** A code by hand with the hyphen typing may leave at its end gone, as the press takes it. */
const ended = (code: string) => code.replace(/-+$/, '');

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

/** The operator's form: the company's name, the owner's phone and full name, and nothing else a company needs to start. The sign-in address is made from the name and read before the press; its code is typed only where the operator asks to, or where the name makes none that is free. A group's settings file may be picked for it to start from; one refused is told, and nothing is made while it stays. */
export function NewClient({
  status,
  boxes = [],
  held = [],
  refused = [],
  maybeMade = null,
  found = null,
  onPhone,
  onSubmit,
}: Props) {
  const { t, i18n } = useTranslation();
  // a refused file says a step by credo's word for it, where it has one
  const step = stepName(undefined, i18n.language as Language, useStateWord());
  /** The code as typed by hand, none while it is made from the name. */
  const [typed, setTyped] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [box, setBox] = useState(HOME_BOX);
  const [group, setGroup] = useState<Group | null>(null);
  /** The name's box was left, and the code's: what is wrong of each is said from then on. */
  const [nameLeft, setNameLeft] = useState(false);
  const [codeLeft, setCodeLeft] = useState(false);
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

  const taken = new Set([...KEPT_CODES, ...held, ...refused]);
  const base = codeFromName(name);
  const auto = base === null ? null : freeCode(base, taken);
  const open =
    typed !== null || (auto === null && name.trim() !== '' && (base !== null || nameLeft));
  const code = typed === null ? (auto ?? base) : ended(typed);
  const address = code ? clientAddress(window.location.origin, code) : null;

  /** What the last submit found wrong, by the same schema the BFF parses with. */
  const [wrong, setWrong] = useState({ name: false, ownerName: false, phone: false });

  const codeError = () => {
    const value = code ?? '';
    if (taken.has(value)) return t('operator.codeHeld', { code: value });
    if (!codeLeft) return undefined;
    if (value.length < 3) return t('operator.codeShort');
    return /^[a-z]/.test(value) ? undefined : t('operator.codeLetterFirst');
  };
  const codeBox: CodeBox | null = open
    ? {
        value: typed ?? base ?? '',
        noLetter: typed === null && base === null,
        error: codeError(),
        use: code && taken.has(code) ? freeCode(code, taken) : null,
        onChange: (text) => {
          setTyped(codeTyped(text));
          setCodeLeft(false);
        },
        onUse: setTyped,
        onBlur: () => setCodeLeft(true),
      }
    : null;
  /** The code the server refused a moment ago, where the name's address moved on by itself. */
  const moved = refused.at(-1);
  const movedFrom =
    status === 'taken' && !open && base !== null && moved && codeCandidates(base).includes(moved)
      ? moved
      : null;
  const names = found && found !== 'failed' ? found.companies.map((one) => one.name) : [];

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setNameLeft(true);
    setCodeLeft(true);
    if (typed !== null) setTyped(ended(typed));
    const checked = createClientRequestSchema.safeParse({
      code: code ?? '',
      name,
      ownerName,
      ...(phoneIsValid(phone) ? { ownerPhone: phone } : {}),
      ...(box === HOME_BOX ? {} : { box }),
    });
    const fields = new Set(checked.error?.issues.map((issue) => issue.path[0]));
    setWrong({
      name: fields.has('name'),
      ownerName: fields.has('ownerName'),
      phone: !phoneIsValid(phone),
    });
    if (!checked.success || !phoneIsValid(phone) || taken.has(checked.data.code)) return;
    if (group && group.kind !== 'read') return;
    const { code: made, name: named, ownerName: owner, box: chosen } = checked.data;
    onSubmit(made, named, owner, chosen, group?.text, phone);
  };

  return (
    <PageShell
      title={t('operator.newTitle')}
      back={{ href: '/operator/clients', children: t('nav.clients') }}
      status="ready"
    >
      <Stack gap="lg" maw={WIDTHS.column}>
        {status === 'failed' && <FormMessage kind="error">{t('operator.failed')}</FormMessage>}
        {maybeMade !== null && (
          <FormMessage reveal kind="warning">
            {t('operator.codeMaybeMade', { code: maybeMade })}
          </FormMessage>
        )}
        {movedFrom !== null && (
          <FormMessage reveal kind="warning">
            {t('operator.codeMoved', { code: movedFrom })}
          </FormMessage>
        )}
        <form onSubmit={submit} noValidate>
          <Panel>
            <Stack gap="lg">
              <TextInput
                label={t('operator.companyName')}
                maxLength={NAME_MAX}
                autoComplete="off"
                required
                error={wrong.name && t('operator.nameInvalid')}
                value={name}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                  setWrong((was) => ({ ...was, name: false }));
                }}
                onBlur={() => setNameLeft(true)}
              />
              <ClientCode
                address={address}
                box={codeBox}
                passedOver={auto !== null && auto !== base ? base : null}
                // drawn only beside an address, so with a code
                onEdit={() => setTyped(code!)}
              />
              <Stack gap="xs">
                <PhoneInput
                  label={t('operator.ownerPhone')}
                  required
                  value={phone}
                  showError={wrong.phone}
                  {...(wrong.phone && phone === '' ? { error: t('phone.invalid') } : {})}
                  onChange={(digits) => {
                    setPhone(digits);
                    onPhone?.(digits);
                  }}
                />
                {names.length > 0 && (
                  <FormMessage kind="warning">
                    {t('operator.phoneHas', { names: names.join(', ') })}
                  </FormMessage>
                )}
                {names.length === 0 && found !== null && (found === 'failed' || !found.whole) && (
                  <FormMessage kind="warning">{t('operator.phoneUnchecked')}</FormMessage>
                )}
              </Stack>
              <TextInput
                label={t('operator.ownerName')}
                maxLength={NAME_MAX}
                autoComplete="off"
                required
                error={wrong.ownerName && t('operator.ownerNameInvalid')}
                value={ownerName}
                onChange={(event) => {
                  setOwnerName(event.currentTarget.value);
                  setWrong((was) => ({ ...was, ownerName: false }));
                }}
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
      </Stack>
    </PageShell>
  );
}
