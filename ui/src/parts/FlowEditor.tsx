import {
  DEFAULT_FLOW,
  FLOW_KINDS,
  FLOW_LIMITS,
  type FlowConfig,
  type Language,
  statusStages,
  statusWord,
} from '@credo/shared';
import { Checkbox, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsSection } from '../components/atoms/SettingsSection';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { OpenableRow } from '../components/molecules/OpenableRow';
import { RowList } from '../components/organisms/RowList';
import { TYPE } from '../design-system/tokens';
import { useStateWord } from '../flow';
import {
  addStatus,
  canAdd,
  changed,
  declaredRule,
  type FlowDraft,
  goodsAllowed,
  goodsOf,
  hasOwnStatuses,
  holds,
  keepGoods,
  keepsGoods,
  missing,
  offered,
  removeStatus,
  renameStatus,
  setGoods,
  setMove,
  setRule,
  settled,
  toDefault,
  toll,
} from '../flowEdit';
import { flowRows, type FlowRow } from '../flowView';
import { DeleteButton } from './DeleteButton';

/** A status of a kind, as the editor names its row: `kind/key`. */
const rowOf = (kind: string, key: string) => `${kind}/${key}`;

/** The draft's words for a status in a language: the company's, the other language's where this one is empty, else none. */
function wordIn(config: FlowConfig, kind: string, key: string, language: Language) {
  const other = language === 'vi' ? 'en' : 'vi';
  return (
    statusWord(config, kind, key, language)?.trim() ||
    statusWord(config, kind, key, other)?.trim() ||
    undefined
  );
}

/** Where the order's goods are at one status: the word its stage allows as a choice, one word alone as a line. */
function GoodsChoice({
  draft,
  kind,
  status,
  onChange,
}: {
  draft: FlowDraft;
  kind: string;
  status: string;
  onChange: (next: FlowDraft) => void;
}) {
  const { t } = useTranslation();
  const allowed = goodsAllowed(FLOW_KINDS, draft, kind, status)!;
  const word = (one: string) => t(`flow.goods.${one}`, { defaultValue: one });
  return allowed.length === 1 ? (
    <Text>{t('flow.edit.goodsFixed', { word: word(allowed[0]) })}</Text>
  ) : (
    <Select
      label={t('flow.edit.goodsAt')}
      allowDeselect={false}
      value={goodsOf(FLOW_KINDS, draft, kind, status)}
      data={allowed.map((one) => ({ value: one, label: word(one) }))}
      onChange={(one) => onChange(setGoods(FLOW_KINDS, draft, kind, status, String(one)))}
    />
  );
}

