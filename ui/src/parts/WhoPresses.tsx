import { type FlowConfig, type Language, type PressList, type PressesDoc } from '@credo/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStateWord } from '../flow';
import type { FlowStep } from '../flowView';
import { type PageProps, useLoad } from '../page';
import { useStaff } from '../sees';
import { settingsAddress } from '../settingsAddress';
import { useSave } from '../useSave';
import {
  blocked,
  namedPress,
  pressPeople,
  stepNotes,
  stepSaid,
  type StepAsk,
  unlistedWords,
  whoSaid,
} from '../whoPresses';
import { StepLine, StepPeople } from './StepPeople';

type Kind = 'order' | 'request';
type Asked = StepAsk & { kind: Kind; title: string; record: Kind };

/**
 * Who presses each step, on the root's page of the company's statuses: the line each step says (`under`,
 * nothing until the lists and the staff are read) and the sheet it opens. A save sends the lists whole over
 * the version read, the other steps' as they stand; where someone else saved first, the page takes theirs and
 * the sheet keeps what was ticked, so that "Lưu" again writes it over them.
 */
export function useWhoPresses(page: PageProps, flow: FlowConfig | undefined, giveAct?: string) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const loaded = useLoad(['flow-presses'], () => api.getPresses(), page);
  const staff = useStaff(page).data;
  const write = useSave<PressesDoc>(page, { refusedOn400: true });
  const [asked, setAsked] = useState<Asked | null>(null);
  const doc = loaded.data;

  const under = (kind: string, step: FlowStep, named = false): ReactNode => {
    const of = kind as Kind;
    const said =
      flow &&
      doc &&
      staff &&
      stepSaid(flow, of, step, doc.presses, { t, language, stateWord, giveAct });
    if (!said) return null;
    const { ask, list, button, twin, title, record } = said;
    const { press } = ask;
    const driver = stepNotes(ask, doc.presses, t);
    const { who, nobodyLeft } = whoSaid(list, staff, t, unlistedWords(press, t));
    const barred = list ? blocked(list, staff, press, ask.driver) : [];
    const notes = [
      ...(nobodyLeft ? [t('flow.who.nobodyLeft')] : []),
      ...(barred.length > 0
        ? [
            t(record === 'order' ? 'flow.who.blockedOrders' : 'flow.who.blockedNotes', {
              count: barred.length,
            }),
          ]
        : []),
      // said in the line itself where the step's two buttons are named alike, else under it
      ...(press.press === 'outsideDone' && !twin ? [t('flow.who.outside')] : []),
      ...driver,
    ];
    return (
      <StepLine
        who={who}
        press={namedPress(step, button, press, named)}
        outside={twin}
        notes={notes}
        rights={
          barred.length === 0
            ? undefined
            : {
                text: t('flow.who.rights'),
                // one person's own page; else where the departments' rights are, or the list of people
                to:
                  barred.length === 1
                    ? `/staff/${barred[0].id}`
                    : staff.setup.departments.length > 0
                      ? settingsAddress('staff')
                      : '/staff',
              }
        }
        onOpen={() => {
          write.clear();
          setAsked({ ...ask, kind: of, record, title });
        }}
      />
    );
  };

  const save = async (list: PressList | undefined, at: Asked, held: PressesDoc) => {
    const { [at.key]: _was, ...others } = held.presses;
    const presses = list ? { ...others, [at.key]: list } : others;
    const done = await write.run(
      () => api.savePresses({ presses, version: held.version }),
      (current) => current && loaded.put(current),
    );
    if (done) {
      loaded.put(done.doc);
      setAsked(null);
    }
  };

  const sheet = asked && doc && staff && (
    <StepPeople
      key={asked.key}
      title={asked.title}
      record={asked.record}
      owner={staff.people.find(({ employee }) => employee.owner)?.employee.name ?? page.user.name}
      departments={staff.setup.departments}
      // the right to see is the same for every press of a kind of record
      people={pressPeople(
        staff,
        asked.record === 'order' ? 'orders.canView' : 'deliveries.canView',
        asked.driver,
      )}
      list={doc.presses[asked.key]}
      unlisted={unlistedWords(asked.press, t)}
      busy={write.busy}
      problem={
        write.outcome === null
          ? undefined
          : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed')
      }
      onSave={(list) => void save(list, asked, doc)}
      onClose={() => setAsked(null)}
    />
  );

  /** Who a step's list names, in words; none where the step has no list. */
  const listed = (step: string) => {
    const list = doc?.presses[step];
    return list && staff ? whoSaid(list, staff, t, '').who : undefined;
  };
  const stepsListed = Object.keys(doc?.presses ?? {});

  return {
    status: loaded.status,
    ready: !!doc,
    reload: loaded.reload,
    under,
    sheet,
    listed,
    stepsListed,
  };
}
