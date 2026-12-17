import {
  codeFromName,
  clientCodeSchema,
  companyOwnAddress,
  passwordIsValid,
  type SignUpRequest,
  signUpKeyFragment,
  signUpRequestSchema,
  phoneIsValid,
} from '@credo/shared';
import { useRef, useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import { type Api, ApiError } from '../api';
import { DoorCard } from '../components/organisms/DoorCard';
import { DoorPage } from '../components/organisms/DoorPage';
import { CREDO_BRAND } from '../brand';
import type { DeviceStore } from '../device';
import { leave } from '../leave';
import { SignUpForm, type SignUpProblem, type SignUpValues } from '../parts/SignUpForm';
import { makeSignUpKey } from '../signUpKey';
import { useSave } from '../useSave';

/** The sign-up has no session: nothing here is signed out, and a refusal is said as a failed try. */
const NO_SESSION = { onSignedOut: () => undefined };

/**
 * A company asks to start with four boxes: its name, her own full name, the phone credo calls (which is also her
 * sign-in name) and a password, on credo's own card. Its address is made from the name and shown as
 * one grey line with "Change", which opens the box holding the proposal, no longer following the name.
 * Her phone makes a secret and sends only its hash; on the answer it goes to the company's own
 * address, the secret kept in this phone's storage where the address is of this same origin, and
 * carried in the part of the link after `#` (never sent to a server) where it is another's.
 */
export function SignUpPage({ api, device }: { api: Api; device: DeviceStore }) {
  const navigate = useNavigate();
  const [typed, setTyped] = useState<SignUpValues>({
    name: '',
    contactName: '',
    contactPhone: '',
    password: '',
  });
  /** The address she typed or opened the box on; none while the address follows the name. */
  const [chosen, setChosen] = useState<string | null>(null);
  /** What is wrong with what she typed or what the answer said (taken, the queue full), before a failed call. */
  const [wrong, setWrong] = useState<SignUpProblem | null>(null);
  const write = useSave<null>(NO_SESSION, { refusedOn400: true });
  const problem: SignUpProblem | null =
    wrong ??
    (write.outcome === null ? null : write.outcome.kind === 'refused' ? 'refused' : 'unavailable');
  /** The key this form sends: made at the first press and kept while no box changes, so a press again of the same boxes sends the same hash; a change of any box drops it, so what she typed last is what is stored. */
  const key = useRef<Awaited<ReturnType<typeof makeSignUpKey>> | null>(null);
  const set = (field: keyof SignUpValues, value: string) => {
    key.current = null;
    setTyped((was) => ({ ...was, [field]: value }));
  };

  const proposal = codeFromName(typed.name);
  // A name with no Latin letter has no proposal, and the address box is open for her to fill.
  const open = chosen !== null || (typed.name.trim() !== '' && proposal === null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const own = chosen?.trim().toLowerCase() ?? '';
    const name = typed.name.trim();
    const fields = signUpRequestSchema.shape;
    if (!fields.name.safeParse(name).success) return setWrong('nameInvalid');
    const contactName = typed.contactName.trim();
    if (!fields.contactName.safeParse(contactName).success) {
      return setWrong('contactNameInvalid');
    }
    // Her own address is checked by a company code's rule; without one the name must make one.
    if (open ? !clientCodeSchema.safeParse(own).success : proposal === null) {
      return setWrong('codeInvalid');
    }
    if (!phoneIsValid(typed.contactPhone)) return setWrong('phoneInvalid');
    if (!passwordIsValid(typed.password)) return setWrong('passwordInvalid');
    setWrong(null);
    // A 503 is the queue full: the call's own answer, said apart from a service that does not answer.
    const answer = await write.run(async () => {
      key.current ??= await makeSignUpKey();
      const { secret, hash } = key.current;
      const request: SignUpRequest = {
        ...(open ? { code: own } : {}),
        name,
        contactName,
        contactPhone: typed.contactPhone.trim(),
        password: typed.password,
        keyHash: hash,
      };
      try {
        return { ...(await api.signUp(request)), secret };
      } catch (error) {
        if (error instanceof ApiError && error.status === 503) return { kind: 'full' as const };
        throw error;
      }
    });
    if (answer === null) return;
    if (answer.kind === 'full') return setWrong('full');
    if (answer.kind === 'taken') {
      // Every address the name makes is held: the address box opens, where the refusal is drawn.
      setChosen((was) => was ?? proposal);
      return setWrong('taken');
    }
    // Her own address from this moment: the waiting page is her company's page.
    const address = new URL(companyOwnAddress(window.location.origin, answer.code));
    if (address.origin === window.location.origin) {
      device.setSignUpKey(answer.code, answer.secret);
      void navigate(`${address.pathname}${address.search}`);
    } else leave(`${address.href}${signUpKeyFragment(answer.secret)}`);
  }

  return (
    <DoorPage>
      <DoorCard name={CREDO_BRAND.name}>
        <SignUpForm
          values={typed}
          onValue={set}
          address={proposal === null ? null : companyOwnAddress(window.location.origin, proposal)}
          open={open}
          code={chosen ?? ''}
          onCode={(value) => {
            key.current = null;
            setChosen(value);
          }}
          onChangeAddress={() => {
            key.current = null;
            setChosen(proposal);
          }}
          problem={problem}
          busy={write.busy}
          onSubmit={(event) => void submit(event)}
        />
      </DoorCard>
    </DoorPage>
  );
}
