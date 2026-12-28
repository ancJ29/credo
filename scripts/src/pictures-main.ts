import { runPictures } from './pictures';

process.exitCode = await runPictures(process.argv.slice(2), {
  env: process.env,
  out: console.log,
  err: console.error,
  now: Date.now,
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
});
