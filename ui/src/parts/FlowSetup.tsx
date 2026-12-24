import {
  checkFlow,
  type ClientFlowReply,
  FLOW_KINDS,
  type Language,
  type SaveClientFlowRequest,
  statusWord,
  unaskedStep,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import { type ComponentProps, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveFlowResult } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { FormMessage } from '../components/molecules/FormMessage';
import { type EditAct, RecordActs } from '../components/molecules/RecordActs';
import { PageHeader, type WayBack } from '../components/organisms/PageHeader';
import { SaveBar } from '../components/organisms/SaveBar';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { ICON_SIZES } from '../design-system/tokens';
import { useCredoWords, usePageWords } from '../flow';
import type { TurnDepartment } from '../flowView';
import { changed, draftOf, type FlowDraft, missing, over, sent } from '../flowEdit';
import type { Refusal } from '../page';
import { useRecordEdit } from '../useRecordEdit';
import { FlowEditor } from './FlowEditor';
import { FlowView } from './FlowView';

/** Both languages: what the console draws, where a company's own languages are not the page's to ask. */
const BOTH: readonly Language[] = ['vi', 'en'];

/** The reason a stored config is refused, in the words of the settings file: the reply names it as `<reason> at <where>`. */
function Refused({ problem }: { problem: string }) {
  const { t } = useTranslation();
  const [why, at = ''] = problem.split(' at ');
  return (
    <FormMessage kind="error">
      {t('settings.file.flow', {
        why: t(`settings.file.flowWhy.${why}`, { defaultValue: why }),
        at,
      })}
    </FormMessage>
  );
}

/** The one thing in the draft that keeps it from being saved, said in the save bar: a name missing or used twice (with the step it is at, which the bar's press opens), a bound the draft is over, or what the check itself refuses of what would be sent. */
function useProblem(
  draft: FlowDraft,
  languages: readonly Language[],
): { text: string; at?: { row: string; name: string } } | null {
  const { t } = useTranslation();
  const kindWord = (kind: string) => t(`flow.kind.${kind}`, { defaultValue: kind });
  const credo = useCredoWords();
  const pageWords = usePageWords();
  const lack = missing(FLOW_KINDS, draft, languages, credo, pageWords)[0];
  if (lack) {
    const status = draft.config.kinds[lack.kind].statuses.find(({ key }) => key === lack.key)!;
    const { word } = status;
    const read = (said: typeof word) =>
      (said[languages[0]] || said.vi || said.en).trim() || t('flow.edit.newStatus');
    const name = read(word);
    return {
      text:
        lack.why === 'twice'
          ? t('flow.edit.nameTwice', { name })
          : lack.why === 'actTwice'
            ? t('flow.edit.actTwice', { name: read(status.act!) })
            : t('flow.edit.nameMissing', { kind: kindWord(lack.kind) }),
      at: { row: `${lack.kind}/${lack.key}`, name },
    };
  }
  const bound = over(FLOW_KINDS, draft)[0];
  if (bound) {
    return {
      text: t(`flow.edit.over.${bound.what}`, {
        max: bound.max,
        count: bound.count,
        kind: kindWord(bound.kind),
      }),
    };
  }
  const checked = checkFlow(FLOW_KINDS, sent(FLOW_KINDS, draft));
  if (!('problem' in checked)) return null;
  return {
    text: t('settings.file.flow', {
      why: t(`settings.file.flowWhy.${checked.problem}`, { defaultValue: checked.problem }),
      at: checked.at,
    }),
  };
}

/** What the save says of a list it puts out of use: a step that has its own (`limited`) named anew as where a
 * give lands, whose list is asked no more. The list stays stored; none where nothing changes so. */
function useGivenNote(
  start: ClientFlowReply['flow'],
  draft: FlowDraft,
  limited: readonly string[],
): string | null {
  const { t, i18n } = useTranslation();
  const flow = sent(FLOW_KINDS, draft);
  const step = unaskedStep(flow);
  if (step === undefined || step === unaskedStep(start) || !limited.includes(step)) return null;
  const key = step.slice('order/'.length);
  // a give names one of the company's own statuses, and each has its word
  const name = statusWord(flow, 'order', key, i18n.language as Language)!;
  return t('flow.edit.givenLimited', { name });
}

/** The edit's boxes over the config as it was read: a draft that is the page's own, the save bar while something changed or the stored config is refused. */
function FlowEdit({
  start,
  refused,
  busy,
  languages,
  departments,
  stockKept,
  keys,
  limited,
  onSave,
  onUndo,
}: {
  limited: readonly string[];
  start: ClientFlowReply['flow'];
  refused: boolean;
  busy: boolean;
  languages: readonly Language[];
  departments: readonly TurnDepartment[];
  stockKept: boolean;
  keys: boolean;
  onSave: (flow: SaveClientFlowRequest['flow']) => void;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(() => draftOf(start));
  const [open, setOpen] = useState<string | null>(null);
  const [request, setRequest] = useState<{ row: string } | null>(null);
  const problem = useProblem(draft, languages);
  const note = useGivenNote(start, draft, limited);
  const kinds = changed(FLOW_KINDS, start, draft);
  // A stored config the check refuses can be saved over, mended by the page, with nothing touched.
  const fields = kinds.length > 0 || !refused ? kinds : Object.keys(FLOW_KINDS);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (problem === null) onSave(sent(FLOW_KINDS, draft));
  };
  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        <FlowEditor
          draft={draft}
          onChange={setDraft}
          open={open}
          onOpen={setOpen}
          languages={languages}
          request={request}
          stored={start}
          departments={departments}
          stockKept={stockKept}
          keys={keys}
        />
        {note !== null && <FormMessage kind="warning">{note}</FormMessage>}
        {fields.length > 0 && (
          <SaveBar
            fields={fields.map((kind) => t(`flow.kind.${kind}`, { defaultValue: kind }))}
            problem={problem?.text ?? null}
            problemAct={
              problem?.at
                ? {
                    label: t('flow.edit.open'),
                    name: t('flow.edit.openStep', { name: problem.at.name }),
                    onPress: () => {
                      const { row } = problem.at!;
                      setOpen(row);
                      setRequest({ row });
                    },
                  }
                : undefined
            }
            count={false}
            busy={busy}
            onUndo={onUndo}
          />
        )}
      </Stack>
    </form>
  );
}

