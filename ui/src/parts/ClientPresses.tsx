import {
  type FlowConfig,
  type Language,
  pressRight,
  type ClientPressesDoc,
  type Press,
  type PressList,
  type StaffSetup,
  statusWord,
} from '@credo/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '../api';
import { useStateWord } from '../flow';
import type { FlowStep } from '../flowView';
import { useSave } from '../useSave';
import {
  namedPress,
  pressWords,
  sameAsDelivered,
  stepAsk,
  stepNotes,
  unlistedWords,
  whoCounted,
} from '../whoPresses';
import { StepLine, StepPeople } from './StepPeople';

type Kind = 'order' | 'request';
type Asked = { key: string; press: Press; title: string; record: Kind };

/**
 * Who presses each step, on the console's page of a company's statuses: each step's line and the sheet it
 * opens, by departments, for the operator has no staff to name. The people a list already names, and leaves
 * out, are told as counts alone; the server keeps them. A save sends each step's departments over the version
 * read.
 */
export function useClientPresses({
  api,
  code,
  flow,
  giveAct,
  departments,
  doc,
  put,
  onSignedOut,
}: {
  api: Api;
  code: string;
  flow: FlowConfig;
  /** The line's words for the give, where the order takes no step of its own for it. */
  giveAct?: string | undefined;
  departments: StaffSetup['departments'];
  doc: ClientPressesDoc;
  put: (doc: ClientPressesDoc) => void;
  onSignedOut: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const write = useSave<ClientPressesDoc>({ onSignedOut }, { refusedOn400: true });
  const [asked, setAsked] = useState<Asked | null>(null);

  const under = (kind: string, step: FlowStep, named = false): ReactNode => {
    const of = kind as Kind;
    const ask = stepAsk(flow, of, step);
    if (!ask) return null;
    const driver = stepNotes(ask, doc.presses, t);
    const { key, press } = ask;
    const list = doc.presses[key];
    const { who, nobodyLeft } = whoCounted(list, departments, t, unlistedWords(press, t));
    const name = statusWord(flow, kind, step.key, language) ?? stateWord(step.key);
    const button = pressWords(flow, of, step, press, { t, language, name, giveAct });
    // said in the line itself where the step's two buttons are named alike, else under it
    const outside = press.press === 'outsideDone';
    const twin = outside && sameAsDelivered(flow, button, { t, language });
    const open = () => {
      write.clear();
      setAsked({
        key,
        press,
        record: pressRight(press).sees === 'deliveries.canView' ? 'request' : 'order',
        title: t(twin ? 'flow.who.titleOutside' : 'flow.who.title', { button }),
      });
    };
    return (
      <StepLine
        who={who}
        press={namedPress(step, button, press, named)}
        outside={twin}
        notes={[
          ...(nobodyLeft ? [t('flow.who.nobodyLeft')] : []),
          ...(outside && !twin ? [t('flow.who.outside')] : []),
          ...driver,
        ]}
        // a company with no department has nothing to choose, unless a list is there to take off
        onOpen={departments.length === 0 && list === undefined ? undefined : open}
      />
    );
  };

  const save = async (list: PressList | undefined, at: string) => {
    const presses = Object.fromEntries(
      Object.entries({ ...doc.presses, [at]: list })
        .filter(([step]) => step !== at || list !== undefined)
        .map(([step, held]) => [step, { departments: held!.departments }]),
    );
    const done = await write.run(
      () => api.setClientPresses(code, { presses, version: doc.version }),
      (current) => current && put(current),
    );
    if (done) {
      put(done.doc);
      setAsked(null);
    }
  };

  const sheet = asked && (
    <StepPeople
      key={asked.key}
      title={asked.title}
      record={asked.record}
      departments={departments}
      people={[]}
      kept={{
        people: doc.presses[asked.key]?.people ?? 0,
        without: doc.presses[asked.key]?.without ?? 0,
      }}
      unlisted={unlistedWords(asked.press, t)}
      list={
        doc.presses[asked.key] && {
          departments: doc.presses[asked.key].departments,
          people: [],
          without: [],
        }
      }
      busy={write.busy}
      problem={
        write.outcome === null
          ? undefined
          : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed')
      }
      onSave={(list) => void save(list, asked.key)}
      onClose={() => setAsked(null)}
    />
  );

  /** Who a step's list names, in words; none where the step has no list. */
  const listed = (step: string) => {
    const list = doc.presses[step];
    return list && whoCounted(list, departments, t, '').who;
  };

  return { under, sheet, listed };
}
