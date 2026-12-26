import { clientAddress, phoneShown } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { CopyCard } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';

/** The company an approval made, as the sheet names it: its name and code, her own name and phone. */
export type ApprovedCompany = {
  name: string;
  code: string;
  contactName: string;
  contactPhone: string;
};

/**
 * What the operator sends the owner of a company that signed itself up, once the approval made it: the
 * sign-in link, her phone as the sign-in name and the first password the server made, each to copy,
 * until "Done". The password is read once: nothing keeps it after the sheet closes. An older BFF answers
 * none (`password` null), and then the row is left out.
 */
export function ApprovedSheet({
  company,
  password,
  onDone,
}: {
  company: ApprovedCompany;
  password: string | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const rows = [
    {
      value: clientAddress(window.location.origin, company.code),
      label: t('operator.copy'),
      about: t('operator.link'),
      field: t('operator.link'),
    },
    {
      value: phoneShown(company.contactPhone),
      label: t('operator.copy'),
      about: t('operator.ownerPhone'),
      field: t('operator.ownerPhone'),
    },
    ...(password === null
      ? []
      : [
          {
            value: password,
            label: t('operator.copy'),
            about: t('operator.firstPassword'),
            field: t('operator.firstPassword'),
          },
        ]),
  ];
  return (
    <Dialog
      opened
      sheet
      onClose={onDone}
      hold={password !== null}
      title={t('operator.approvedTitle', { name: company.name })}
      subject={company.code}
      acts={{ main: { label: t('parts.done'), onClick: onDone } }}
    >
      <Stack>
        <Text>{t('operator.approvedIntro', { contactName: company.contactName })}</Text>
        <CopyCard rows={rows} />
      </Stack>
    </Dialog>
  );
}
