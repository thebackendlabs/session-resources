const express = require('express');
const path = require('node:path');
require('dotenv').config({ quiet: true });
const { createAuth } = require('../src/auth');
const app = express();
app.use(express.json({ limit: '8kb' }));
app.use('/auth', createAuth().router);
app.use(express.static(path.join(__dirname, '../public')));
app.use((req, res) =>
  res.status(503).json({
    error: 'Demo server only. Start the main API with a working MySQL connection to use live data.',
  }),
);
const port = Number(process.env.DEMO_PORT || 5173);
app.listen(port, '127.0.0.1', () => console.log(`Triage demo: http://localhost:${port}`));
