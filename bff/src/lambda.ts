import { TUNNEL_TYPE } from '@credo/shared';
import awsLambdaFastify from '@fastify/aws-lambda';
import { readLambdaEnv } from './env';
import { type BffOptions, buildBff } from './server';

/** The BFF as API Gateway's HTTP API calls it (payload 2.0): the app `startBff` listens with,
 * handed events instead of sockets. Built once per cold start, so the environment is read, and
 * refused by name, before the first event. */
export function createLambdaHandler(
  env: Record<string, string | undefined>,
  options: BffOptions = {},
) {
  const config = readLambdaEnv(env);
  return awsLambdaFastify(buildBff(config, options), {
    // The adapter sends a body as text unless its type is listed binary, which turns a picture's
    // bytes to text on Lambda and in no local check. The BFF compresses no plain answer, so of those an
    // image is the one case. The tunnel's sealed answer is bytes too, and crosses as base64.
    enforceBase64: (response) => {
      const type = String(response.headers['content-type']);
      return type.startsWith('image/') || type.startsWith(TUNNEL_TYPE);
    },
  });
}
