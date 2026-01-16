// Force redeploy Jan 16 - CORS fix v2 for Squarespace

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { OpenAI } = require('openai');

const app = express();

// Updated CORS: Allow your exact Squarespace domain + localhost for testing
app.use(cors({
  origin: [
    'https://www.landscapespecialists.ca',
    'https://landscapespecialists.ca',
    'http://localhost:8080',
    'http://127.0.0.1:8080'
  ],
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Cache-Control'],
  credentials: true
}));

// Explicit OPTIONS handler for /chat (required for preflight)
app.options('/chat', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'https://www.landscapespecialists.ca');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Cache-Control');
  res.status(204).end();
});

app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: 'https://api.x.ai/v1',
});

app.get('/', (req, res) => {
  res.json({ status: 'Grok Proxy is running!' });
});

app.post('/chat', async (req, res) => {
  try {
    const { messages, model = 'grok-4' } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required' });
    }

    // CORS on streaming response too
    res.setHeader('Access-Control-Allow-Origin', 'https://www.landscapespecialists.ca');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Cache-Control');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const stream = await openai.chat.completions.create({
      model,
      messages,
      temperature: 0.7,
      max_tokens: 1024,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error) {
    console.error('Error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message || 'Server error' });
    } else {
      res.write(`data: ${JSON.stringify({ error: 'Streaming failed' })}\n\n`);
      res.end();
    }
  }
});

export default app;