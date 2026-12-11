// EasyWorkTools.online — Privacy-conscious conversion tracking.
// No cookies, no third-party scripts, no PII. Events live in sessionStorage only.
// No GA4 Measurement ID or API Secret is ever embedded in client-side JavaScript.
// A future GA4 integration must use a secure server-side endpoint or an
// appropriately authorized integration; this module forwards events to the
// same-origin /api/conversion-events endpoint only when the owner configures it.
//
// Integration: injected by functions/_middleware.js into all text/html responses.
// Manual: add <script src="/assets/conversion-tracking.js" defer></script> before </body>.

(function () {
  'use strict';

  var STORAGE_KEY = 'ewt_conversion_events';
  var MAX_EVENTS = 100;
  var SEND_ENDPOINT = '/api/conversion-events';
  var FLUSH_INTERVAL_MS = 30000;
  var FLUSH_ON_HIDDEN = true;

  // Owner-configurable: set to true to forward locally-stored events to the
  // same-origin /api/conversion-events endpoint. Defaults to false (local only).
  // Set window.FORWARD_EVENTS = true before this script loads to enable.
  var FORWARD_EVENTS = (typeof window !== 'undefined' && window.FORWARD_EVENTS === true);

  var events = [];
  var timer = null;
  var flushing = false;

  function nowIso() {
    return new Date().toISOString();
  }

  function readStorage() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          events = parsed.slice(-MAX_EVENTS);
        }
      }
    } catch (e) {
      events = [];
    }
  }

  function writeStorage() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(-MAX_EVENTS)));
    } catch (e) {
      // sessionStorage may be disabled; events are still held in memory.
    }
  }

  function pagePath() {
    return window.location.pathname + window.location.search;
  }

  function pageTitle() {
    return document.title || '';
  }

  function referrer() {
    return document.referrer || '';
  }

  function userAgent() {
    return navigator.userAgent || '';
  }

  function isDoNotTrack() {
    return navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes'
      || window.doNotTrack === '1';
  }

  function shouldTrack() {
    if (isDoNotTrack()) return false;
    if (window.location.hostname !== 'easyworktools.online') return false;
    return true;
  }

  function safeParam(value) {
    if (value === null || value === undefined) return undefined;
    if (typeof value === 'string') return value.slice(0, 500);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    return String(value).slice(0, 500);
  }

  function record(eventName, params) {
    if (!shouldTrack()) return;
    var cleanParams = {};
    if (params && typeof params === 'object') {
      Object.keys(params).forEach(function (key) {
        cleanParams[key] = safeParam(params[key]);
      });
    }
    var ev = {
      name: eventName,
      time: nowIso(),
      path: pagePath(),
      title: pageTitle(),
      ref: referrer(),
      ua: userAgent().substring(0, 200),
      params: cleanParams
    };
    events.push(ev);
    if (events.length > MAX_EVENTS) {
      events = events.slice(-MAX_EVENTS);
    }
    writeStorage();
    scheduleFlush();
  }

  function scheduleFlush() {
    if (flushing) return;
    if (!FORWARD_EVENTS) return;
    if (timer) return;
    timer = setTimeout(flush, FLUSH_INTERVAL_MS);
  }

  function flush() {
    if (flushing) return;
    if (timer) { clearTimeout(timer); timer = null; }
    flushing = true;
    var toSend = events.slice();
    events = [];
    writeStorage();
    if (toSend.length === 0 || !FORWARD_EVENTS) {
      flushing = false;
      return;
    }
    var payload = {
      events: toSend.map(function (ev) {
        return {
          name: ev.name,
          time: ev.time,
          params: Object.assign({
            page_path: ev.path,
            page_title: ev.title,
            page_referrer: ev.ref,
            user_agent: ev.ua
          }, ev.params || {})
        };
      })
    };
    fetch(SEND_ENDPOINT, {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      credentials: 'same-origin',
      keepalive: true
    }).catch(function () {
      // Silently ignore network errors; events remain in memory only.
    }).then(function () {
      flushing = false;
    });
  }

  if (FLUSH_ON_HIDDEN) {
    // visibilitychange fires more reliably than beforeunload, especially on mobile.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    });
  }

  // Public API: window.ewtConvert.record(name, params) | window.ewtConvert.flush()
  window.ewtConvert = window.ewtConvert || {
    record: record,
    flush: flush
  };

  // ------------------------------------------------------------------
  // Generic tool auto-detection for non-AI-Write pages.
  //
  // Many tool pages have inline scripts with their own button handlers.
  // Instead of editing 200+ HTML files, this module detects common tool UI
  // patterns and instruments them generically:
  //   - A primary action button (process/generate/convert/calculate)
  //   - A result output area (textarea/div showing the tool result)
  //   - Copy / download buttons
  //
  // AI Write tools use the shared runner (assets/ai-write-runner.js) which
  // calls window.ewtConvert directly with the new schema.
  // ------------------------------------------------------------------

  function findByIdPattern(patterns) {
    for (var i = 0; i < patterns.length; i++) {
      var el = document.getElementById(patterns[i]);
      if (el) return el;
    }
    return null;
  }

  function hasClass(el, cls) {
    return el && el.classList && el.classList.contains(cls);
  }

  function getElementText(el) {
    if (!el) return '';
    return (el.textContent || el.value || '').toString();
  }

  function autoDetectTool() {
    // AI Write pages are instrumented authoritatively by assets/ai-write-runner.js
    // (data-aiwrite attribute). Skip them here to avoid duplicate tool_start,
    // tool_complete, tool_copy, tool_download, tool_swap, tool_clear, tool_error events.
    if (document.body && document.body.getAttribute('data-aiwrite')) return;

    var processBtn = findByIdPattern([
      'processBtn', 'generateBtn', 'convertBtn', 'calculateBtn', 'submitBtn',
      'runBtn', 'executeBtn', 'computeBtn'
    ]);
    var outputEl = findByIdPattern(['outputText', 'resultText', 'result', 'output']);
    var copyBtn = findByIdPattern(['copyBtn', 'copyResult']);
    var downloadBtn = findByIdPattern(['downloadBtn', 'downloadResult']);
    var slugEl = document.body;
    var slug = slugEl.getAttribute('data-tool-slug')
      || slugEl.getAttribute('data-aiwrite')
      || slugEl.getAttribute('data-tool')
      || pagePath().replace(/\/+$/, '').split('/').pop() || 'unknown';

    if (!processBtn && !outputEl) return; // Not a tool page

    var lastOutput = '';
    var processing = false;

    function fireComplete() {
      var currentOutput = getElementText(outputEl);
      if (currentOutput && currentOutput !== lastOutput) {
        lastOutput = currentOutput;
        window.ewtConvert.record('tool_complete', {
          tool: slug,
          output_chars: currentOutput.length
        });
      }
    }

    if (processBtn && !processBtn.dataset.ewtInstrumented) {
      processBtn.dataset.ewtInstrumented = '1';
      var originalClick = processBtn.onclick;
      processBtn.addEventListener('click', function () {
        if (processing) return;
        processing = true;
        window.ewtConvert.record('tool_start', { tool: slug });
        // Defer completion check so the tool's own logic runs first.
        setTimeout(function () {
          fireComplete();
          processing = false;
        }, 100);
        if (originalClick) originalClick();
      });
    }

    if (copyBtn && !copyBtn.dataset.ewtInstrumented) {
      copyBtn.dataset.ewtInstrumented = '1';
      copyBtn.addEventListener('click', function () {
        setTimeout(function () {
          var currentOutput = getElementText(outputEl);
          window.ewtConvert.record('tool_copy', {
            tool: slug,
            result_chars: currentOutput.length
          });
        }, 50);
      });
    }

    if (downloadBtn && !downloadBtn.dataset.ewtInstrumented) {
      downloadBtn.dataset.ewtInstrumented = '1';
      downloadBtn.addEventListener('click', function () {
        var currentOutput = getElementText(outputEl);
        window.ewtConvert.record('tool_download', {
          tool: slug,
          result_chars: currentOutput.length
        });
      });
    }

    // Detect error states: look for common error/status indicators.
    var statusEl = findByIdPattern(['statusLine', 'status', 'errorMsg']);
    if (statusEl) {
      var observer = new MutationObserver(function () {
        var text = getElementText(statusEl);
        if (/error|failed|invalid/i.test(text)) {
          window.ewtConvert.record('tool_error', { tool: slug, message: text.slice(0, 200) });
        }
      });
      observer.observe(statusEl, { childList: true, subtree: true, characterData: true });
    }
  }

  // Auto-detect after DOM ready.
  function initAutoDetect() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoDetectTool);
    } else {
      autoDetectTool();
    }
  }

  // Auto-record page view.
  readStorage();
  record('page_view');

  // Initialize generic tool detection.
  initAutoDetect();

})();
