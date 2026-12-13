import { openPrompt } from './seed-prompt';
import { runSeed } from './seed';

const prompt = openPrompt({
  input: process.stdin,
  output: process.stdout,
  dumb: process.env.TERM === 'dumb',
});
const interrupt = new AbortController();
try {
  process.exitCode = await runSeed(process.argv.slice(2), {
    out: (line) => console.log(line),
    err: (line) => console.error(line),
    ask: prompt.ask,
    askSecret: prompt.askSecret,
    pick: prompt.pick,
    // After the sign-in a Ctrl-C asks the run to sign out and end; before it, Ctrl-C ends the process as always.
    signedIn: () => process.once('SIGINT', () => interrupt.abort()),
    interrupt: interrupt.signal,
  });
} finally {
  prompt.close();
}
