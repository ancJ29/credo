import { openPrompt, runSeedStaff } from './seed-staff';

const prompt = openPrompt({ input: process.stdin, output: process.stdout });
const interrupt = new AbortController();
try {
  process.exitCode = await runSeedStaff(process.argv.slice(2), {
    out: (line) => console.log(line),
    err: (line) => console.error(line),
    ask: prompt.ask,
    askSecret: prompt.askSecret,
    // After the sign-in a Ctrl-C asks the run to sign out and end; before it, Ctrl-C ends the process as always.
    signedIn: () => process.once('SIGINT', () => interrupt.abort()),
    interrupt: interrupt.signal,
  });
} finally {
  prompt.close();
}
