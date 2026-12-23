const { Signer } = require('@aws-sdk/rds-signer');

const DEFAULT_PORT = 5432;

function validateCredentials(credentials) {
  // undefined means "use the default AWS SDK chain"; a function is an SDK credential provider.
  if (credentials === undefined || typeof credentials === 'function') {
    return;
  }
  if (!credentials?.accessKeyId || !credentials?.secretAccessKey) {
    throw new Error(
      '"credentials" must be a credential provider function or an object with "accessKeyId" and "secretAccessKey" (and "sessionToken" for temporary credentials)'
    );
  }
}

async function getRdsAuthToken({ host, user, region, port = DEFAULT_PORT, credentials }) {
  if (!host) {
    throw new Error('"host" is required');
  }
  if (!user) {
    throw new Error('"user" is required');
  }
  validateCredentials(credentials);

  const resolvedRegion = region || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;
  if (!resolvedRegion) {
    throw new Error('No region provided. Pass "region" or set AWS_REGION/AWS_DEFAULT_REGION.');
  }

  const signer = new Signer({
    hostname: host,
    port,
    username: user,
    region: resolvedRegion,
    credentials,
  });

  return signer.getAuthToken();
}

module.exports = { getRdsAuthToken, DEFAULT_PORT };
