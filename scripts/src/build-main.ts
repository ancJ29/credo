import { runBuild } from './cli';
import { buildFake } from './fake';
import { buildArtifacts } from './stack';

// A walk's build says no time, stamped or not: no picture holds a clock (`ui/builtAt.ts`).
process.env['CREDO_BUILD_TIME'] = 'off';

process.exitCode = await runBuild(
  process.argv.slice(2),
  { stack: buildArtifacts, fake: buildFake },
  console.log,
);