/**
 * A company's statuses, moves and rules, read and edited, for the root's app and credo's console alike: the head
 * (with "Edit", a phone's pencil, and "Cancel" while editing), the reason a stored config is refused, what a save came
 * to, then the map as read or the editor over a draft with its save bar. The caller reads the config and sends the
 * save; a save that is not done keeps what was typed, and a newer config met is drawn at the reload's press.
 */
export function FlowSetup({
  head,
  doc,
  keys = false,
  languages = BOTH,
  departments = [],
  stockKept = true,
  under,
  limited = [],
  page,
  save,
  put,
}: {
  /** The steps with a list of who presses, for what a save says of one put out of use. */
  limited?: readonly string[];
  head: { title: string; back?: WayBack; tag?: string | undefined };
  doc: ClientFlowReply;
  /** Each status's key beside its word, for the one who writes the file (the console). */
  keys?: boolean;
  /** The languages the company uses, one name box for one: both where the page does not ask (the console). */
  languages?: readonly Language[];
  /** The company's departments, whose turn a status may be; none where the page does not know them (the console). */
  departments?: readonly TurnDepartment[];
  /** Whether the company keeps stock; where it does not, the page names no goods and the stored table is kept as it is. Kept where the page does not know (the console). */
  stockKept?: boolean;
  /** A line under each step of the read page; none where the page adds none (the console). */
  under?: ComponentProps<typeof FlowView>['under'];
  page: Refusal;
  save: (request: SaveClientFlowRequest) => Promise<SaveFlowResult>;
  /** Keeps a config a save answered, or a conflict met, as the page's own. */
  put: (doc: ClientFlowReply) => void;
}) {
  const { t } = useTranslation();
  const record = useRecordEdit<ClientFlowReply>(page, doc, { refusedOn400: true });
  const editing = record.editing;
  const edit: EditAct = {
    editing,
    edit: t('person.edit'),
    stop: t('person.stopEdit'),
    onEdit: () => record.edit(true),
    onStop: () => record.edit(false),
  };
  const drawn = record.drawn ?? doc;
  return (
    <Stack gap="lg">
      <PageHeader
        title={head.title}
        tag={head.tag}
        back={head.back}
        phoneAct={
          editing ? (
            <ActionButton meaning="quiet" onClick={edit.onStop}>
              {edit.stop}
            </ActionButton>
          ) : (
            <IconAction
              accent
              label={edit.edit}
              icon={<IconPencil size={ICON_SIZES.bar} />}
              onClick={edit.onEdit}
            />
          )
        }
        actions={<RecordActs acts={[]} edit={edit} />}
      />
      {doc.problem !== undefined && !editing && <Refused problem={doc.problem} />}
      <SaveMessage
        outcome={record.outcome}
        words={{
          saved: t('settings.savedMark'),
          failed: t('setup.saveFailed'),
          forbidden: t('setup.saveFailed'),
          refused: t('flow.edit.refused'),
          conflict: t('setup.conflict'),
          reload: t('setup.conflictReload'),
        }}
        onReload={record.reload}
      />
      {editing ? (
        <>
          {drawn.problem !== undefined && <Refused problem={drawn.problem} />}
          <FlowEdit
            key={record.formKey}
            start={drawn.flow}
            refused={drawn.problem !== undefined}
            busy={record.saving}
            languages={languages}
            departments={departments}
            stockKept={stockKept}
            keys={keys}
            limited={limited}
            onSave={(flow) =>
              void record.save(() => save({ flow, version: drawn.version }), {
                put,
                onConflict: put,
              })
            }
            onUndo={() => record.edit(false)}
          />
        </>
      ) : (
        <FlowView
          config={doc.flow}
          keys={keys}
          departments={departments}
          stockKept={stockKept}
          under={under}
        />
      )}
    </Stack>
  );
}
