require('dotenv').config();
const path = require('path');
const express = require('express');
const { URLSearchParams } = require('url');
const {
  tokenEndpoint,
  internalApiClientId,
  internalApiClientSecret,
  projectId,
  baseUrl,
  issuer,
  jwksUri,
} = require('../config');

const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));

// Web UI + backend that exchanges the session JWT via JWT bearer grant
const app = express();
const PORT = process.env.WEB_APP_PORT || 3000;
const INTERNAL_API_URL =
  process.env.INTERNAL_API_URL || 'http://localhost:3001/api/user-data';

app.use(express.json());

// Serve the demo UI
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Minimal config for the widget (no secrets)
app.get('/api/config', (req, res) => {
  res.json({ projectId, baseUrl });
});

// Extended config for on-page debug panel (safe diagnostics only)
app.get('/api/debug-config', (req, res) => {
  res.json({
    projectId,
    baseUrl,
    tokenEndpoint,
    issuer,
    jwksUri,
    internalApiClientId,
    audience: internalApiClientId,
    hasClientSecret: Boolean(internalApiClientSecret),
  });
});

app.post('/api/call-internal', async (req, res) => {
  const { userJwt } = req.body || {};
  if (!userJwt) {
    return res.status(400).json({ error: 'userJwt is required in request body' });
  }

  try {
    // Construct bearer grant request
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (internalApiClientSecret) {
      const basic = Buffer.from(`${internalApiClientId}:${internalApiClientSecret}`).toString(
        'base64',
      );
      headers.Authorization = `Basic ${basic}`;
    }

    // Log the outbound token exchange (without sensitive fields) for debugging
    // eslint-disable-next-line no-console
    console.log('Exchanging token with', {
      tokenEndpoint,
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      client_id: internalApiClientId,
      usesBasicAuth: Boolean(internalApiClientSecret),
      assertionLength: userJwt.length,
      requestHeaders: Object.keys(headers),
    });

    const exchangeResponse = await fetch(tokenEndpoint, {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        client_id: internalApiClientId,
        assertion: userJwt,
      }),
    });

    if (!exchangeResponse.ok) {
      const errorText = await exchangeResponse.text();
      // eslint-disable-next-line no-console
      console.error('Token exchange failed', {
        status: exchangeResponse.status,
        statusText: exchangeResponse.statusText,
        url: tokenEndpoint,
        headers: Object.fromEntries(exchangeResponse.headers.entries()),
        body: errorText,
      });
      return res.status(502).json({
        error: 'Token exchange failed',
        status: exchangeResponse.status,
        details: errorText || exchangeResponse.statusText,
      });
    }

    const exchangeBody = await exchangeResponse.json();
    const accessToken = exchangeBody.access_token;
    if (!accessToken) {
      return res.status(502).json({ error: 'Token exchange response missing access_token' });
    }

    // Forward the exchanged access token to the internal API
    const internalResponse = await fetch(INTERNAL_API_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!internalResponse.ok) {
      const errorText = await internalResponse.text();
      // eslint-disable-next-line no-console
      console.error('Internal API call failed', internalResponse.status, errorText);
      return res.status(internalResponse.status).json({
        error: 'Internal API call failed',
        status: internalResponse.status,
        details: errorText || internalResponse.statusText,
      });
    }

    const data = await internalResponse.json();
    return res.json(data);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Error calling internal API:', err);
    return res.status(500).json({ error: 'Unexpected error', details: err.message });
  }
});

app.use((err, req, res, next) => {
  // eslint-disable-next-line no-console
  console.error('Web app error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Web app listening on http://localhost:${PORT}`);
});

