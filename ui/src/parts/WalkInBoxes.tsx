import { ADDRESS_MAX, NAME_MAX, type OrderDoc } from '@credo/shared';
import { Box, Stack, Textarea, TextInput } from '@mantine/core';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { oneLineBox } from '../oneLineBox';
import type { PageProps } from '../page';
import { pinAlone, pinOn } from '../pin';
import { MapBox } from './MapBox';
import { type Buyer, buyerOf } from './orderFormState';
import { PinPlace } from './PinPlace';

/** The walk-in buyer's boxes of the order form: the name, the phone, the address and its pin, the map link. */
export function WalkInBoxes({
  page,
  doc,
  buyer,
  setBuyer,
  nameBox,
  mayUnnamed,
  left,
  onLeft,
  urlAlone,
}: {
  page: PageProps;
  /** The order the form was drawn from. */
  doc: OrderDoc | null;
  buyer: Buyer;
  setBuyer: Dispatch<SetStateAction<Buyer>>;
  nameBox: RefObject<HTMLInputElement | null>;
  /** A walk-in may be saved with a phone and no name. */
  mayUnnamed: boolean;
  /** The name and phone boxes were left: what they lack is said from then on. */
  left: boolean;
  onLeft: () => void;
  /** A map link stands with no address. */
  urlAlone: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      <Box
        display="contents"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) onLeft();
        }}
      >
        <TextInput
          ref={nameBox}
          label={t('orders.walkInName')}
          required={!mayUnnamed}
          maxLength={NAME_MAX}
          value={buyer.name}
          onChange={(event) => setBuyer({ ...buyer, name: event.currentTarget.value })}
        />
        <PhoneInput
          label={t('lists.columns.phone')}
          required={mayUnnamed && buyer.name.trim() === ''}
          value={buyer.phone}
          onChange={(phoneText) => setBuyer({ ...buyer, phone: phoneText })}
          {...(mayUnnamed && left && buyer.name.trim() === '' && buyer.phone === ''
            ? { error: t('orders.walkInNeeds') }
            : {})}
        />
      </Box>
      <Textarea
        label={t('lists.columns.address')}
        maxLength={ADDRESS_MAX}
        error={
          pinOn(page) && pinAlone(buyer.address, buyer.pin) ? t('pin.needsAddress') : undefined
        }
        {...oneLineBox(buyer.address, (address) => setBuyer({ ...buyer, address }))}
      />
      <PinPlace
        on={pinOn(page)}
        address={buyer.address}
        pin={buyer.pin}
        onPin={(pin) => setBuyer({ ...buyer, pin })}
        onAddress={(address) => setBuyer((was) => ({ ...was, address }))}
        saved={buyerOf(doc?.record.customer).pin}
      />
      <MapBox
        value={buyer.mapUrl}
        onChange={(mapUrl) => setBuyer({ ...buyer, mapUrl })}
        tried
        alone={urlAlone}
        pins={{
          on: pinOn(page),
          address: buyer.address,
          pin: buyer.pin,
          onPin: (pin) => setBuyer((was) => ({ ...was, pin })),
        }}
      />
    </Stack>
  );
}
