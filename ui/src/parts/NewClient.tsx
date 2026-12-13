import {
  type BoxItem,
  createClientRequestSchema,
  HOME_BOX,
  normaliseClientCode,
} from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BoxChoice } from './BoxChoice';
import { FormMessage } from '../components/molecules/FormMessage';
import { CopyText } from '../components/molecules/CopyText';
import { Panel } from '../components/organisms/Panel';
import { PageShell } from './PageShell';

type Props = {
  /** Idle, waiting on the service, the last attempt failed, or the code was already taken. */
  status: 'idle' | 'busy' | 'failed' | 'taken';
  /** Every box a company may be put on; one or none means no choice and no list. */
  boxes?: BoxItem[];
  /** The address a company signs itself up at, under the form with a press that copies it; none, no row. */
  signUpLink?: string;
  /** The box is given only when it is not the home box, so a form with no choice sends none. */
  onSubmit: (code: string, name: string, ownerName: string, box?: string) => void;
};

/** The operator's form: a code, the company's name and its owner's full name, and nothing else a client needs to start. */
export function NewClient({ status, boxes = [], signUpLink, onSubmit }: Props) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [box, setBox] = useState(HOME_BOX);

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
    if (!checked.success) return;
    const { code: made, name: named, ownerName: owner, box: chosen } = checked.data;
    if (chosen === undefined) onSubmit(made, named, owner);
    else onSubmit(made, named, owner, chosen);
  };

  return (
    <PageShell
      title={t('operator.newTitle')}
      back={{ href: '/operator/clients', children: t('nav.clients') }}
      status="ready"
    >
      {status === 'failed' && <FormMessage kind="error">{t('operator.failed')}</FormMessage>}
      {status === 'taken' && <FormMessage kind="warning">{t('operator.taken')}</FormMessage>}
      <form onSubmit={submit}>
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
              required
              error={wrong.name && t('operator.nameInvalid')}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
            <TextInput
              label={t('operator.ownerName')}
              autoComplete="off"
              required
              error={wrong.ownerName && t('operator.ownerNameInvalid')}
              value={ownerName}
              onChange={(event) => setOwnerName(event.currentTarget.value)}
            />
            {boxes.length > 1 && (
              <BoxChoice
                label={t('operator.box')}
                description={t('operator.boxHint')}
                boxes={boxes}
                value={box}
                onChange={setBox}
              />
            )}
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
          <Text size="sm" c="dimmed">
            {t('operator.signUpLink')}
          </Text>
          <CopyText
            value={signUpLink}
            label={t('operator.copySignUpLink')}
            about={t('operator.signUpLink')}
          />
        </Stack>
      )}
    </PageShell>
  );
}
