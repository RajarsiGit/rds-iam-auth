const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const CLI_PATH = path.join(__dirname, '..', 'bin', 'rds-iam-auth.js');

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], { encoding: 'utf8' });
}

test('--help prints usage and exits 0', () => {
  const result = runCli(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: rds-iam-auth/);
});

test('missing required arguments exits non-zero with an error', () => {
  const result = runCli([]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing required argument\(s\): host, user/);
});

test('missing user only', () => {
  const result = runCli(['--host', 'mydb.example.com']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing required argument\(s\): user/);
});

test('unknown argument exits non-zero with an error', () => {
  const result = runCli(['--bogus']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown argument: --bogus/);
});

test('invalid port exits non-zero with an error', () => {
  const result = runCli(['--host', 'mydb.example.com', '--user', 'myuser', '--port', 'abc']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid port: abc/);
});

test('generates a token using AWS credentials from env vars', () => {
  const env = {
    ...process.env,
    AWS_ACCESS_KEY_ID: 'ENVKEY',
    AWS_SECRET_ACCESS_KEY: 'envsecret',
    AWS_SESSION_TOKEN: 'envsession',
  };
  delete env.AWS_PROFILE;
  delete env.AWS_CREDENTIAL_EXPIRATION;
  const result = spawnSync(
    process.execPath,
    [CLI_PATH, '--host', 'mydb.example.com', '--user', 'myuser', '--region', 'us-east-1'],
    { encoding: 'utf8', env }
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /X-Amz-Credential=ENVKEY%2F/);
  assert.match(result.stdout, /X-Amz-Security-Token=envsession/);
});
