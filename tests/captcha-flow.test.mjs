/* Targeted browser-side Turnstile flow tests.
 *
 * These run assets/feedback-form.js in a small fake DOM. Tokens here are
 * synthetic strings only; no real Turnstile token, secret or message is used.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(REPO, 'assets/feedback-form.js'), 'utf8');

function matches(el, selector) {
  if (selector === 'span') return el.tagName === 'SPAN';
  if (selector === '.feedback-actions') return el.className.split(/\s+/).includes('feedback-actions');
  if (selector === '.cf-turnstile-response') return el.className.split(/\s+/).includes('cf-turnstile-response');
  const named = selector.match(/^input\[name="([^"]+)"\]$/);
  if (named) return el.tagName === 'INPUT' && el.attrs.name === named[1];
  return false;
}

function makeEl(tagName, className = '') {
  const el = {
    tagName: String(tagName).toUpperCase(),
    id: '',
    className,
    textContent: '',
    innerHTML: '',
    value: '',
    disabled: false,
    attrs: {},
    children: [],
    parentNode: null,
    listeners: Object.create(null),
    style: { setProperty() {}, removeProperty() {} },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    insertBefore(child, ref) {
      const at = this.children.indexOf(ref);
      this.children.splice(at < 0 ? this.children.length : at, 0, child);
      child.parentNode = this;
      return child;
    },
    dispatch(type, event = {}) { for (const fn of this.listeners[type] || []) fn(event); },
    contains(node) {
      for (let cur = node; cur; cur = cur.parentNode) if (cur === this) return true;
      return false;
    },
    querySelector(selector) { return findAll(this, selector)[0] || null; },
    querySelectorAll(selector) { return findAll(this, selector); },
    reset() { this.wasReset = true; }
  };
  return el;
}

function findAll(root, selector) {
  const out = [];
  const walk = (node) => {
    for (const child of node.children) {
      if (matches(child, selector)) out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
}

function harness({ tokenFromCallback = '', tokenFromInput = '', tokenFromApi = '', fetchImpl } = {}) {
  const form = makeEl('form', 'feedback-form');
  form.id = 'toolFeedbackFormLocal';
  form._fields = {
    requestType: 'Help',
    toolName: 'Age Calculator',
    email: 'visitor@example.test',
    details: 'Synthetic test details that are long enough to pass validation.'
  };

  const statusSpan = makeEl('span');
  const status = makeEl('p', 'form-status');
  status.id = 'feedbackStatus';
  status.appendChild(statusSpan);

  const btn = makeEl('button');
  btn.id = 'feedbackSubmitBtn';

  const actions = makeEl('div', 'feedback-actions');
  form.appendChild(actions);

  const tokenInput = makeEl('input');
  tokenInput.setAttribute('name', 'cf-turnstile-response');
  tokenInput.setAttribute('type', 'hidden');
  tokenInput.className = ''; // Turnstile adds a NAME, not this class.
  tokenInput.value = tokenFromInput;
  form.appendChild(tokenInput);

  const head = makeEl('head');
  const scripts = [];
  let clock = 1_000_000;
  let turnstileOptions = null;
  let resetCount = 0;

  const turnstile = {
    render(box, options) {
      turnstileOptions = options;
      box.rendered = true;
      return 'synthetic-widget-id';
    },
    getResponse() { return tokenFromApi; },
    reset() { resetCount += 1; }
  };

  const document = {
    readyState: 'complete',
    getElementById(id) {
      return { toolFeedbackFormLocal: form, feedbackStatus: status, feedbackSubmitBtn: btn }[id] || null;
    },
    createElement(tag) { return makeEl(tag); },
    head,
    addEventListener() {}
  };

  const window = {
    EWT_FEEDBACK_ENDPOINT: '/api/feedback',
    EWT_TURNSTILE_SITE_KEY: 'synthetic-site-key',
    turnstile,
    addEventListener() {}
  };

  class FakeFormData {
    constructor() {
      this.values = form._fields;
    }
    get(name) { return this.values[name] == null ? '' : this.values[name]; }
  }

  const calls = [];
  const defaultFetch = async () => new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
  const recordedFetch = async (url, init) => {
    calls.push({ url, init });
    return (fetchImpl || defaultFetch)(url, init);
  };

  const context = vm.createContext({
    document,
    window,
    FormData: FakeFormData,
    fetch: recordedFetch,
    Date: { now: () => clock },
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout() {},
    console: { error() {}, warn() {}, log() {} }
  });
  vm.runInContext(SOURCE, context, { filename: 'assets/feedback-form.js' });

  return {
    form,
    statusText: () => statusSpan.textContent,
    statusKind: () => status.className,
    calls,
    scripts,
    window,
    turnstile,
    getTurnstileOptions: () => turnstileOptions,
    getResetCount: () => resetCount,
    startWidget() {
      assert.ok(typeof window.ewtTurnstileReady === 'function', 'Turnstile onload callback was registered');
      window.ewtTurnstileReady();
      assert.ok(turnstileOptions, 'Turnstile widget was rendered');
    },
    succeed(token = tokenFromCallback || 'synthetic-callback-token') {
      turnstileOptions.callback(token);
    },
    expire() { turnstileOptions['expired-callback'](); },
    failWidget() { turnstileOptions['error-callback'](); },
    advanceClock(ms) { clock += ms; },
    submit() {
      for (const fn of form.listeners.submit || []) fn({ preventDefault() {} });
    }
  };
}

async function settle() {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
}

test('captcha: Turnstile success callback token is submitted and success is shown only after ok:true', async () => {
  const h = harness({ tokenFromCallback: 'synthetic-callback-token' });
  h.startWidget();
  h.succeed();
  h.submit();
  await settle();

  assert.equal(h.calls.length, 1);
  const body = JSON.parse(h.calls[0].init.body);
  assert.equal(body.turnstileToken, 'synthetic-callback-token');
  assert.match(h.statusText(), /Request sent successfully/);
  assert.equal(h.form.wasReset, true);
  assert.equal(h.getResetCount(), 1);
});

test('captcha: hidden input is read by NAME even when it has no class', async () => {
  const h = harness({ tokenFromInput: 'synthetic-input-token', tokenFromApi: '' });
  h.startWidget();
  h.submit();
  await settle();

  assert.equal(h.calls.length, 1);
  assert.equal(JSON.parse(h.calls[0].init.body).turnstileToken, 'synthetic-input-token');
  assert.match(h.statusText(), /Request sent successfully/);
});

test('captcha: getResponse() is used when neither callback nor input has populated a token', async () => {
  const h = harness({ tokenFromApi: 'synthetic-api-token' });
  h.startWidget();
  h.submit();
  await settle();

  assert.equal(JSON.parse(h.calls[0].init.body).turnstileToken, 'synthetic-api-token');
});

test('captcha: missing token shows the security-check error without fetching', async () => {
  const h = harness();
  h.startWidget();
  h.submit();
  await settle();

  assert.equal(h.calls.length, 0);
  assert.match(h.statusText(), /Please complete the security check/);
  assert.equal(h.getResetCount(), 1);
});

test('captcha: expired and errored widgets clear the stored token', async () => {
  const h = harness({ tokenFromCallback: 'synthetic-expiring-token' });
  h.startWidget();
  h.succeed();
  h.expire();
  h.submit();
  await settle();

  assert.equal(h.calls.length, 0);
  assert.match(h.statusText(), /Please complete the security check/);

  const retry = harness({ tokenFromCallback: 'synthetic-error-token' });
  retry.startWidget();
  retry.succeed();
  retry.failWidget();
  retry.submit();
  await settle();
  assert.equal(retry.calls.length, 0);
});

test('captcha: a token older than the local freshness window is not reused', async () => {
  const h = harness({ tokenFromCallback: 'synthetic-old-token' });
  h.startWidget();
  h.succeed();
  h.advanceClock(5 * 60 * 1000);
  h.submit();
  await settle();

  assert.equal(h.calls.length, 0);
  assert.match(h.statusText(), /Please complete the security check/);
});

test('captcha: failed submission resets the widget, preserves fields and allows retry', async () => {
  let attempt = 0;
  let secondToken = '';
  const h = harness({
    fetchImpl: async (url, init) => {
      attempt += 1;
      if (attempt === 1) {
        return new Response(JSON.stringify({ ok: false, error: 'CAPTCHA_FAILED' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      secondToken = JSON.parse(init.body).turnstileToken;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  });
  h.startWidget();
  h.succeed('synthetic-first-token');
  h.submit();
  await settle();
  assert.match(h.statusText(), /security check failed/);
  assert.equal(h.form.wasReset, undefined, 'user-entered fields are preserved on failure');
  assert.ok(h.getResetCount() >= 1, 'widget is reset after failure');

  h.succeed('synthetic-second-token');
  h.submit();
  await settle();
  assert.equal(attempt, 2);
  assert.equal(secondToken, 'synthetic-second-token');
  assert.match(h.statusText(), /Request sent successfully/);
});

test('captcha: a response without ok:true never shows success', async () => {
  const h = harness({
    fetchImpl: async () => new Response(JSON.stringify({ ok: false, error: 'DELIVERY_FAILED' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    })
  });
  h.startWidget();
  h.succeed('synthetic-delivery-failure-token');
  h.submit();
  await settle();

  assert.match(h.statusText(), /could not send your request/);
  assert.equal(h.form.wasReset, undefined);
});

test('captcha: duplicate submit is ignored while a request is in flight', async () => {
  let resolveFetch;
  const h = harness({
    fetchImpl: () => new Promise((resolve) => { resolveFetch = resolve; })
  });
  h.startWidget();
  h.succeed('synthetic-duplicate-token');
  h.submit();
  h.submit();
  h.submit();
  await settle();
  assert.equal(h.calls.length, 1);

  resolveFetch(new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  }));
  await settle();
  assert.match(h.statusText(), /Request sent successfully/);
});
