import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { PhoneText } from '../components/molecules/PhoneText';

/** The numbers the samples hold, as a person would type, paste or have them stored: nothing of the data set is imported here, the app's bundle holds this file in the gallery's chunk. */
const TYPED = '0912345678';
const PASTED = '+84 912 345 678';
const SHORT = '091234';
const STORED = '0903 111 001';

/** A phone box that holds its own value, as a screen would. */
function Box({ start, showError }: { start: string; showError?: boolean }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(start);
  return (
    <Stack w={394} maw="100%">
      <PhoneInput
        label={t('person.phone')}
        value={value}
        onChange={setValue}
        showError={showError}
      />
    </Stack>
  );
}

export const PhoneInputStates: { name: string; node: React.ReactNode }[] = [
  { name: 'Empty', node: <Box start="" /> },
  { name: 'Typed', node: <Box start={TYPED} /> },
  { name: 'Pasted with +84, read as 0', node: <Box start={PASTED} /> },
  { name: 'Too short, said once the form was sent', node: <Box start={SHORT} showError /> },
];

export const PhoneTextStates: {
  name: string;
  node: React.ReactNode;
  phone?: true;
}[] = [
  { name: 'On a PC: the number alone', node: <PhoneText phone={TYPED} /> },
  { name: 'On a phone: with the call button', node: <PhoneText phone={STORED} />, phone: true },
  { name: 'Inside a row that is one press', node: <PhoneText phone={PASTED} withoutCall /> },
  { name: 'No number', node: <PhoneText phone="" /> },
];
