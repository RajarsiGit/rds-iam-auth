const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getRdsAuthToken, DEFAULT_PORT } = require('../lib/get-rds-auth-token');

test('DEFAULT_PORT is 5432', () => {
  assert.equal(DEFAULT_PORT, 5432);
});

test('throws when host is missing', async () => {
  await assert.rejects(
    () => getRdsAuthToken({ user: 'myuser', region: 'us-east-1' }),
    /"host" is required/
  );
});

test('throws when user is missing', async () => {
  await assert.rejects(
    () => getRdsAuthToken({ host: 'mydb.example.com', region: 'us-east-1' }),
    /"user" is required/
  );
});

test('throws when no region is provided and no env var is set', async (t) => {
  const prevRegion = process.env.AWS_REGION;
  const prevDefaultRegion = process.env.AWS_DEFAULT_REGION;
  delete process.env.AWS_REGION;
  delete process.env.AWS_DEFAULT_REGION;
  t.after(() => {
    if (prevRegion !== undefined) process.env.AWS_REGION = prevRegion;
    if (prevDefaultRegion !== undefined) process.env.AWS_DEFAULT_REGION = prevDefaultRegion;
  });

  await assert.rejects(
    () => getRdsAuthToken({ host: 'mydb.example.com', user: 'myuser' }),
    /No region provided/
  );
});

const TARGET = { host: 'mydb.example.com', user: 'myuser', region: 'us-east-1' };

// Signing is done offline, so fake credentials are enough to produce a token.
function tokenParams(token) {
  return new URL(`https://${token}`).searchParams;
}

function setEnv(t, vars) {
  for (const [key, value] of Object.entries(vars)) {
    const prev = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    t.after(() => {
      if (prev === undefined) delete process.env[key];
      else process.env[key] = prev;
    });
  }
}

const ENV_CREDENTIALS = {
  AWS_PROFILE: undefined,
  AWS_CREDENTIAL_EXPIRATION: undefined,
  AWS_ACCESS_KEY_ID: 'ENVKEY',
  AWS_SECRET_ACCESS_KEY: 'envsecret',
  AWS_SESSION_TOKEN: 'envsession',
};

test('uses AWS credentials and session token from env vars', async (t) => {
  setEnv(t, ENV_CREDENTIALS);
  const params = tokenParams(await getRdsAuthToken(TARGET));
  assert.match(params.get('X-Amz-Credential'), /^ENVKEY\//);
  assert.equal(params.get('X-Amz-Security-Token'), 'envsession');
});

test('explicit credentials take precedence over env vars', async (t) => {
  setEnv(t, ENV_CREDENTIALS);
  const params = tokenParams(
    await getRdsAuthToken({
      ...TARGET,
      credentials: { accessKeyId: 'ARGKEY', secretAccessKey: 'argsecret', sessionToken: 'argsession' },
    })
  );
  assert.match(params.get('X-Amz-Credential'), /^ARGKEY\//);
  assert.equal(params.get('X-Amz-Security-Token'), 'argsession');
});

test('explicit credentials without a session token do not pick up the env one', async (t) => {
  setEnv(t, ENV_CREDENTIALS);
  const params = tokenParams(
    await getRdsAuthToken({
      ...TARGET,
      credentials: { accessKeyId: 'ARGKEY', secretAccessKey: 'argsecret' },
    })
  );
  assert.match(params.get('X-Amz-Credential'), /^ARGKEY\//);
  assert.equal(params.has('X-Amz-Security-Token'), false);
});

test('accepts a credential provider function', async () => {
  const params = tokenParams(
    await getRdsAuthToken({
      ...TARGET,
      credentials: async () => ({ accessKeyId: 'PROVIDERKEY', secretAccessKey: 'providersecret' }),
    })
  );
  assert.match(params.get('X-Amz-Credential'), /^PROVIDERKEY\//);
});

test('rejects incomplete credentials instead of falling back to env vars', async (t) => {
  setEnv(t, ENV_CREDENTIALS);
  for (const credentials of [null, {}, { accessKeyId: 'ARGKEY' }, { secretAccessKey: 'argsecret' }]) {
    await assert.rejects(() => getRdsAuthToken({ ...TARGET, credentials }), /"credentials" must be/);
  }
});
