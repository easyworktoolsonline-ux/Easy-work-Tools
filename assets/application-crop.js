const kit = document.getElementById('cropKit');
const shared = kit.querySelector('#sharedScan');
const note = kit.querySelector('#scanNote');
const initialNote = note.textContent;
const clamp = x => Math.max(0, Math.min(1, x));

async function decode(file) {
  if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 15000000) {
    throw new Error('Choose a JPG, PNG or WebP up to 15 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 40000000) throw new Error();
    return image;
  } catch {
    throw new Error('Could not read the image. Try a smaller file under 40 megapixels.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Search for a high-quality encoding inside both bounds. Always verify the actual bytes.
async function encode(canvas, min, max, current) {
  let lo = 0.05, hi = 1, best = null, smallest = Infinity, largest = 0;
  for (let i = 0; i < 10; i++) {
    const quality = i === 0 ? hi : i === 1 ? lo : (hi + lo) / 2;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!current()) return null;
    if (!blob || blob.type !== 'image/jpeg') throw new Error('JPEG export unavailable. Try smaller dimensions.');
    smallest = Math.min(smallest, blob.size);
    largest = Math.max(largest, blob.size);
    if (blob.size <= max) {
      lo = quality;
      if (blob.size >= min) best = blob;
      if (i === 0 && best) break;
    } else hi = quality;
  }
  if (best) return best;
  if (largest < min) throw new Error('Below minimum even at high quality. Largest result was ' + largest + ' bytes. Try a sharper image.');
  if (smallest > max) throw new Error('Above maximum. Smallest result was ' + smallest + ' bytes. Try a tighter crop or smaller dimensions if allowed.');
  throw new Error('No JPEG matched both limits. Check the range or adjust the crop.');
}

function createPanel(name, defaults) {
  const panel = kit.querySelector('template').content.firstElementChild.cloneNode(true);
  kit.querySelector('.cropPair').append(panel);
  const get = selector => panel.querySelector(selector);
  const [file, width, height, min, max, zoom, x, y] = panel.querySelectorAll('input');
  const preview = get('canvas'), state = get('.cropState'), prepare = get('.btn-primary');
  const ready = get('.ready'), link = get('a'), img = get('img');
  const choices = panel.querySelectorAll('.sizeChoices button');
  const controls = [width,height,min,max,zoom,x,y];
  const initial = [defaults[0],defaults[1],0,defaults[2],1,0.5,0.5];
  let image, outputURL, drag, version = 0, sourceID = 0;
  get('h2').textContent = name;
  panel.setAttribute('aria-label', name);
  panel.setAttribute('aria-label', name);
  file.setAttribute('aria-label', 'Choose ' + name.toLowerCase() + ' image');
  preview.setAttribute('aria-label', name + ' crop preview');
  img.alt = 'Compressed ' + name.toLowerCase() + ' preview';
  link.download = name.toLowerCase() + '.jpg';
  link.textContent = 'Download ' + link.download;
  prepare.textContent = 'Prepare ' + name.toLowerCase() + ' JPEG';

  function bounds() {
    const w = image.naturalWidth, h = image.naturalHeight;
    const ratio = Number(width.value) / Number(height.value);
    const sw = Math.min(w,h * ratio) / Number(zoom.value);
    const sh = sw / ratio;
    return {sw,sh,dx:w-sw,dy:h-sh};
  }
  function draw(canvas, factor) {
    const {sw,sh,dx,dy} = bounds();
    canvas.width = Math.max(1,Math.round(width.value * factor));
    canvas.height = Math.max(1,Math.round(height.value * factor));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, dx*x.value, dy*y.value, sw,sh,0,0,canvas.width,canvas.height);
  }
  function update() {
    version++;
    if (outputURL) URL.revokeObjectURL(outputURL);
    outputURL = null;
    link.removeAttribute('href');
    img.removeAttribute('src');
    ready.hidden = true;
    prepare.disabled = true;
    choices.forEach(b => b.setAttribute('aria-pressed',String(b.textContent === max.value)));
    preview.hidden = true;
    get('.cropStage span').hidden = false;
    get('.position').hidden = true;
    if (!image) {
      state.textContent = 'Choose an image to start.';
      return;
    }
    if (![width,height].every(el => el.validity.valid) || width.value*height.value > 8000000) {
      state.textContent = 'Use whole pixel dimensions from 1 to 4000, up to 8 megapixels.';
      return;
    }
    preview.hidden = false;
    get('.cropStage span').hidden = true;
    get('.position').hidden = false;
    draw(preview,720/Math.max(width.value,height.value));
    if (!min.validity.valid || !max.validity.valid || min.value*1024 > max.value*1000) {
      state.textContent = 'Check the size range. Use whole KB and leave room between minimum and maximum.';
      return;
    }
    const {sw,sh} = bounds();
    state.textContent = Math.round(sw)+' × '+Math.round(sh)+' px crop → '+width.value+' × '+height.value+' px JPEG'+(sw < width.value-0.01 ? '. Enlarging can soften details.' : '');
    prepare.disabled = false;
  }
  function center() {
    zoom.value = 1;
    x.value = y.value = 0.5;
    update();
  }
  function reset() {
    sourceID++;
    file.value = '';
    controls.forEach((el,i) => el.value = initial[i]);
    image = drag = null;
    preview.width = 1;
    update();
  }
  async function load(promise) {
    const id = ++sourceID;
    image = null;
    update();
    state.textContent = 'Opening image…';
    try {
      const source = await promise;
      if (id !== sourceID) return;
      image = source;
      center();
    } catch (e) {
      if (id === sourceID) state.textContent = e.message;
    }
  }

  controls.forEach(el => el.addEventListener('input', update));
  choices.forEach(b => b.onclick = () => { max.value = b.textContent; update(); });
  get('.position button').onclick = center;
  file.onchange = () => {
    if (file.files.length) load(decode(file.files[0]));
    file.value = '';
  };
  preview.onpointerdown = e => {
    preview.setPointerCapture(e.pointerId);
    drag = {left:e.clientX,top:e.clientY,x:Number(x.value),y:Number(y.value)};
  };
  preview.onlostpointercapture = () => { drag = null; };
  preview.onpointermove = e => {
    if (!drag || !image || !preview.hasPointerCapture(e.pointerId)) return;
    const {sw,sh,dx,dy} = bounds();
    if (dx > 0.01) x.value = clamp(drag.x - (e.clientX-drag.left)*sw/(preview.clientWidth*dx));
    if (dy > 0.01) y.value = clamp(drag.y - (e.clientY-drag.top)*sh/(preview.clientHeight*dy));
    update();
  };
  prepare.onclick = async () => {
    update();
    if (prepare.disabled) return;
    const id = version, current = () => id === version;
    prepare.disabled = true;
    state.textContent = 'Checking JPEG sizes…';
    try {
      const canvas = document.createElement('canvas');
      draw(canvas, 1);
      const blob = await encode(canvas,min.value*1024,max.value*1000,current);
      if (!blob || !current()) return;
      outputURL = URL.createObjectURL(blob);
      img.src = link.href = outputURL;
      ready.hidden = false;
      state.textContent = canvas.width+' × '+canvas.height+' px · '+blob.size.toLocaleString()+' bytes · Within limits. Check the preview.';
    } catch (error) {
      if (current()) state.textContent = error.message;
    } finally {
      if (current()) prepare.disabled = false;
    }
  };
  reset();
  return {load,reset};
}

const panels = [createPanel('Photo',[200,230,50]),createPanel('Signature',[140,60,20])];
shared.onchange = () => {
  if (!shared.files.length) return;
  const job = decode(shared.files[0]);
  panels.forEach(panel => panel.load(job));
  note.textContent = 'Adjust each frame independently. Use Choose image to replace just one source.';
  shared.value = '';
};
kit.querySelector('#clearKit').onclick = () => {
  panels.forEach(panel => panel.reset());
  note.textContent = initialNote;
};
