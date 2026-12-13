/** The one line the sign-up route writes when a request is saved: no name, no code, no phone, and
 * no field beside it. The stack's filter (`ops/env.yml`, `BffSignUpFilter`) counts exactly this
 * `msg`, which `ops/test.sh` holds by asking the product for it. */
export const SIGN_UP_LOG_MESSAGE = 'company asks to start';
