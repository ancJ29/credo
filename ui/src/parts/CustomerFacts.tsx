import {
  type CustomerDoc,
  customerPlaces,
  type CustomField,
  fromPhoto,
  phoneShown,
  pointOf,
  usualPlaceOf,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { FieldLabel } from '../components/atoms/FieldLabel';
import { RecordFacts } from '../components/organisms/RecordFacts';
import { TYPE } from '../design-system/tokens';
import { textIn } from '../listSheet';
import { PhotoPlaceLine } from './PhotoPlaceLine';
import { AddressLine, heldGroups, useAddressFact, useOwnGroup } from './RecordCells';

/** A customer read from 768, in one card: the phone, the address with its map, the note, the other delivery addresses
 * and the company's own fields. The name and the code are the head's. */
export function CustomerFacts({
  customer,
  fields,
  usualPlaces,
}: {
  customer: CustomerDoc['record'];
  /** The company's own fields of its customers. */
  fields: readonly CustomField[];
  /** Whether one of the other addresses may be the usual one for deliveries. */
  usualPlaces: boolean;
}) {
  const { t } = useTranslation();
  const addressFact = useAddressFact();
  const ownGroup = useOwnGroup();
  const phone = textIn(customer.extra['phone']);
  const note = textIn(customer.extra['note']);
  const others = customerPlaces(customer).filter((place) => place.id !== undefined);
  const usual = usualPlaces ? usualPlaceOf(customer)?.id : undefined;
  return (
    <RecordFacts
      groups={heldGroups([
        {
          key: 'contact',
          facts: [
            phone !== '' && {
              key: 'phone',
              label: t('lists.columns.phone'),
              value: phoneShown(phone),
            },
            addressFact(
              customer,
              fromPhoto(customer.extra, pointOf(customer.extra)) && <PhotoPlaceLine />,
              t('lists.columns.address'),
            ),
            note !== '' && {
              key: 'note',
              wide: true,
              label: t('lists.customers.note'),
              value: note,
            },
          ],
        },
        {
          key: 'places',
          facts: [
            others.length > 0 && {
              key: 'places',
              full: true,
              node: (
                <Stack gap={2}>
                  <FieldLabel>{t('places.others')}</FieldLabel>
                  <Stack gap="xs">
                    {others.map((place) => (
                      <div key={place.id}>
                        <AddressLine
                          extra={{
                            address: place.address,
                            mapUrl: place.mapUrl ?? '',
                            ...pointOf(place),
                          }}
                        />
                        {fromPhoto(customer.extra, pointOf(place)) && <PhotoPlaceLine />}
                        {place.id === usual && <Text {...TYPE.caption}>{t('places.usual')}</Text>}
                      </div>
                    ))}
                  </Stack>
                </Stack>
              ),
            },
          ],
        },
        ownGroup([{ fields, extra: customer.extra }]),
      ])}
    />
  );
}
