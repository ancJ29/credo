import { runMeasure } from './measure';
import { signalled } from './running/processes';

const interrupt = new AbortController();
void signalled(['SIGINT', 'SIGTERM', 'SIGHUP']).then(() =>
  interrupt.abort(new Error('a signal ended it')),
);

process.exitCode = await runMeasure(process.argv.slice(2), {
  out: console.log,
  err: console.error,
  interrupt: interrupt.signal,
});
