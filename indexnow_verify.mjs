import WebSocket from 'ws';

const CDP_PORT = 9222;
const TAB_ID = '1D7168CC989F550EF05ACA043D2A3C13';
const WS_URL = `ws://127.0.0.1:${CDP_PORT}/devtools/page/${TAB_ID}`;

let seq = 0;
let ws;
let pending = new Map();
let capturedResponses = new Map();

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function connect() {
  ws = new WebSocket(WS_URL);
  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
      if (msg.method === 'Network.responseReceived') {
        const { requestId, response } = msg.params;
        if (response.url.includes('indexnow-key') || response.url.includes('0dd854b5')) {
          capturedResponses.set(requestId, { url: response.url, status: response.status, mime: response.mimeType, headers: response.headers });
          console.log(`CAPTURED: ${response.status} ${response.mimeType} ${response.url}`);
        }
      }
    });
  });
  await send('Network.enable');
  await send('Runtime.enable');
  await send('Page.enable');
  console.log('CDP connected');
}

async function navigate(url) {
  await send('Page.navigate', { url });
  await new Promise(r => setTimeout(r, 15000));
}

async function getResponseBody(requestId) {
  try {
    const result = await send('Network.getResponseBody', { requestId });
    return result.body;
  } catch (e) {
    return null;
  }
}

async function main() {
  await connect();

  // Navigate to the IndexNow key file
  console.log('\n=== Navigating to IndexNow key file ===');
  await navigate('https://easyworktools.online/0dd854b5d460b359c8e852a99a44e0bc.txt');

  // Get page text/content
  const bodyText = await send('Runtime.evaluate', {
    expression: 'document.body ? document.body.innerText : "NO BODY"',
    returnByValue: true
  });
  console.log(`Page body text: ${JSON.stringify(bodyText.result.value)}`);

  const title = await send('Runtime.evaluate', {
    expression: 'document.title',
    returnByValue: true
  });
  console.log(`Page title: ${JSON.stringify(title.result.value)}`);

  // Check captured responses
  console.log(`\n=== Captured responses (${capturedResponses.size}) ===`);
  for (const [reqId, info] of capturedResponses) {
    console.log(`\n--- ${info.status} ${info.mime} ---`);
    console.log(`URL: ${info.url}`);
    const body = await getResponseBody(reqId);
    console.log(`Body: ${JSON.stringify(body)}`);
  }

  ws.close();
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
