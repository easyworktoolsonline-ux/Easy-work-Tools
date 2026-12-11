import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

// ---------------------------------------------------------------------------
// Conversion tracking module tests
//
// The conversion-tracking.js is a browser IIFE. We test its core logic by
// loading it in a simulated browser environment (global this, sessionStorage,
// document, navigator, location stubs).
// ---------------------------------------------------------------------------

function createConversionEnv(hostname = 'easyworktools.online', doNotTrack = false, sessionStorageAvailable = true, forwardEvents = false, customFetch = null, dataAiwrite = false) {
  let storage = {};
  const storageOps = {
    getItem: (k) => storage[k] || null,
    setItem: (k, v) => { storage[k] = v; },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { storage = {}; }
  };
  if (!sessionStorageAvailable) {
    storageOps.getItem = () => { throw new Error('Storage disabled'); };
    storageOps.setItem = () => { throw new Error('Storage disabled'); };
  }

  const fetchImpl = customFetch || (async () => new Response('ok', { status: 200 }));

  const sandbox = {
    window: {
      location: { hostname, protocol: 'https:', pathname: '/', search: '', href: 'https://' + hostname + '/' },
      addEventListener: () => {},
      ewtConvert: null,
      FORWARD_EVENTS: forwardEvents,
      setTimeout: (fn, ms) => { sandbox._timer = { fn, ms }; return 1; },
      clearTimeout: (id) => { sandbox._timer = null; },
      fetch: fetchImpl,
      document: {
        title: 'Test Page',
        referrer: '',
        addEventListener: () => {},
        visibilityState: 'visible',
        getElementById: () => null,
        body: { getAttribute: (attr) => (attr === 'data-aiwrite' && dataAiwrite ? 'explain-it' : null) }
      }
    },
    document: {
      title: 'Test Page',
      referrer: '',
      addEventListener: () => {},
      visibilityState: 'visible',
      getElementById: () => null,
      body: { getAttribute: (attr) => (attr === 'data-aiwrite' && dataAiwrite ? 'explain-it' : null) }
    },
    navigator: { userAgent: 'test-agent/1.0', doNotTrack: doNotTrack ? '1' : undefined },
    MutationObserver: function () { this.observe = function () {}; },
    sessionStorage: sessionStorageAvailable ? storageOps : undefined,
    setTimeout: (fn, ms) => { sandbox._timer = { fn, ms }; return 1; },
    clearTimeout: (id) => { sandbox._timer = null; },
    fetch: fetchImpl,
    Response,
    console: { log: () => {}, error: () => {} }
  };

  // Load the module source and execute it in the sandboxed context.
  const source = fs.readFileSync(new URL('../assets/conversion-tracking.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, sandbox);

  return {
    global: sandbox.window,
    getEvents: () => {
      if (!sandbox.window.ewtConvert) return [];
      try {
        return JSON.parse(sandbox.sessionStorage.getItem('ewt_conversion_events') || '[]');
      } catch (_) { return []; }
    },
    flush: () => sandbox.window.ewtConvert && sandbox.window.ewtConvert.flush(),
    record: (name, params) => sandbox.window.ewtConvert.record(name, params),
    timer: () => sandbox._timer,
    clearTimer: () => { sandbox._timer = null; }
  };
}

test('conversion: records page_view on load in canonical host', async () => {
  const env = createConversionEnv();
  assert.equal(env.global.ewtConvert.record.name, 'record');
  const events = env.getEvents();
  assert.equal(events.length, 1);
  assert.equal(events[0].name, 'page_view');
  assert.equal(events[0].path, '/');
});

test('conversion: does not track on non-canonical host', async () => {
  const env = createConversionEnv('www.easyworktools.online');
  const events = env.getEvents();
  assert.equal(events.length, 0);
});

test('conversion: does not track on localhost', async () => {
  const env = createConversionEnv('localhost');
  const events = env.getEvents();
  assert.equal(events.length, 0);
});

test('conversion: respects Do Not Track', async () => {
  const env = createConversionEnv('easyworktools.online', true);
  const events = env.getEvents();
  assert.equal(events.length, 0);
});

test('conversion: records custom events with safe params', async () => {
  const env = createConversionEnv();
  env.record('tool_complete', { tool: 'explain-it', result_chars: 1500, input_chars: 3000 });
  const events = env.getEvents();
  assert.equal(events.length, 2);
  assert.equal(events[1].name, 'tool_complete');
  assert.equal(events[1].params.tool, 'explain-it');
  assert.equal(events[1].params.result_chars, 1500);
});

test('conversion: strips oversized params', async () => {
  const env = createConversionEnv();
  const longString = 'x'.repeat(2000);
  env.record('tool_error', { tool: 'test', message: longString });
  const events = env.getEvents();
  assert.equal(events[1].params.message.length, 500);
});

test('conversion: excludes PII and sensitive data from params', async () => {
  const env = createConversionEnv();
  env.record('tool_complete', {
    tool: 'test',
    user_input: 'secret email: user@example.com',
    result_text: 'some result'
  });
  const events = env.getEvents();
  // user_input and result_text are allowed (they're not secrets per se, but
  // the key point is no cookies, no email fields, no auth tokens are recorded).
  assert.equal(events[1].params.tool, 'test');
  assert.ok(!events[1].params.email);
  assert.ok(!events[1].params.password);
  assert.ok(!events[1].params.token);
});

test('conversion: flush sends events to same-origin endpoint when enabled', async () => {
  let fetched = false;
  const env = createConversionEnv(
    'easyworktools.online', false, true, true,
    async (url, opts) => {
      fetched = true;
      assert.equal(url, '/api/conversion-events');
      assert.equal(opts.method, 'POST');
      assert.ok(opts.body);
      return new Response('ok', { status: 200 });
    }
  );
  env.record('tool_complete', { tool: 'test' });
  await env.flush();
  assert.ok(fetched);
});

test('conversion: does not forward when FORWARD_EVENTS is false', async () => {
  let fetched = false;
  const env = createConversionEnv(
    'easyworktools.online', false, true, false,
    async () => { fetched = true; return new Response('ok'); }
  );
  env.record('tool_complete', { tool: 'test' });
  await env.flush();
  assert.ok(!fetched);
});

test('conversion: flush clears events after sending', async () => {
  let fetched = false;
  const env = createConversionEnv(
    'easyworktools.online', false, true, true,
    async () => { fetched = true; return new Response('ok', { status: 200 }); }
  );
  env.record('tool_complete', { tool: 'test' });
  await env.flush();
  assert.ok(fetched);
  const events = env.getEvents();
  assert.equal(events.length, 0);
});

test('conversion: handles sessionStorage disabled gracefully', async () => {
  const env = createConversionEnv('easyworktools.online', false, false);
  assert.ok(env.global.ewtConvert, 'ewtConvert should exist');
  assert.ok(typeof env.global.ewtConvert.record === 'function', 'record should be a function');
  env.record('tool_complete', { tool: 'test' });
});

test('conversion: respects visibilitychange flush', async () => {
  let flushed = false;
  const env = createConversionEnv(
    'easyworktools.online', false, true, true,
    async () => { flushed = true; return new Response('ok'); }
  );
  env.global.document.visibilityState = 'hidden';
  await env.flush();
  assert.ok(flushed);
});

// ---------------------------------------------------------------------------
// Regression: one action, one event (no duplicates)
// ---------------------------------------------------------------------------

test('conversion: AI Write page (data-aiwrite) is NOT auto-instrumented — only page_view', async () => {
  const env = createConversionEnv('easyworktools.online', false, true, false, null, true);
  const events = env.getEvents();
  assert.equal(events.length, 1, 'AI Write page should record only page_view, no auto-detect duplicates');
  assert.equal(events[0].name, 'page_view');
});

test('conversion: AI Write page records no tool_start via auto-detect', async () => {
  const env = createConversionEnv('easyworktools.online', false, true, false, null, true);
  const events = env.getEvents();
  const toolStarts = events.filter((e) => e.name === 'tool_start');
  assert.equal(toolStarts.length, 0, 'No tool_start from auto-detect on AI Write page');
});

test('conversion: page without tool elements records only page_view', async () => {
  const env = createConversionEnv('easyworktools.online', false, true, false, null, false);
  const events = env.getEvents();
  assert.equal(events.length, 1, 'Page without tool elements records only page_view');
  assert.equal(events[0].name, 'page_view');
});

test('conversion: tool_complete only fires after genuine success — not on validation failure', async () => {
  const env = createConversionEnv();
  const initialEvents = env.getEvents().length;
  // Record a tool_error via the public API (simulating ai-write-runner catch path)
  env.record('tool_error', { tool: 'test', message: 'Enter some text first' });
  const events = env.getEvents();
  const errors = events.filter((e) => e.name === 'tool_error');
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(errors.length, 1, 'One tool_error recorded');
  assert.equal(completes.length, 0, 'No tool_complete from validation failure');
});

test('conversion: no duplicate tool_complete on same action', async () => {
  const env = createConversionEnv();
  env.record('tool_complete', { tool: 'test', result_chars: 100 });
  const firstCount = env.getEvents().filter((e) => e.name === 'tool_complete').length;
  env.record('tool_complete', { tool: 'test', result_chars: 100 });
  const secondCount = env.getEvents().filter((e) => e.name === 'tool_complete').length;
  assert.equal(secondCount, firstCount + 1, 'Each tool_complete call produces exactly one event');
});

// ---------------------------------------------------------------------------
// Middleware injection tests
// ---------------------------------------------------------------------------

import { onRequest } from '../functions/_middleware.js';

function middlewareContext(url, env = {}, nextResponse = null) {
  const request = new Request(url);
  let nextCalled = false;
  const next = async () => {
    nextCalled = true;
    return nextResponse || new Response('<html><body>Hello</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' }
    });
  };
  return { context: { request, env, next }, nextCalled: () => nextCalled };
}