/** What one open status holds: its two names, where it is reached from, which other statuses of its stage may follow it, and where it sends the linked record. */
function StatusPanel({
  draft,
  config,
  kind,
  row,
  nameOf,
  asked,
  onAsk,
  onChange,
  onRemove,
}: {
  draft: FlowDraft;
  config: FlowConfig;
  kind: string;
  row: FlowRow;
  nameOf: (kind: string, key: string) => string;
  asked: boolean;
  onAsk: () => void;
  onChange: (next: FlowDraft) => void;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation();
  const stateWord = useStateWord();
  const { key } = row;
  const own = Object.hasOwn(FLOW_KINDS[kind as keyof typeof FLOW_KINDS].stands, key);
  const fresh = draft.fresh.includes(rowOf(kind, key));
  const word = draft.config.kinds[kind]?.statuses.find((one) => one.key === key)?.word ?? {
    vi: '',
    en: '',
  };
  const problem = missing(FLOW_KINDS, draft).find((one) => one.kind === kind && one.key === key);
  const placeholder = (language: Language) =>
    own ? i18n.getFixedT(language)(`orders.state.${key}`, { defaultValue: stateWord(key) }) : '';
  const name = (language: Language) => (event: { currentTarget: { value: string } }) =>
    onChange(
      renameStatus(FLOW_KINDS, draft, kind, key, {
        ...word,
        [language]: event.currentTarget.value,
      }),
    );
  const from = config.kinds[kind]?.moves.filter(([, to]) => to === key).map(([one]) => one) ?? [];
  const others = flowRows(FLOW_KINDS, config, kind).filter(
    (one) => one.stage === row.stage && one.key !== key,
  );
  const offer = useMemo(() => offered(FLOW_KINDS, draft, kind, key), [draft, kind, key]);
  const link = FLOW_KINDS[kind as keyof typeof FLOW_KINDS].link.kind;
  // a line only where the kinds' declaration gives one answer and what is offered now agrees
  const only =
    offer && declaredRule(FLOW_KINDS, kind, row.stage) !== null && offer.choices.length === 1
      ? offer.choices[0].to
      : null;
  const error = (why: 'name' | 'twice') =>
    problem?.why === why && (why === 'twice' || asked)
      ? why === 'twice'
        ? t('flow.edit.nameTwice')
        : t('flow.edit.nameMissing', { kind: t(`flow.kind.${kind}`, { defaultValue: kind }) })
      : undefined;
  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        <TextInput
          label={t('setup.ownNameVi')}
          maxLength={FLOW_LIMITS.name}
          placeholder={placeholder('vi')}
          value={word.vi}
          error={error('name') ?? error('twice')}
          onBlur={onAsk}
          onChange={name('vi')}
        />
        <TextInput
          label={t('setup.ownNameEn')}
          maxLength={FLOW_LIMITS.name}
          placeholder={placeholder('en')}
          value={word.en}
          onBlur={onAsk}
          onChange={name('en')}
        />
      </SimpleGrid>
      <Text {...TYPE.caption}>{t('flow.edit.nameHint')}</Text>
      {from.length > 0 && (
        <Text {...TYPE.caption}>
          {t('flow.edit.from', { names: from.map((one) => nameOf(kind, one)).join(', ') })}
        </Text>
      )}
      {others.length > 0 && (
        <Stack gap="xs" role="group" aria-label={`${t('flow.moves')}: ${nameOf(kind, key)}`}>
          <Text {...TYPE.groupLabel}>{t('flow.moves')}</Text>
          {others.map((other) => {
            const reason = holds(FLOW_KINDS, draft, kind, key, other.key);
            return (
              <Checkbox
                key={other.key}
                label={nameOf(kind, other.key)}
                description={
                  reason === null
                    ? undefined
                    : t(reason === 'rule' ? 'flow.edit.heldRule' : 'flow.edit.heldOnly')
                }
                checked={config.kinds[kind]?.moves.some(
                  ([one, two]) => one === key && two === other.key,
                )}
                disabled={reason !== null}
                onChange={(event) =>
                  onChange(
                    setMove(FLOW_KINDS, draft, kind, key, other.key, event.currentTarget.checked),
                  )
                }
              />
            );
          })}
        </Stack>
      )}
      {offer && only !== null && (
        <Text>
          {t('flow.edit.ruleFixed', {
            kind: t(`flow.of.${link}`, { defaultValue: link }),
            status: nameOf(link, only),
          })}
        </Text>
      )}
      {offer && only === null && (
        <Stack gap="xs">
          <Select
            label={t('flow.edit.rule', { kind: t(`flow.of.${link}`, { defaultValue: link }) })}
            allowDeselect={false}
            value={offer.now ?? ''}
            data={offer.choices.map(({ to, circle }) => ({
              value: to ?? '',
              label: to === null ? t('flow.edit.ruleKeep') : nameOf(link, to),
              disabled: circle,
            }))}
            onChange={(to) => onChange(setRule(FLOW_KINDS, draft, kind, key, to || null))}
          />
          {offer.choices.some((one) => one.circle) && (
            <Text {...TYPE.caption}>{t('flow.edit.ruleCircle')}</Text>
          )}
        </Stack>
      )}
      {goodsAllowed(FLOW_KINDS, draft, kind, key) && (
        <GoodsChoice draft={draft} kind={kind} status={key} onChange={onChange} />
      )}
      {!own && (
        <DeleteButton
          name={nameOf(kind, key)}
          label={`${t('setup.remove')} ${nameOf(kind, key)}`}
          plain={fresh}
          onDelete={onRemove}
        />
      )}
    </Stack>
  );
}

/**
 * A company's statuses, which may follow which, and what each does to the linked record, changed in place: a
 * section a kind, under a small heading a stage, a row a status that opens to its two names, where it is
 * reached from, a tick for each other status of its stage that may follow it and, where a record could be
 * found, a choice of where the linked record goes when this one is reached. It draws the draft with what the
 * check asks for already added (a way a rule needs stays ticked, with its reason), and nothing is saved here:
 * the page holds the draft and says what a save came to.
 */
