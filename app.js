// app.js — single-file Node API + SSE chat (Express)

const express = require('express');
const EventEmitter = require('events');

const app = express();
const port = process.env.PORT || 3000;

// ========== Core response handlers ==========
function respondText(req, res) {
  res.type('text').send('hi');
}

function respondJson(req, res) {
  res.json({ text: 'hi', numbers: [1, 2, 3] });
}

function respondEcho(req, res) {
  const { input = '' } = req.query;
  res.json({
    normal: input,
    shouty: input.toUpperCase(),
    charCount: input.length,
    backwards: input.split('').reverse().join(''),
  });
}

// ========== Inline chat app (HTML + client JS) ==========
const chatHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Simple Chat (SSE)</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { font-family: system-ui, Arial, sans-serif; margin: 2rem; }
    h1 { margin-bottom: 0.5rem; }
    #messages { border: 1px solid #ccc; padding: 1rem; min-height: 200px; }
    form { margin-top: 1rem; display: flex; gap: 0.5rem; }
    input[type="text"] { flex: 1; padding: 0.5rem; }
    button { padding: 0.5rem 0.75rem; cursor: pointer; }
    p { margin: 0.25rem 0; }
  </style>
</head>
<body>
  <h1>Simple Chat</h1>
  <div id="messages"></div>

  <form id="form">
    <input id="input" type="text" placeholder="Type a message…" autocomplete="off" />
    <button type="submit">Send</button>
  </form>

  <script>
    // Connect to SSE stream
    const evt = new EventSource('/sse');
    const messages = document.getElementById('messages');
    const form = document.getElementById('form');
    const input = document.getElementById('input');

    evt.onmessage = (e) => {
      const p = document.createElement('p');
      p.textContent = e.data;
      messages.appendChild(p);
      messages.scrollTop = messages.scrollHeight;
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = (input.value || '').trim();
      if (!msg) return;
      await fetch('/chat?message=' + encodeURIComponent(msg));
      input.value = '';
    });
  </script>
</body>
</html>`;

// Serve the chat app at root
app.get('/', (req, res) => {
  res.type('html').send(chatHtml);
});

// Also expose the basic API routes (as in the lab)
app.get('/json', respondJson);
app.get('/echo', respondEcho);
app.get('/text', respondText); // optional: explicit text route
app.get('/hi', respondText);   // optional alias

// ========== Chat endpoints (SSE) ==========
const chatEmitter = new EventEmitter();

app.get('/chat', (req, res) => {
  const message = (req.query.message || '').toString().trim();
  if (message.length) {
    chatEmitter.emit('message', message);
  }
  res.end(); // 200 OK, no body needed
});

app.get('/sse', (req, res) => {
  // Required headers for SSE and to keep the connection open
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
  });

  // Send a greeting/handshake message so the client renders quickly
  res.write(`data: connected\n\n`);

  // Heartbeat to keep proxies from closing idle connections
  const heartbeat = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 15000);

  const onMessage = (msg) => {
    res.write(`data: ${msg}\n\n`);
  };

  chatEmitter.on('message', onMessage);

  // Clean up when the client disconnects
  req.on('close', () => {
    clearInterval(heartbeat);
    chatEmitter.off('message', onMessage);
  });
});

// ========== 404 fallback ==========
app.use((req, res) => {
  res.status(404).type('text').send('Not Found');
});

// ========== Start server ==========
app.listen(port, () => {
  console.log(`Listening on port ${port}`);
});
