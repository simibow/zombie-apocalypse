const express = require('express');
const fetch = require('node-fetch');
const https = require('https');
const path = require('path');

const app = express();
const PORT = 3000;

// ================= Hue config =========================
const HUE_IP  = '192.168.178.28';
const HUE_KEY = 'AuyeDy2wLSdXgwxI6R6QswR35batRfpKxOBKAwTw';
// ======================================================

// Ignore self-signed cert from Hue bridge
const agent = new https.Agent({ rejectUnauthorized: false });

app.use(express.json());
app.use(express.static(__dirname));

// Proxy endpoint — frontend calls /api/hue?resource=motion&rid=xxxx
app.get('/api/hue', async (req, res) => {
  const { resource, rid } = req.query;

  if (!resource || !rid) {
    return res.status(400).json({ error: 'Missing resource or rid' });
  }

  const url = `https://${HUE_IP}/clip/v2/resource/${resource}/${rid}`;

  try {
    const response = await fetch(url, {
      headers: { 'hue-application-key': HUE_KEY },
      agent,
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: `Bridge returned ${response.status}` });
    }

    const data = await response.json();
    res.json(data);
    // console.log("Received data: ", data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log('');
  console.log('Hue Dashboard running');
  console.log(`Open http://localhost:${PORT} in your browser`);
  console.log('');
});