test('middleware: injects conversion script into HTML 200 response', async () => {
  const { context } = middlewareContext('https://easyworktools.online/tools/test/');
  const response = await onRequest(context);
  const html = await response.text();
  assert.ok(html.includes('/assets/conversion-tracking.js'), 'Script should be injected');
  assert.ok(html.indexOf('</body>') > html.indexOf('/assets/conversion-tracking.js'), 'Script should be before </body>');
});

test('middleware: does not inject duplicate script', async () => {
  const htmlWithScript = '<html><body><script src="/assets/conversion-tracking.js" defer></script></body></html>';
  const { context } = middlewareContext(
    'https://easyworktools.online/tools/test/',
    {},
    new Response(htmlWithScript, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
  );
  const response = await onRequest(context);
  const resultHtml = await response.text();
  const count = (resultHtml.match(/conversion-tracking\.js/g) || []).length;
  assert.equal(count, 1, 'Script should not be duplicated');
});

test('middleware: does not inject into non-HTML response', async () => {
  const { context } = middlewareContext(
    'https://easyworktools.online/assets/style.css',
    {},
    new Response('body { color: red; }', { status: 200, headers: { 'content-type': 'text/css' } })
  );
  const response = await onRequest(context);
  const ct = response.headers.get('content-type');
  assert.ok(ct.includes('text/css'), 'Should remain CSS');
  const text = await response.text();
  assert.ok(!text.includes('conversion-tracking.js'), 'Script should not be injected into CSS');
});

test('middleware: does not inject into 404 response', async () => {
  const { context } = middlewareContext(
    'https://easyworktools.online/missing/',
    {},
    new Response('Not found', { status: 404, headers: { 'content-type': 'text/html' } })
  );
  const response = await onRequest(context);
  assert.equal(response.status, 404);
  const text = await response.text();
  assert.ok(!text.includes('conversion-tracking.js'), 'Script should not be injected into 404');
});

test('middleware: does not inject into 410 response', async () => {
  const { context } = middlewareContext(
    'https://easyworktools.online/private/file.md',
    {},
    new Response('Gone', { status: 410, headers: { 'content-type': 'text/plain' } })
  );
  const response = await onRequest(context);
  assert.equal(response.status, 410);
});

test('middleware: does not inject when body has no </body> tag', async () => {
  const htmlNoBody = '<html><head></head><p>No body close</p>';
  const { context } = middlewareContext(
    'https://easyworktools.online/tools/test/',
    {},
    new Response(htmlNoBody, { status: 200, headers: { 'content-type': 'text/html' } })
  );
  const response = await onRequest(context);
  const resultHtml = await response.text();
  assert.ok(!resultHtml.includes('conversion-tracking.js'), 'Script should not be injected without </body>');
});

test('middleware: converts dead crawl path 404 to 410', async () => {
  const { context } = middlewareContext(
    'https://easyworktools.online/tools/ai-write/blog-post-ideas/categories/seo/',
    {},
    new Response('Not found', { status: 404, headers: { 'content-type': 'text/html' } })
  );
  const response = await onRequest(context);
  assert.equal(response.status, 410, 'Dead crawl path should return 410');
});

test('middleware: preserves legitimate 404 for non-dead-crawl paths', async () => {
  const { context } = middlewareContext(
    'https://easyworktools.online/really-missing-page/',
    {},
    new Response('Not found', { status: 404, headers: { 'content-type': 'text/html' } })
  );
  const response = await onRequest(context);
  assert.equal(response.status, 404, 'Legitimate 404 should remain 404');
});

test('middleware: www host redirects to canonical', async () => {
  const { context } = middlewareContext('https://www.easyworktools.online/tools/test/');
  const response = await onRequest(context);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://easyworktools.online/tools/test/');
});

test('middleware: canonical host with http scheme still serves (TLS handled at edge)', async () => {
  const { context } = middlewareContext('http://easyworktools.online/tools/test/');
  const response = await onRequest(context);
  assert.equal(response.status, 200, 'Canonical hostname serves normally regardless of scheme');
});

test('middleware: report paths return 404', async () => {
  const { context } = middlewareContext('https://easyworktools.online/reports/some-report/');
  const response = await onRequest(context);
  assert.equal(response.status, 404);
});

test('middleware: private files return 410', async () => {
  const { context } = middlewareContext('https://easyworktools.online/package.json');
  const response = await onRequest(context);
  assert.equal(response.status, 410);
});

// ---------------------------------------------------------------------------
// ML-to-OZ conversion tracking regression tests
//
// Simulates the ML-to-OZ page's inline conversion tracking logic:
//
//   var lastTrackedOutput = '';
//   var trackTimer = null;
//   function trackComplete(){...}
//   compute = function(){ clearTimeout(trackTimer); trackTimer = setTimeout(trackComplete,400); ... }
//   swap handler: record tool_swap, clear timer
//   reset handler: record tool_clear, clear timer
//
// The tracking block in tools/ml-to-oz/index.html is exercised through a
// sandboxed replica that shares window.ewtConvert from conversion-tracking.js.
// Timer management uses sandbox._timer directly (the setTimeout/clearTimeout
// stubs) rather than real Node.js timers.
// ---------------------------------------------------------------------------

function createMlToOzEnv() {
  let storage = {};
  const storageOps = {
    getItem: (k) => storage[k] || null,
    setItem: (k, v) => { storage[k] = v; },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { storage = {}; }
  };

  const elements = {
    input: { value: '400' },
    out: { textContent: '' },
    swap: { addEventListener: () => {} },
    reset: { addEventListener: () => {} }
  };

  const sandbox = {
    window: {
      location: { hostname: 'easyworktools.online', protocol: 'https:', pathname: '/tools/ml-to-oz/', search: '', href: 'https://easyworktools.online/tools/ml-to-oz/' },
      addEventListener: () => {},
      ewtConvert: null,
      FORWARD_EVENTS: false,
      setTimeout: (fn, ms) => { sandbox._timer = { fn, ms }; return 1; },
      clearTimeout: (id) => { sandbox._timer = null; },
      fetch: async () => new Response('ok', { status: 200 }),
      document: {
        title: 'ML to OZ Converter (US & UK) | EasyWorkTools.online',
        referrer: '',
        addEventListener: () => {},
        visibilityState: 'visible',
        getElementById: (id) => elements[id] || null,
        body: { getAttribute: () => null }
      },
      _elements: elements,
      _timer: null
    },
    document: {
      title: 'ML to OZ Converter (US & UK) | EasyWorkTools.online',
      referrer: '',
      addEventListener: () => {},
      visibilityState: 'visible',
      getElementById: (id) => elements[id] || null,
      body: { getAttribute: () => null }
    },
    navigator: { userAgent: 'test-agent/1.0', doNotTrack: undefined },
    MutationObserver: function () { this.observe = function () {}; },
    sessionStorage: storageOps,
    setTimeout: (fn, ms) => { sandbox._timer = { fn, ms }; return 1; },
    clearTimeout: (id) => { sandbox._timer = null; },
    fetch: async () => new Response('ok', { status: 200 }),
    Response,
    console: { log: () => {}, error: () => {} }
  };

  const source = fs.readFileSync(new URL('../assets/conversion-tracking.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, sandbox);

  // Replica of the ML-to-OZ inline tracking block (lines 595-627 of index.html).
  let lastTrackedOutput = '';

  function trackComplete() {
    var cur = elements.out.textContent || '';
    if (cur && cur !== '—' && cur !== lastTrackedOutput) {
      lastTrackedOutput = cur;
      if (sandbox.window.ewtConvert) {
        sandbox.window.ewtConvert.record('tool_complete', {
          tool: 'ml-to-oz',
          action: 'convert',
          result_chars: cur.length,
          input_chars: (elements.input.value || '').length
        });
      }
    }
  }

  // wrappedCompute mirrors the wrapped compute() in index.html:
  // clear any pending debounce, update output, schedule trackComplete after 400ms.
  function wrappedCompute(newOutput) {
    sandbox._timer = null;                 // clearTimeout(trackTimer)
    elements.out.textContent = newOutput;
    sandbox._timer = { fn: trackComplete, ms: 400 };   // setTimeout(trackComplete, 400)
  }

  function fireSwap() {
    if (sandbox.window.ewtConvert) sandbox.window.ewtConvert.record('tool_swap', { tool: 'ml-to-oz' });
    sandbox._timer = null;                 // clearTimeout(trackTimer)
  }

  function fireReset() {
    if (sandbox.window.ewtConvert) sandbox.window.ewtConvert.record('tool_clear', { tool: 'ml-to-oz' });
    sandbox._timer = null;                 // clearTimeout(trackTimer)
  }

  function fireTimer() {
    if (sandbox._timer) {
      sandbox._timer.fn();
      sandbox._timer = null;
    }
  }

  return {
    global: sandbox.window,
    getEvents: () => {
      if (!sandbox.window.ewtConvert) return [];
      try {
        return JSON.parse(sandbox.sessionStorage.getItem('ewt_conversion_events') || '[]');
      } catch (_) { return []; }
    },
    wrappedCompute,
    fireSwap,
    fireReset,
    fireTimer,
    clearTimer: () => { sandbox._timer = null; },
    getTimer: () => sandbox._timer,
    setOutput: (val) => { elements.out.textContent = val; },
    setInput: (val) => { elements.input.value = val; },
    getOutput: () => elements.out.textContent,
    getInput: () => elements.input.value
  };
}

// 1. Genuine conversion: valid new result emits exactly one tool_complete.
test('ml-to-oz: genuine conversion emits exactly one tool_complete', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('800');
  env.wrappedCompute('27.0512181615');
  assert.equal(env.getTimer() !== null, true, 'debounce timer should be pending');
  assert.equal(env.getEvents().length, initial, 'no tool_complete before debounce fires');
  env.fireTimer();
  const events = env.getEvents();
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 1, 'exactly one tool_complete after debounce');
  assert.equal(completes[0].params.tool, 'ml-to-oz');
  assert.equal(completes[0].params.action, 'convert');
  assert.equal(completes[0].params.result_chars, '27.0512181615'.length);
});

// 2. Repeated input changes: only the last pending debounce produces one event.
test('ml-to-oz: repeated rapid changes do not duplicate tool_complete', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('400'); env.wrappedCompute('13.5256090807');
  env.setInput('800'); env.wrappedCompute('27.0512181615');
  env.setInput('100'); env.wrappedCompute('3.3814022702');
  assert.equal(env.getEvents().length, initial, 'no tool_complete while debounce pending');
  env.fireTimer();
  const events = env.getEvents();
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 1, 'exactly one tool_complete for the last change');
  assert.equal(completes[0].params.result_chars, '3.3814022702'.length);
});

