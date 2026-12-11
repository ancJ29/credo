import type { ClientListItem } from '@credo/shared';
import { Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import type { Api } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { PageState } from '../components/organisms/PageState';
import { Loaded } from '../frame/Loaded';
import { type ClientFormProps, useLoad } from '../page';

/** The read of a page that draws nothing of the client but the list's line. */
export const noRecord = () => Promise.resolve(null);

/**
 * The shell of every operator page of one client, at `/operator/clients/:code/…`: the client is found in
 * the list by the address's code, its record is read (`read`, under `readKey` and the code), and the
 * page's form is drawn over both, `Loaded` and all. A code that is not in the list is said so with the
 * way back, or by `missing` where the page has more to say then.
 */
export function ClientPage<Doc>({
  api,
  onSignedOut,
  readKey,
  read,
  form,
  missing,
}: {
  api: Api;
  onSignedOut: () => void;
  /** Names the read under the code: `[readKey, code]`. */
  readKey: string;
  /** The record the page draws of the client, read once the client is found. */
  read: (code: string) => Promise<Doc>;
  form: (props: ClientFormProps<Doc>) => ReactNode;
  /** What the page draws for a code that is not in the list, in place of the not-found block. */
  missing?: ReactNode;
}) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad<{ client: ClientListItem; doc: Doc } | null>(
    [readKey, code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, doc: await read(code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  const { data } = loaded;
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {data
        ? form({
            api,
            client: data.client,
            doc: data.doc,
            put: (doc) => loaded.put({ client: data.client, doc }),
            check: async () => {
              const read = await loaded.check();
              return read?.data ? { data: read.data.doc } : null;
            },
            onSignedOut,
          })
        : (missing ?? (
            <Stack align="flex-start" gap="lg">
              <PageState state="notFound">{t('operator.rootUnknown')}</PageState>
              <ActionButton meaning="other" to="/operator/clients">
                {t('operator.back')}
              </ActionButton>
            </Stack>
          ))}
    </Loaded>
  );
}
