import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { runSeedStaff } from './seed-staff';

/** A question to the terminal; with `hidden`, what is typed is not echoed. */
async function prompt(question: string, hidden: boolean) {
  let echo = true;
  const output = new Writable({
    write: (chunk: Buffer, _encoding, done) => {
      if (echo) process.stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true });
  process.stdout.write(`${question} `);
  echo = !hidden;
  const answer = await terminal.question('');
  terminal.close();
  if (hidden) process.stdout.write('\n');
  return answer;
}

process.exitCode = await runSeedStaff(process.argv.slice(2), {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  ask: (question) => prompt(question, false),
  askSecret: (question) => prompt(question, true),
});
