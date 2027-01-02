(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const list = get('portraitsList'), input = get('portraits'), save = get('saveSheets');
  const notice = get('sheetNotice'), status = get('sheetStatus'), previews = get('pagesPreview');
  const items = new Map();
  const paper = () => get('paperSize').value.split(',').map(Number);
  const point = 72 / 25.4;
  let generation = 0, pages = [];

  function crop(item) {
    const {canvas, image, size} = item;
    const [w,h] = size.value.split(',').map(Number);
    const scale = Math.min(image.width/w, image.height/h);
    canvas.width = Math.round(w*300/25.4);
    canvas.height = Math.round(h*300/25.4);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,(image.width-w*scale)/2,(image.height-h*scale)/2,w*scale,h*scale,0,0,canvas.width,canvas.height);
    return {w,h,low:scale < 300/25.4};
  }

  function marks({x,y,w,h},line) {
    for (const a of [0,1]) for (const b of [0,1]) {
      const left = x+a*w, top = y+b*h;
      line(left,top,left+(a?-2:2),top);
      line(left,top,left,top+(b?-2:2));
    }
  }

  function render() {
    pages = [];
    save.disabled = true;
    previews.replaceChildren();
    if (!items.size) {
      status.textContent = 'Add a portrait to preview the layout.';
      return;
    }
    const invalid = get('sheetKit').querySelector('input:invalid');
    if (invalid) {
      status.textContent = invalid.getAttribute('aria-label') + ' — ' + invalid.validationMessage;
      return;
    }
    const [width,height] = paper();
    const margin = +get('marginMM').value, gap = +get('gapMM').value;
    const factor = 50 / +get('sideMM').value;
    let x = margin, y = margin, row = 0, count = 0, low = false;
    const result = [[]];
    for (const item of items.values()) {
      const dims = crop(item);
      low ||= dims.low;
      const w = dims.w*factor, h = dims.h*factor;
      if (w+2*margin > width+1e-6 || h+2*margin > height+1e-6) {
        status.textContent = 'Choose a larger sheet or reduce the margin.';
        return;
      }
      for (let i=0; i<+item.copies.value; i++) {
        if (x+w > width-margin+1e-6) {
          x = margin;
          y += row+gap;
          row = 0;
        }
        if (y+h > height-margin+1e-6) {
          result.push([]);
          x = y = margin;
          row = 0;
        }
        result.at(-1).push({x,y,w,h,canvas:item.canvas});
        row = Math.max(row,h);
        x += w+gap;
        count++;
      }
    }
    pages = result;
    for (const [index,sheet] of pages.entries()) {
      const preview = document.createElement('canvas');
      preview.width = 420;
      preview.height = Math.round(420*height/width);
      preview.setAttribute('aria-label','Sheet '+(index+1)+' with '+sheet.length+' photos');
      const ctx = preview.getContext('2d');
      ctx.scale(420/width,420/width);
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,width,height+1);
      ctx.strokeStyle = '#777';
      ctx.lineWidth = 0.25;
      for (const box of sheet) {
        ctx.drawImage(box.canvas,box.x,box.y,box.w,box.h);
        marks(box,(x,y,a,b)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();});
      }
      previews.append(preview);
    }
    status.textContent = count+' photos · '+pages.length+' sheet(s) · '+(100*factor).toFixed(2)+'% scale.'+
      (margin===0?' Zero margin requires borderless printing.':'')+
      (low?' Some portraits have fewer than 300 pixels per inch at the intended size.':'');
    save.disabled = false;
  }

  function add(image,name) {
    const row = document.createElement('div');
    row.className = 'portrait';
    row.innerHTML = '<strong></strong><canvas></canvas><label>Print size<select><option value="50.8,50.8">2 × 2 in</option><option value="35,45">35 × 45 mm</option><option value="33,48">33 × 48 mm</option><option value="25,35">25 × 35 mm</option><option value="40,60">40 × 60 mm</option></select></label><label>Copies<input type="number" min="1" max="12" value="2" required></label><button class="btn-ghost">Remove</button>';
    row.querySelector('strong').textContent = name;
    const size = row.querySelector('select'), copies = row.querySelector('input');
    size.setAttribute('aria-label','Print size for '+name);
    copies.setAttribute('aria-label','Copies for '+name);
    row.querySelector('button').onclick = () => {
      image.close();
      items.delete(row);
      row.remove();
      render();
    };
    items.set(row,{image,size,copies,canvas:row.querySelector('canvas')});
    list.append(row);
  }

  input.onchange = async () => {
    const files = Array.from(input.files), version = generation;
    input.value = '';
    input.disabled = true;
    const failed = [];
    for (const file of files) {
      try {
        if (items.size >= 10 || file.size > 12000000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
        const image = await createImageBitmap(file,{resizeQuality:'high'});
        if (version !== generation) { image.close(); return; }
        const pixels = [...items.values()].reduce((n,i)=>n+i.image.width*i.image.height,0);
        if (pixels+image.width*image.height > 48000000) { image.close(); throw Error(); }
        add(image,file.name);
      } catch {
        if (version !== generation) return;
        failed.push(file.name);
      }
    }
    input.disabled = false;
    notice.textContent = failed.length?'Skipped '+failed.join(', ')+'. Check format, file size, 10 images and 48 megapixels total.':'';
    render();
  };
  get('sheetKit').addEventListener('input',event=>{if(event.target!==input) render();});
  get('clearSheets').onclick = () => {
    generation++;
    input.disabled = false;
    for (const item of items.values()) item.image.close();
    items.clear();
    list.replaceChildren();
    notice.textContent = '';
    for (const id of ['marginMM','gapMM','sideMM']) get(id).value = get(id).defaultValue;
    get('paperSize').selectedIndex = 0;
    render();
  };

  async function download(test) {
    const [w,h] = paper().map(v=>v*point);
    const version = generation;
    const layout = test ? [[]] : pages;
    const button = test ? get('testSquare') : save;
    button.disabled = true;
    try {
      const doc = await PDFLib.PDFDocument.create();
      const cache = new Map();
      for (const sheet of layout) {
        const page = doc.addPage([w,h]);
        if (test) {
          const side = 50*point;
          page.drawRectangle({x:(w-side)/2,y:(h-side)/2,width:side,height:side,borderWidth:0.4,borderColor:PDFLib.rgb(0,0,0)});
          page.drawText('50 mm x 50 mm',{x:(w-side)/2,y:(h-side)/2-18,size:10});
        }
        for (const box of sheet) {
          if (!cache.has(box.canvas)) cache.set(box.canvas,await doc.embedJpg(box.canvas.toDataURL('image/jpeg',0.97)));
          page.drawImage(cache.get(box.canvas),{x:box.x*point,y:h-(box.y+box.h)*point,width:box.w*point,height:box.h*point});
          marks(box,(x,y,a,b)=>page.drawLine({start:{x:x*point,y:h-y*point},end:{x:a*point,y:h-b*point},thickness:0.3,color:PDFLib.rgb(0.5,0.5,0.5)}));
        }
      }
      const bytes = await doc.save();
      if (version !== generation || (!test && layout!==pages)) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      link.download = test?'print-test.pdf':'portrait-sheets.pdf';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    } catch {
      notice.textContent = 'PDF export failed. Reload and try fewer files.';
    } finally {
      button.disabled = !test && !pages.length;
    }
  }
  save.onclick = () => download(false);
  get('testSquare').onclick = () => download(true);
})();
