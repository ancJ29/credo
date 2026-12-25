import { runStack } from './cli';
import { buildArtifacts } from './stack';

process.exitCode = await runStack(process.argv.slice(2), buildArtifacts, console.log, {
  bodyEncoding: process.env.BODY_ENCODING,
  signUpDay: process.env.SIGN_UP_DAY,
  fill: process.env.DEMO_FILL,
});
