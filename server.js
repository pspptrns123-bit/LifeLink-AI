// server.js – minimal Express API exposing MySQL queries
const express = require('express');
const { query } = require('./db.js');
const app = express();

app.use(express.json());

// Example endpoint – returns all patients (adjust table name as needed)
app.get('/api/patients', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM patients');
    res.json(rows);
  } catch (err) {
    console.error('❌ DB error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('LifeLink API is running')); // root health endpoint
app.listen(PORT, () => console.log(`🚀 API listening on http://localhost:${PORT}`));
