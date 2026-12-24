import { clientAddress, signUpAddress, type BoxItem, type CreateClientReply } from '@credo/shared';
import { useState } from 'react';
import { ClientMade } from '../../parts/ClientMade';
import { NewClient } from '../../parts/NewClient';
import { useLoad, type OperatorPageProps } from '../../page';
import { useSave } from '../../useSave';

/** Adding a client: the form, then the answer once. The answer lives in this page's state alone,
 * so a reload or a step away loses it and the password is never shown twice. */
export function AddClientPage({ api, onSignedOut }: OperatorPageProps) {
  const { busy, outcome, run, clear } = useSave<null>({ onSignedOut });
  const [taken, setTaken] = useState(false);
  const status = busy ? 'busy' : taken ? 'taken' : outcome ? 'failed' : 'idle';
  const [made, setMade] = useState<(CreateClientReply & { address: string }) | null>(null);

  /** The list the operator picks a box from. A list that does not come leaves the form without a
   * choice, so a company is made on the home box as before. */
  const boxes: BoxItem[] =
    useLoad(['operatorBoxes'], () => api.operatorBoxes(), { onSignedOut }).data ?? [];

  async function submit(
    code: string,
    name: string,
    ownerName: string,
    box?: string,
    file?: string,
  ) {
    setTaken(false);
    clear();
    const more: [box?: string, file?: string] =
      file !== undefined ? [box, file] : box !== undefined ? [box] : [];
    const result = await run(() => api.makeClient(code, name, ownerName, ...more));
    if (result === null) return;
    if (result.kind === 'taken') return setTaken(true);
    setMade({ ...result.client, address: clientAddress(window.location.origin, code) });
  }

  return made ? (
    <ClientMade
      link={made.address}
      rootName={made.rootName}
      password={made.password}
      onAnother={() => setMade(null)}
    />
  ) : (
    <NewClient
      status={status}
      boxes={boxes}
      signUpLink={signUpAddress(window.location.origin)}
      onSubmit={(...typed) => void submit(...typed)}
    />
  );
}
