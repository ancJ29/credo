import { Fragment } from 'react';

/** A web address cut where it may break: after each "/", "?" or "=", never inside a word or after a hyphen. */
const addressParts = (address: string) => address.match(/[^/?=]*[/?=]?/g)!.filter(Boolean);

/** A company's web address at the size of the text around it, broken only after "/", "?" or "=": each piece stays whole on one line, so a line ends between pieces. `lead` is the words that go before it, on the same line. */
export function WebAddress({ address, lead }: { address: string; lead?: string }) {
  return (
    <span data-web-address>
      {lead}
      {addressParts(address).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          <span style={{ whiteSpace: 'nowrap' }}>{part}</span>
        </Fragment>
      ))}
    </span>
  );
}
