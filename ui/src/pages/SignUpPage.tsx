import {
  codeFromName,
  companyOwnAddress,
  phoneIsValid,
  signUpRequestSchema,
  type SignUpRequest,
} from '@credo/shared';
import { useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import { type Api, ApiError } from '../api';
import { DoorCard } from '../components/organisms/DoorCard';
import { DoorPage } from '../components/organisms/DoorPage';
import { CREDO_BRAND } from '../brand';
import { leave } from '../leave';
import { SignUpForm, type SignUpProblem, type SignUpValues } from '../parts/SignUpForm';
import { useSave } from '../useSave';

/** The sign-up has no session: nothing here is signed out, and a refusal is said as a failed try. */
const NO_SESSION = { onSignedOut: () => undefined };

/** The box each refusal is said under. */
const BOX_OF: Partial<Record<SignUpProblem, keyof SignUpValues>> = {
  nameInvalid: 'name',
  nameNoLetter: 'name',
  taken: 'name',
  contactNameInvalid: 'contactName',
  phoneInvalid: 'contactPhone',
};

/**
 * A company asks to start with three boxes: its name, her own full name and the phone credo calls
 * (which is also her sign-in name), on credo's own card. No address and no password: the address is
 * made from the name by the server, and credo's operator sends the sign-in details after the approval.
 * A name with no Latin letter makes no address and is said under the name before anything is sent;
 * where every address the name makes is held, the name says so. On the answer the phone goes to the
 * company's own address, which says the company waits.
 */
export function SignUpPage({ api }: { api: Api }) {
  const navigate = useNavigate();
  const [typed, setTyped] = useState<SignUpValues>({ name: '', contactName: '', contactPhone: '' });
  /** What is wrong with what she typed or what the answer said (taken, the queue full), before a failed call. */
  const [wrong, setWrong] = useState<SignUpProblem | null>(null);
  const write = useSave<null>(NO_SESSION, { refusedOn400: true });
  const problem: SignUpProblem | null =
    wrong ??
    (write.outcome === null ? null : write.outcome.kind === 'refused' ? 'refused' : 'unavailable');
  // A box's own refusal goes as the box is typed in; what was said of the whole stays.
  const set = (field: keyof SignUpValues, value: string) => {
    setTyped((was) => ({ ...was, [field]: value }));
    if (wrong !== null && BOX_OF[wrong] === field) setWrong(null);
  };

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const name = typed.name.trim();
    const fields = signUpRequestSchema.shape;
    if (!fields.name.safeParse(name).success) return setWrong('nameInvalid');
    if (codeFromName(name) === null) return setWrong('nameNoLetter');
    const contactName = typed.contactName.trim();
    if (!fields.contactName.safeParse(contactName).success) {
      return setWrong('contactNameInvalid');
    }
    if (!phoneIsValid(typed.contactPhone)) return setWrong('phoneInvalid');
    setWrong(null);
    // A 503 is the queue full: the call's own answer, said apart from a service that does not answer.
    const answer = await write.run(async () => {
      const request: SignUpRequest = {
        name,
        contactName,
        contactPhone: typed.contactPhone.trim(),
      };
      try {
        return await api.signUp(request);
      } catch (error) {
        if (error instanceof ApiError && error.status === 503) return { kind: 'full' as const };
        throw error;
      }
    });
    if (answer === null) return;
    if (answer.kind === 'full') return setWrong('full');
    // Every address the name makes is held: said under the name, which she can change.
    if (answer.kind === 'taken') return setWrong('taken');
    // The company's own address from this moment: the waiting page is its page.
    const address = new URL(companyOwnAddress(window.location.origin, answer.code));
    if (address.origin === window.location.origin) {
      void navigate(`${address.pathname}${address.search}`);
    } else leave(address.href);
  }

  return (
    <DoorPage>
      <DoorCard name={CREDO_BRAND.name}>
        <SignUpForm
          values={typed}
          onValue={set}
          problem={problem}
          busy={write.busy}
          onSubmit={(event) => void submit(event)}
        />
      </DoorCard>
    </DoorPage>
  );
}
