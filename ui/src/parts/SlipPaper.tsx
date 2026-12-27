import { phoneShown } from '@credo/shared';
import { type Ref, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { priceOf } from '../number';
import type { SlipShop } from '../page';
import type { Slip } from '../slip';
import classes from './SlipPaper.module.css';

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
              {phone && <div>{said(t('slip.tel'), phone)}</div>}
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
              {slip.customer.phone && <div>{said(t('slip.tel'), slip.customer.phone)}</div>}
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
              {slip.lines.map((line, at) => (
                <tr key={at}>
                  <td>{at + 1}</td>
                  <td>
                    <div>{slip.priced ? line.name : `${line.code} · ${line.name}`}</div>
                    {slip.priced && <div>{line.code}</div>}
                    {line.picks.map((text) => (
                      <div key={text}>{text}</div>
                    ))}
                  </td>
                  <td className={`${classes.figure} ${classes.quantity}`}>{line.quantity}</td>
                  {slip.priced && (
                    <>
                      <td className={classes.figure}>{figure(line.price)}</td>
                      <td className={classes.figure}>{figure(line.amount)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            {/* a body of its own, not a foot: a foot would come again on each page */}
            <tbody>
              <tr className={classes.sum}>
                <td colSpan={2}>{t('slip.total')}</td>
                <td className={classes.figure}>
                  {slip.totals.map((total) => (
                    <span key={total} className={classes.unit}>
                      {total}
                    </span>
                  ))}
                </td>
                {slip.priced && (
                  <>
                    <td />
                    <td className={classes.figure}>
                      {slip.total === undefined ? '' : money(slip.total)}
                    </td>
                  </>
                )}
              </tr>
            </tbody>
          </table>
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
      ))}
    </div>
  );
}
