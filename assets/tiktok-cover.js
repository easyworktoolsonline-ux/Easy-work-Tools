export function publicVideo(text) {
  const invalid = new Error('Paste a TikTok video link, such as https://www.tiktok.com/@name/video/1234567890.');
  let url;
  try { url = new URL(text.trim()); } catch { throw invalid; }
  const short = ['vm.tiktok.com','vt.tiktok.com'].includes(url.hostname);
  const main = ['www.tiktok.com','m.tiktok.com','tiktok.com'].includes(url.hostname);
  const validPath = short ? /^\/[\w-]+\/?$/ : /^\/(?:@[\w.]+\/video\/\d+|t\/[\w-]+|v\/\d+\.html)\/?$/;
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password || url.port ||
      !(short || main) || !validPath.test(url.pathname)) throw invalid;
  return 'https://' + url.hostname + url.pathname;
}

function mount(form) {
  const el = id => document.getElementById(id);
  const input = el('coverUrl');
  const preview = el('coverPreview');
  const image = el('coverImage');
  const status = el('coverStatus');
  const submit = el('coverSubmit');
  const unavailable = 'No cover was available. Open the public video in a browser and try its full link. Private, removed or restricted posts may not work.';
  let active, original, converted;
  function clear() {
    active?.abort();
    active = null;
    submit.disabled = false;
    submit.textContent = 'Get cover';
    preview.hidden = true;
    image.removeAttribute('src');
    if (original) URL.revokeObjectURL(original);
    if (converted) URL.revokeObjectURL(converted);
    original = converted = null;
    status.textContent = '';
  }
  input.addEventListener('input',clear);
  form.addEventListener('reset',()=>{ clear(); input.focus(); });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    clear();
    let target;
    try { target = publicVideo(input.value); }
    catch (err) { status.textContent = err.message; input.focus(); return; }
    const request = active = new AbortController();
    const timer = setTimeout(()=>request.abort(),30000);
    const options = { signal:request.signal, credentials:'omit' };
    submit.disabled = true;
    submit.textContent = 'Finding cover…';
    status.textContent = 'Checking the public video…';
    try {
      const res = await fetch('/api/thumbnail?url='+encodeURIComponent(target),options);
      if (!res.ok) throw new Error();
      const info = await res.json();
      if (!info.ok || info.platform !== 'tiktok' || !info.image) throw new Error();
      const file = await fetch('/api/thumbnail?img='+encodeURIComponent(info.image),options);
      if (!file.ok) throw new Error();
      const blob = await file.blob();
      if (active !== request) return;
      if (!/^image\/(png|jpeg|webp|avif|gif)$/.test(blob.type)) throw new Error();
      image.src = original = URL.createObjectURL(blob);
      await image.decode();
      if (active !== request) return;
      const ext = blob.type.split('/')[1].replace('jpeg','jpg');
      el('coverMeta').textContent = image.naturalWidth+' × '+image.naturalHeight+' px · '+ext.toUpperCase();
      el('coverTitle').textContent = info.title || 'TikTok cover';
      el('coverSave').href = original;
      el('coverSave').download = 'tiktok-cover-original.'+ext;
      preview.hidden = false;
      status.textContent = 'Cover ready. Choose a format to save it.';
    } catch {
      if (active === request) status.textContent = !navigator.onLine ? 'You appear to be offline. Reconnect and try again.' :
        request.signal.aborted ? 'The request timed out. Try again.' : unavailable;
    } finally {
      clearTimeout(timer);
      if (active === request) {
        submit.disabled = false;
        submit.textContent = 'Get cover';
      }
    }
  });
  for (const button of preview.querySelectorAll('[data-format]')) {
    button.addEventListener('click',async ()=>{
      const request = active;
      const ext = button.dataset.format;
      const canvas = document.createElement('canvas');
      try {
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        if (canvas.width * canvas.height > 24000000) throw new Error();
        const ctx = canvas.getContext('2d');
        if (ext === 'jpg') {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0,0,canvas.width,canvas.height);
        }
        ctx.drawImage(image,0,0);
        const blob = await new Promise(resolve=>canvas.toBlob(resolve,ext==='jpg'?'image/jpeg':'image/png',0.95));
        if (active !== request) return;
        if (!blob) throw new Error();
        if (converted) URL.revokeObjectURL(converted);
        const a = document.createElement('a');
        a.download = 'tiktok-cover.'+ext;
        a.href = converted = URL.createObjectURL(blob);
        document.body.append(a);
        a.click();
        a.remove();
      } catch {
        status.textContent = 'Conversion unavailable. Save the original image instead.';
      }
    });
  }
}
if (typeof document !== 'undefined') mount(document.getElementById('coverForm'));
