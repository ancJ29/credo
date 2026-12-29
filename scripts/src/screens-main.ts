import { appendFile } from 'node:fs/promises';
import { screensCommand } from './screens';

/** GitHub reads a step's outputs from the file it names; by hand there is none, and nothing is kept. */
const outputs = process.env.GITHUB_OUTPUT;

process.exitCode = await screensCommand(process.argv.slice(2), {
  out: console.log,
  outputs: async (lines) => {
    if (outputs) await appendFile(outputs, lines);
  },
});
