import { runSeed } from './seed';
import { openPrompt } from './seed-prompt';

const prompt = openPrompt({
  input: process.stdin,
  output: process.stdout,
  dumb: process.env.TERM === 'dumb',
});
process.exitCode = await runSeed(process.argv.slice(2), {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  ask: prompt.ask,
  askSecret: prompt.askSecret,
  pick: prompt.pick,
  // After the sign-in a Ctrl-C asks the run to sign out and end; before it, Ctrl-C ends the process as always.
  listen: (stop) => process.once('SIGINT', stop),
  close: prompt.close,
});
