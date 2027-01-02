import { isWalkIn, type Language, type OrderCustomer, phoneShown, isUnnamed } from '@credo/shared';
import { Anchor, Group, Text } from '@mantine/core';
import { IconMapPin } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Caption } from '../components/atoms/Caption';
import { PersonName } from '../components/atoms/PersonName';
import { Tag } from '../components/atoms/Tag';
import type { Fact, FactGroup } from '../components/organisms/RecordFacts';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { NothingYet } from './NothingYet';
import { textIn } from '../listSheet';
import type { PageProps } from '../page';
import { initialsOf } from './OrderHead';
import { mapOf, buyerCalled } from './OrderParts';
import { customerPathFor } from './personPaths';
import { ownHeld, type OwnSource, RecordOwn } from './RecordOwn';
import classes from './RecordCells.module.css';

/** Up to this many own values stand each in a cell of the card; more stand in one fold inside it. */
const OWN_CELLS = 8;

/** The customer as a record's card names them: their circle of letters, their name (a link where the reader may open
 * them) and the phone as text after it; a walk-in buyer is marked, and anybody else with no way to be reached is said so. */
export function CustomerFact({ page, customer }: { page: PageProps; customer: OrderCustomer }) {
  const { t } = useTranslation();
  const phone = textIn(customer.extra['phone']);
  const called = buyerCalled(t, customer);
  return (
    <Group gap="xs" wrap="nowrap" align="flex-start">
      <div aria-hidden className={classes.letters}>
        {initialsOf(called.name)}
      </div>
      <Group gap="xs" className={classes.words}>
        <Text {...TYPE.bodyStrong} component="span">
          <PersonName name={called.name} to={customerPathFor(page.user, customer)} />
        </Text>
        {called.tag && <Tag>{called.tag}</Tag>}
        {phone !== '' && (
          // a buyer with no name: the phone on a line of its own
          <Text component="span" w={isUnnamed(customer) ? '100%' : undefined}>
            {phoneShown(phone)}
          </Text>
        )}
        {!isWalkIn(customer) && phone === '' && mapOf(customer.extra) === '' && (
          <Caption>{t('contact.none')}</Caption>
        )}
      </Group>
    </Group>
  );
}

/** An address as a record's card reads it: its words whole and the way to the map of `extra` right after them, `under`
 * them what else is said of it. */
export function AddressLine({
  extra,
  under,
}: {
  extra: Record<string, unknown>;
  under?: ReactNode;
}) {
  const { t } = useTranslation();
  const map = mapOf(extra);
  return (
    <div className={classes.address}>
      <Text component="span" size="sm">
        {textIn(extra['address'])}
      </Text>
      {map !== '' && (
        <Anchor
          href={map}
          target="_blank"
          rel="noopener noreferrer"
          size="sm"
          className={classes.map}
        >
          <IconMapPin size={ICON_SIZES.inline} aria-hidden />
          {t('myDeliveries.mapButton')}
        </Anchor>
      )}
      {under && <div className={classes.under}>{under}</div>}
    </div>
  );
}

/** The cell of the address a record goes to, two columns wide, named `label` where it is not where goods go; none where
 * the customer has no address and no way to a map. */
export function useAddressFact() {
  const { t } = useTranslation();
  return (
    customer: Pick<OrderCustomer, 'extra'>,
    under?: ReactNode,
    label?: string,
  ): Fact | false => {
    if (textIn(customer.extra['address']) === '' && mapOf(customer.extra) === '') return false;
    return {
      key: 'address',
      wide: true,
      label: label ?? t('orders.addressHeading'),
      children: <AddressLine extra={customer.extra} under={under} />,
    };
  };
}

/** A card's groups, or where none holds a cell or a press, the one line that says there is nothing yet. */
export const heldGroups = (groups: readonly FactGroup[]): readonly FactGroup[] =>
  groups.some(({ facts, foot }) => !!foot || facts.some(Boolean))
    ? groups
    : [{ key: 'none', facts: [{ key: 'none', full: true, node: <NothingYet /> }] }];

/** The group of a record's own values in its card: a cell for each that holds one, more than `OWN_CELLS` in one fold,
 * and under them the quiet press that changes them, which stands alone where none is held. */
export function useOwnGroup() {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    sources: readonly OwnSource[],
    act?: { words: string; onPress: () => void },
  ): FactGroup => {
    const held = sources.flatMap(({ fields, extra }, at) =>
      ownHeld(fields, extra, language).map((one) => ({ ...one, at })),
    );
    return {
      key: 'own',
      facts:
        held.length > OWN_CELLS
          ? [{ key: 'own', full: true, node: <RecordOwn sources={sources} /> }]
          : held.map(({ field, value, at }) => ({
              key: `${at}:${field.key}`,
              label: field.label[language],
              value,
              badge: field.kind === 'choice',
            })),
      foot: act && (
        <div className={classes.flush}>
          <ActionButton meaning="quiet" onClick={act.onPress}>
            {act.words}
          </ActionButton>
        </div>
      ),
    };
  };
}
