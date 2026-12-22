import classes from './AmountBox.module.css';

/** See its gallery entry. */
export function AmountBox({ label, amount }: { label: string; amount: string }) {
  return (
    <div className={classes.box}>
      <span className={classes.label}>{label}</span>
      <span className={classes.amount}>{amount}</span>
    </div>
  );
}
