import { runBuild } from './cli';
import { buildFake } from './fake';
import { buildArtifacts } from './stack';

process.exitCode = await runBuild(
  process.argv.slice(2),
  { stack: buildArtifacts, fake: buildFake },
  console.log,
);
