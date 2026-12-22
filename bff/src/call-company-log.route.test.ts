import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { putPart } from '../tests/settings';
import { type RunningCStorage, startCStorage } from '../tests/c-storage';
import { bffOn, CODE, ROOT, scoped, seedTenant, signIn, withAuth } from '../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The back end with its log at info, every line read back as the JSON the deployed one writes. */
async function withLines() {
  const lines: string[] = [];
  const t = await bffOn(cs, {
    logger: { level: 'info', stream: { write: (line: string) => lines.push(line) } },
  });
  const company = async () => {
    const id = await seedTenant(t.client, CODE);
    await putPart(t.client, id, 'config', {
      name: 'Old',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
    });
    return id;
  };
  const read = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  return { ...t, read, lines, company };
}

describe("A company's call writes every line with the company's minted id", () => {
  it('names the company, by id alone, on the lines of its call and its "request completed" line', async () => {
    const t = await withLines();
    const id = await t.company();
    t.lines.length = 0;
    const answer = await scoped(t.app, CODE).inject({ method: 'GET', url: '/api/config' });
    expect(answer.statusCode).toBe(200);
    const mine = t.read();
    expect(mine.map((line) => line.msg)).toContain('request completed');
    expect(mine.filter((line) => line.msg === 'incoming request')).not.toHaveLength(0);
    // the lines written before the company was known carry none; every line after it does
    const done = mine.find((line) => line.msg === 'request completed');
    expect(done?.company).toBe(id);
    expect(t.lines.join('\n')).not.toContain(CODE);
    expect(t.lines.join('\n')).not.toContain(ROOT.name);
  });

  it("names the company on a signed-in call's completed line, once", async () => {
    const t = await withLines();
    const id = await t.company();
    const app = scoped(t.app, CODE);
    const session = await signIn(app);
    t.lines.length = 0;
    const answer = await app.inject({
      method: 'GET',
      url: '/api/config',
      headers: withAuth(session.body.authId),
    });
    expect(answer.statusCode).toBeLessThan(500);
    const completed = t.read().filter((line) => line.msg === 'request completed');
    expect(completed.map((line) => line.company)).toEqual([id]);
  });

  it("leaves the company off a call that names none known: an unknown code's 404, an operator's call", async () => {
    const t = await withLines();
    await t.company();
    t.lines.length = 0;
    const unknown = await scoped(t.app, 'nobody').inject({ method: 'GET', url: '/api/config' });
    expect(unknown.statusCode).toBe(404);
    const operator = await t.app.inject({ method: 'GET', url: '/api/operator/me' });
    expect(operator.statusCode).toBe(401);
    const completed = t.read().filter((line) => line.msg === 'request completed');
    expect(completed).toHaveLength(2);
    expect(completed.every((line) => !('company' in line))).toBe(true);
  });

  it('draws exactly as before when the logger holds no bindings (the silent one)', async () => {
    const off = await bffOn(cs, { logger: false });
    const id = await seedTenant(off.client, CODE);
    await putPart(off.client, id, 'config', {
      name: 'Old',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
    });
    const quiet = await scoped(off.app, CODE).inject({ method: 'GET', url: '/api/config' });
    expect(quiet.statusCode).toBe(200);
  });
});
