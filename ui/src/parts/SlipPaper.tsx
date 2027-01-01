import { phoneShown } from '@credo/shared';
import { Fragment, type Ref, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { priceOf } from '../number';
import type { SlipShop } from '../page';
import type { Slip } from '../slip';
import { PicksTable } from '../components/molecules/PicksTable';
import classes from './SlipPaper.module.css';

/** The empty ruled rows the paper of a note with no lines leaves to be written by hand: under the customer's words, and
 * with none. */
const BLANK_ROWS = { words: 6, none: 8 };

/** The paper slips that go with the goods, one to a page, in the company's language: the shop, the note, who it goes to, what is in the parcel and two places to sign. Hidden on the screen; the press that draws it prints it (`useSlips`). */
export function SlipPaper({
  shop,
  slips,
  ref,
}: {
  shop: SlipShop;
  slips: readonly Slip[];
  ref?: Ref<HTMLDivElement>;
}) {
  const { i18n } = useTranslation();
  const t = i18n.getFixedT(shop.language);
  // A logo that fails is left out, and the name stands.
  const [lost, setLost] = useState(false);
  const figure = (amount: number | undefined) =>
    amount === undefined ? '' : priceOf(amount, shop.language);
  const money = (amount: number) => t('orders.money', { amount: figure(amount) });
  const said = (label: string, value: string) => `${label}: ${value}`;
  const phone = shop.phone ? phoneShown(shop.phone) : '';
  return (
    <div ref={ref} className={classes.paper} data-slip-paper="" lang={shop.language}>
      {slips.map((slip) => (
        <div key={slip.id} className={classes.slip}>
          <div className={classes.shop}>
            {shop.logo !== null && !lost && (
              <img className={classes.logo} src={shop.logo} alt="" onError={() => setLost(true)} />
            )}
            <div>
              <div className={classes.name}>{shop.name}</div>
              {shop.address && <div>{shop.address}</div>}
              {phone && <div className={classes.whole}>{said(t('slip.tel'), phone)}</div>}
            </div>
          </div>
          <div className={classes.title}>{t('slip.title')}</div>
          <div className={classes.pairs}>
            <div>{said(t('slip.number'), slip.number)}</div>
            <div>{said(t('orders.noteDay'), slip.day)}</div>
            <div>{said(t('slip.order'), slip.order)}</div>
            <div>{said(t('orders.driver'), slip.driver)}</div>
          </div>
          <div className={classes.to}>
            <div className={classes.row}>
              <div>{said(t('orders.customer'), slip.customer.name)}</div>
              {slip.customer.phone && (
                <div className={classes.whole}>{said(t('slip.tel'), slip.customer.phone)}</div>
              )}
            </div>
            {slip.customer.address && <div>{said(t('slip.to'), slip.customer.address)}</div>}
            {slip.fields.length > 0 && (
              <div className={classes.fields}>
                {slip.fields.map(({ key, label, value }) => (
                  <div key={key}>{said(label, value)}</div>
                ))}
              </div>
            )}
          </div>
          {slip.lines.length === 0 && slip.message !== undefined && (
            <div className={classes.message}>{slip.message}</div>
          )}
          <table className={classes.lines}>
            {/* comes again on each page (not in Safari), so a second page says whose it is */}
            <thead>
              <tr>
                <th className={classes.at}>#</th>
                <th>{`${t('orders.lines')} · ${slip.number}`}</th>
                <th className={classes.figure}>{t('orders.quantity')}</th>
                {slip.priced && (
                  <>
                    <th className={classes.figure}>{t('slip.price')}</th>
                    <th className={classes.figure}>{t('slip.amount')}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {slip.lines.length === 0 &&
                Array.from(
                  { length: slip.message === undefined ? BLANK_ROWS.none : BLANK_ROWS.words },
                  (_, at) => (
                    <tr key={at} className={classes.blank}>
                      <td className={classes.at}>{at + 1}</td>
                      <td />
                      <td />
                    </tr>
                  ),
                )}
              {slip.lines.map((line, at) => (
                <Fragment key={at}>
                  <tr className={line.picks && classes.picked}>
                    <td className={classes.at}>{at + 1}</td>
                    <td>
                      <div>{slip.priced ? line.name : `${line.code} · ${line.name}`}</div>
                      {slip.priced && <div>{line.code}</div>}
                    </td>
                    <td className={`${classes.figure} ${classes.quantity}`}>{line.quantity}</td>
                    {slip.priced && (
                      <>
                        <td className={classes.figure}>{figure(line.price)}</td>
                        <td className={classes.figure}>{figure(line.amount)}</td>
                      </>
                    )}
                  </tr>
                  {line.picks && (
                    // the line's sizes and colours, never parted from its row by a page's end
                    <tr className={classes.picks}>
                      <td />
                      <td colSpan={slip.priced ? 4 : 2}>
                        <PicksTable table={line.picks} language={shop.language} paper />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {/* The total and the places to sign never part; the note's number stands with them, so a page that
              holds them alone still says which slip it is. */}
          <div className={classes.end}>
            {/* with no lines there is nothing to add up */}
            {slip.lines.length > 0 && (
              <div className={classes.total}>
                <div>
                  {`${t('slip.total')} · `}
                  <span className={classes.whole}>{slip.number}</span>
                </div>
                <div className={classes.sums}>
                  <div>
                    {slip.totals.map((total) => (
                      <span key={total} className={classes.unit}>
                        {total}
                      </span>
                    ))}
                  </div>
                  {slip.priced && slip.total !== undefined && (
                    <div className={classes.whole}>{money(slip.total)}</div>
                  )}
                </div>
              </div>
            )}
            {slip.collect !== undefined && (
              <div className={classes.collect}>
                {said(
                  t('orders.collectTotal'),
                  slip.collect > 0 ? money(slip.collect) : t('myDeliveries.noCollect'),
                )}
              </div>
            )}
            <div className={classes.signs}>
              {[t('slip.giver'), t('slip.receiver')].map((who) => (
                <div key={who}>
                  <div>{who}</div>
                  <div>{t('slip.sign')}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