export function FlowEditor({
  draft,
  onChange,
  open,
  onOpen,
  asked = [],
}: {
  draft: FlowDraft;
  onChange: (next: FlowDraft) => void;
  /** The status that is open, as `kind/key`, or none. */
  open: string | null;
  onOpen: (row: string | null) => void;
  /** Statuses (as `kind/key`) whose names the person has already left, so that a name missing is said at once. */
  asked?: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const [said, setSaid] = useState<string[]>([]);
  const [left, setLeft] = useState<readonly string[]>(asked);
  const config = useMemo(() => settled(FLOW_KINDS, draft), [draft]);
  const nameOf = (kind: string, key: string) =>
    wordIn(config, kind, key, language) ??
    (draft.fresh.includes(rowOf(kind, key)) ? t('flow.edit.newStatus') : stateWord(key));
  const isDefault = changed(FLOW_KINDS, DEFAULT_FLOW, draft).length === 0;

  const add = (kind: string, stage: string) => {
    const next = addStatus(FLOW_KINDS, draft, kind, stage);
    onChange(next);
    onOpen(next.fresh.at(-1)!);
    setSaid([]);
  };
  const remove = (kind: string, key: string) => {
    const was = draft.fresh.includes(rowOf(kind, key));
    const gone = toll(FLOW_KINDS, draft, kind, key);
    const stage = statusStages(FLOW_KINDS, config, kind).get(key)!;
    const name = nameOf(kind, key);
    setSaid([
      was
        ? t('flow.edit.removedNew', { name })
        : t('flow.edit.removed', { name, ...gone, to: nameOf(kind, stage) }),
    ]);
    onChange(removeStatus(FLOW_KINDS, draft, kind, key));
    onOpen(null);
  };

  return (
    <Stack gap="lg">
      {said.length > 0 && (
        <FormMessage kind="info" onClose={() => setSaid([])}>
          {said.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </FormMessage>
      )}
      {Object.keys(FLOW_KINDS).map((kind) => {
        const rows = flowRows(FLOW_KINDS, config, kind);
        const stages = [...new Set(rows.map((row) => row.stage))];
        return (
          <SettingsSection
            key={kind}
            title={t(`flow.kind.${kind}`, { defaultValue: kind })}
            id={kind}
            split
          >
            <Stack gap="md">
              {FLOW_KINDS[kind as keyof typeof FLOW_KINDS].goods !== undefined && (
                <Checkbox
                  label={t('flow.edit.goodsKeep')}
                  checked={keepsGoods(draft, kind)}
                  onChange={(event) => {
                    onChange(keepGoods(FLOW_KINDS, draft, kind, event.currentTarget.checked));
                    setSaid([
                      t(event.currentTarget.checked ? 'flow.edit.goodsOn' : 'flow.edit.goodsOff'),
                    ]);
                  }}
                />
              )}
              {stages.map((stage) => {
                const here = rows.filter((row) => row.stage === stage);
                return (
                  <Stack key={stage} gap="xs">
                    <Text {...TYPE.groupLabel}>{stateWord(stage)}</Text>
                    <RowList
                      empty=""
                      rows={here.map((row) => {
                        const id = rowOf(kind, row.key);
                        const name = nameOf(kind, row.key);
                        return (
                          <OpenableRow
                            key={id}
                            name={name}
                            note={
                              row.moves.length > 0
                                ? t(
                                    row.moves.length === 1 ? 'flow.edit.waysOne' : 'flow.edit.ways',
                                    {
                                      count: row.moves.length,
                                    },
                                  )
                                : undefined
                            }
                            open={open === id}
                            onToggle={() => onOpen(open === id ? null : id)}
                            openLabel={t('setup.edit', { name })}
                          >
                            <StatusPanel
                              draft={draft}
                              config={config}
                              kind={kind}
                              row={row}
                              nameOf={nameOf}
                              asked={left.includes(id)}
                              onAsk={() => setLeft((was) => [...new Set([...was, id])])}
                              onChange={onChange}
                              onRemove={() => remove(kind, row.key)}
                            />
                          </OpenableRow>
                        );
                      })}
                      addLabel={
                        canAdd(FLOW_KINDS, draft, kind, stage) ? t('flow.edit.add') : undefined
                      }
                      onAdd={() => add(kind, stage)}
                    />
                  </Stack>
                );
              })}
            </Stack>
          </SettingsSection>
        );
      })}
      {!isDefault && (
        <div>
          <ActionButton
            meaning="other"
            onClick={() => {
              onChange(toDefault(draft));
              onOpen(null);
              const said = [
                Object.keys(FLOW_KINDS).some((kind) => keepsGoods(draft, kind))
                  ? t('flow.edit.goodsOff')
                  : null,
                hasOwnStatuses(FLOW_KINDS, draft) ? t('flow.edit.defaultOwn') : null,
              ].filter((one): one is string => one !== null);
              setSaid(said);
            }}
          >
            {t('flow.edit.default')}
          </ActionButton>
        </div>
      )}
    </Stack>
  );
}