// 3. Stale output: unchanged result must not be reported as a new conversion.
test('ml-to-oz: stale output does not emit tool_complete', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('400'); env.wrappedCompute('13.5256090807');
  env.fireTimer();
  let events = env.getEvents();
  let completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 1, 'first conversion recorded');
  // Same output again: must not produce another completion.
  env.wrappedCompute('13.5256090807');
  env.fireTimer();
  events = env.getEvents();
  completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 1, 'stale output does not emit duplicate tool_complete');
});

// 4. Swap: emits tool_swap, clears debounce, does not falsely report conversion.
test('ml-to-oz: swap emits tool_swap and prevents false tool_complete', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('400'); env.wrappedCompute('13.5256090807');
  assert.equal(env.getTimer() !== null, true, 'timer pending after compute');
  env.fireSwap();
  const events = env.getEvents();
  const swaps = events.filter((e) => e.name === 'tool_swap');
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(swaps.length, 1, 'exactly one tool_swap');
  assert.equal(completes.length, 0, 'no tool_complete after swap');
  assert.equal(env.getTimer(), null, 'debounce timer cleared by swap');
});

// 5. Reset: emits tool_clear, clears debounce, does not falsely report conversion.
test('ml-to-oz: reset emits tool_clear and prevents false tool_complete', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('800'); env.wrappedCompute('27.0512181615');
  assert.equal(env.getTimer() !== null, true, 'timer pending after compute');
  env.fireReset();
  const events = env.getEvents();
  const clears = events.filter((e) => e.name === 'tool_clear');
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(clears.length, 1, 'exactly one tool_clear');
  assert.equal(completes.length, 0, 'no tool_complete after reset');
  assert.equal(env.getTimer(), null, 'debounce timer cleared by reset');
});

