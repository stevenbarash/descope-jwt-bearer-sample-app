require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');
const { issuer, jwksUri, audience } = require('../config');

// Internal API that trusts only access tokens produced by the JWT bearer exchange
const app = express();
const PORT = process.env.INTERNAL_API_PORT || 3001;

app.use(cors());
app.use(express.json());

const client = jwksClient({ jwksUri });

const getKey = (header, callback) => {
  client.getSigningKey(header.kid, (err, key) => {
    callback(err, key && key.getPublicKey());
  });
};

// Middleware: validate RS256 token against issuer/audience using JWKS
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authorization header missing or invalid' });
  }

  jwt.verify(
    token,
    getKey,
    { issuer, audience, algorithms: ['RS256'] },
    (err, decoded) => {
      if (err) {
        return res.status(401).json({ error: 'Invalid token', details: err.message });
      }
      req.user = decoded;
      return next();
    },
  );
};

// Mock data keyed by userId (sub) to prove identity propagation
const userData = {
  U2oLmBx: { products: ['Enterprise Suite', 'Analytics'], role: 'admin' },
  U2oLmBy: { products: ['Basic Plan'], role: 'viewer' },
  U36fkWoXtAp8odVjfoColv8glQjz: { products: ['Pro Suite'], role: 'member' },
};

app.get('/api/user-data', authenticate, (req, res) => {
  const data = userData[req.user.sub];
  return res.json({
    userId: req.user.sub,
    data: data || null,
    message: data ? 'Found user data' : 'User authenticated but no mock data for this ID',
  });
});

app.use((err, req, res, next) => {
  // eslint-disable-next-line no-console
  console.error('Internal API error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Internal API listening on http://localhost:${PORT}`);
});

