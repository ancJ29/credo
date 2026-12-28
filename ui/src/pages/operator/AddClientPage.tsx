import { clientAddress, phoneIsValid, type BoxItem } from '@credo/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { NewClient } from '../../parts/NewClient';
import { OwnerMessageSheet, type OwnerMessage } from '../../parts/OwnerMessageSheet';
import { useLoad, type OperatorPageProps } from '../../page';
import { useSave } from '../../useSave';

/** Adding a company: the form, then the message for its owner in a window held over it. The answer
 * lives in this page's state alone, so a reload or a step away loses it and the password is never
 * shown twice. */
export function AddClientPage({ api, onSignedOut }: OperatorPageProps) {
  const navigate = useNavigate();
  const { busy, outcome, run, clear } = useSave<null>({ onSignedOut });
  const [taken, setTaken] = useState(false);
  /** The codes the server refused: they count as held from then on. */
  const [refused, setRefused] = useState<string[]>([]);
  /** The codes sent with no answer to say what came of them: the company may have been made. */
  const [unanswered, setUnanswered] = useState<string[]>([]);
  /** Such a code, found taken at a press after. */
  const [maybeMade, setMaybeMade] = useState<string | null>(null);
  const status = busy ? 'busy' : taken ? 'taken' : outcome ? 'failed' : 'idle';
  const [made, setMade] = useState<OwnerMessage | null>(null);
  /** Counted up as a company is made, so the form under the message starts empty. */
  const [round, setRound] = useState(0);
  const [phone, setPhone] = useState('');

  /** The list the operator picks a box from. A list that does not come leaves the form without a
   * choice, so a company is made on the home box as before. */
  const boxes: BoxItem[] =
    useLoad(['operatorBoxes'], () => api.operatorBoxes(), { onSignedOut }).data ?? [];
  /** The codes already held, to propose a free one. A list that does not come proposes the name's
   * own, and the server still refuses a held code. */
  const clients = useLoad(['clients'], () => api.listClients(), { onSignedOut });
  const waiting = useLoad(['signUps'], () => api.listSignUps(), { onSignedOut }).data ?? [];
  /** Asked once a typed number is whole; the answer is kept under its number, so one that is late
   * is never read as the number now in the box. */
  const asked = useLoad(
    ['companiesOfPhone', phone],
    () => api.companiesOfPhone(phone),
    { onSignedOut },
    { enabled: phoneIsValid(phone), fresh: true },
  );

  async function submit(
    code: string,
    name: string,
    ownerName: string,
    box: string | undefined,
    file: string | undefined,
    ownerPhone: string,
  ) {
    setTaken(false);
    setMaybeMade(null);
    clear();
    const result = await run(() => api.makeClient(code, name, ownerName, box, file, ownerPhone));
    if (result === null) return setUnanswered((was) => [...was, code]);
    if (result.kind === 'taken') {
      // not passed over for the next one: a second company would be made of the same press
      if (unanswered.includes(code)) return setMaybeMade(code);
      setRefused((was) => [...was, code]);
      return setTaken(true);
    }
    setMade({
      kind: 'made',
      company: name,
      code,
      ownerName,
      link: clientAddress(window.location.origin, code),
      phone: ownerPhone,
      rootName: result.client.rootName,
      password: result.client.password,
    });
    setRefused([]);
    setUnanswered([]);
    setPhone('');
    setRound((was) => was + 1);
    // This page stays open, so it reads the codes again for the next company.
    void clients.check();
  }

  return (
    <>
      <NewClient
        key={round}
        status={status}
        boxes={boxes}
        held={[...(clients.data ?? []), ...waiting].map((one) => one.code)}
        refused={refused}
        maybeMade={maybeMade}
        found={asked.status === 'failed' ? 'failed' : asked.data}
        onPhone={setPhone}
        onSubmit={(...typed) => void submit(...typed)}
      />
      {made && (
        <OwnerMessageSheet
          message={made}
          onAnother={() => setMade(null)}
          onDone={() => void navigate('/operator/clients')}
        />
      )}
    </>
  );
}