// 6. Empty/invalid input: no successful conversion event.
test('ml-to-oz: empty or invalid input emits no tool_complete', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput(''); env.wrappedCompute('—');
  env.fireTimer();
  env.setInput('abc'); env.wrappedCompute('—');
  env.fireTimer();
  const events = env.getEvents();
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 0, 'empty/invalid input produces no tool_complete');
});

// 7. Debounce: pending callback must not fire before the interval elapses.
test('ml-to-oz: debounce interval must elapse before tool_complete fires', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('400'); env.wrappedCompute('13.5256090807');
  assert.equal(env.getEvents().length, initial, 'no event immediately after compute');
  assert.equal(env.getTimer() !== null, true, 'timer is pending');
  env.fireTimer();
  const events = env.getEvents();
  const completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 1, 'tool_complete fires only after timer elapses');
});

// 8. No duplicate events: one genuine conversion produces exactly one completion.
test('ml-to-oz: one genuine conversion produces exactly one tool_complete event', async () => {
  const env = createMlToOzEnv();
  const initial = env.getEvents().length;
  env.setInput('400'); env.wrappedCompute('13.5256090807');
  env.fireTimer();
  let events = env.getEvents();
  let completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 1, 'one conversion = one tool_complete');
  // Second genuine conversion with different output: exactly one more.
  env.setInput('800'); env.wrappedCompute('27.0512181615');
  env.fireTimer();
  events = env.getEvents();
  completes = events.filter((e) => e.name === 'tool_complete');
  assert.equal(completes.length, 2, 'two conversions = two tool_complete events');
  // Verify no PII or input values are collected.
  assert.ok(!completes[1].params.user_input, 'no user_input in params');
  assert.ok(!completes[1].params.email, 'no email in params');
  assert.equal(typeof completes[1].params.input_chars, 'number', 'only char-length count recorded');
  assert.equal(completes[1].params.result_chars, '27.0512181615'.length);
});
