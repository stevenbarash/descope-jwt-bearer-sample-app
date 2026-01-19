require('dotenv').config();

const assertEnv = (name, value) => {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const normalizeBaseUrl = (value) => value.replace(/\/+$/, '');

// Core Descope project used for widget configuration and token defaults
const projectId = assertEnv('DESCOPE_PROJECT_ID', process.env.DESCOPE_PROJECT_ID);
const internalApiClientId = assertEnv(
  'INTERNAL_API_CLIENT_ID',
  process.env.INTERNAL_API_CLIENT_ID,
);
// Optional secret enables HTTP Basic on the bearer grant; omitted for public clients
const internalApiClientSecret = process.env.INTERNAL_API_CLIENT_SECRET;
// Base Descope domain; overridable for inbound apps / custom domains
const baseUrl = normalizeBaseUrl(process.env.DESCOPE_BASE_URL || 'https://api.descope.com');

module.exports = {
  // Used by the web app to render the widget and to build defaults below
  projectId,
  baseUrl,
  // Token endpoint that supports JWT bearer grant; defaults to inbound apps token path
  tokenEndpoint:
    process.env.OIDC_TOKEN_ENDPOINT || `${baseUrl}/oauth2/v1/apps/token`,
  // Client ID that must appear as audience in the exchanged access token
  internalApiClientId,
  internalApiClientSecret,
  // Issuer and JWKS used by internal API to validate the access token returned from exchange
  issuer: process.env.OIDC_ISSUER || `${baseUrl}/v1/apps/${projectId}`,
  jwksUri: process.env.OIDC_JWKS_URI || `${baseUrl}/${projectId}/.well-known/jwks.json`,
  audience: internalApiClientId,
};

