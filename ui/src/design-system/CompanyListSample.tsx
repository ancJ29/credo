import { ALL_SHOWN, NO_PICTURES } from '@credo/shared';
import { Stack } from '@mantine/core';
import { CompanyList } from '../parts/CompanyList';
import { PALETTES } from './palettes';
import { SAMPLES, useLanguage } from './samples';

/** A company's page as the console draws it: the root may set seven of the eleven sections ("Root" on them), a sample company in the gallery's own words and colour, with the sign-in methods read and the server it is on. */
export function CompanyListSample() {
  const words = SAMPLES[useLanguage()];
  return (
    <Stack p="md">
      <CompanyList
        client={{ code: 'sample-shop', name: words.shop, madeAt: null, link: '#' }}
        methods={{ code: true, email: false, qr: true, passkey: false }}
        settings={{
          config: {
            name: words.shop,
            colour: PALETTES[1].shades[7],
            whiteHeader: false,
            whiteMenu: false,
            menuIcons: false,
            languages: ['vi', 'en'],
            defaultLanguage: 'vi',
            formattedName: '',
            description: '',
            prices: false,
          },
          version: 'sample',
          pictures: NO_PICTURES,
        }}
        shown={{ ...ALL_SHOWN, staff: false, customers: false, products: false, flow: false }}
      />
    </Stack>
  );
}
