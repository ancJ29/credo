import { openPrompt, runSeedStaff } from './seed-staff';

const prompt = openPrompt({ input: process.stdin, output: process.stdout });
try {
  process.exitCode = await runSeedStaff(process.argv.slice(2), {
    out: (line) => console.log(line),
    err: (line) => console.error(line),
    ask: prompt.ask,
    askSecret: prompt.askSecret,
  });
} finally {
  prompt.close();
}
