// Load the heavy readers only when a file actually needs them.
const loaded = new Map();
export function library(file) {
  if (!loaded.has(file)) loaded.set(file,new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='/assets/vendor/'+file;
    script.onload=resolve;
    script.onerror=()=>{loaded.delete(file);reject(Error('Could not load '+file+'. Retry or paste the text.'));};
    document.head.append(script);
  }));
  return loaded.get(file);
}
const sheetNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
async function xml(zip,path) {
  const entry=zip.file(path);
  if (!entry) throw Error('Missing worksheet data. Save as CSV and try again.');
  const content=await new Promise((resolve,reject)=>{
    let data='';
    const stream=entry.internalStream('string');
    stream.on('data',chunk=>{
      data+=chunk;
      if(data.length>6000000){stream.pause(); reject(Error('Worksheet is too large. Export just the roster to CSV.'));}
    }).on('error',reject).on('end',()=>resolve(data)).resume();
  });
  if(/<!DOCTYPE/i.test(content)) throw Error('Unsupported workbook XML.');
  const doc=new DOMParser().parseFromString(content,'application/xml');
  if(doc.querySelector('parsererror')) throw Error('Invalid Excel data.');
  return doc;
}
export async function readSheet(file) {
  await library('jszip.min.js');
  const zip=await window.JSZip.loadAsync(await file.arrayBuffer());
  const book=await xml(zip,'xl/workbook.xml');
  const id=book.querySelector('sheet')?.getAttributeNS(relNS,'id');
  const rels=await xml(zip,'xl/_rels/workbook.xml.rels');
  const path=[...rels.querySelectorAll('Relationship')].find(r=>r.getAttribute('Id')===id)?.getAttribute('Target');
  if (!path) throw Error('Select a workbook with a worksheet.');
  const sheet=await xml(zip,new URL(path,'https://local.invalid/xl/').pathname.slice(1));
  const strings=zip.file('xl/sharedStrings.xml')?[...(await xml(zip,'xl/sharedStrings.xml')).querySelectorAll('si')].map(s=>s.textContent):[];
  const rows=[];
  for(const row of sheet.querySelectorAll('sheetData row')) {
    const out=['',''];
    for(const cell of row.querySelectorAll('c')) {
      const column=cell.getAttribute('r')?.match(/^[AB](?=\d)/)?.[0];
      if(!column) continue;
      if(cell.querySelector('f')) throw Error('Paste formula results as values before importing.');
      const v=cell.querySelector('v')?.textContent||'';
      const type=cell.getAttribute('t');
      out[column==='A'?0:1]=type==='s'?strings[Number(v)]:type==='inlineStr'?cell.querySelector('is')?.textContent:v;
    }
    if(out.some(Boolean)) rows.push(out);
  }
  return rows;
}
const escapeXML=value=>String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export async function workbook(rows) {
  await library('jszip.min.js');
  const zip=new window.JSZip();
  const relation=(type,target)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+relNS+'/'+type+'" Target="'+target+'"/></Relationships>';
  zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file('_rels/.rels',relation('officeDocument','xl/workbook.xml'));
  zip.file('xl/workbook.xml','<workbook xmlns="'+sheetNS+'" xmlns:r="'+relNS+'"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels',relation('worksheet','worksheets/sheet1.xml'));
  const data=rows.map((row,index)=>'<row r="'+(index+1)+'">'+row.map((v,j)=>{
    const ref=String.fromCharCode(65+j)+(index+1);
    return typeof v==='number'?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXML(v)+'</t></is></c>';
  }).join('')+'</row>').join('');
  zip.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+sheetNS+'"><cols><col min="1" max="5" width="31" customWidth="1"/></cols><sheetData>'+data+'</sheetData></worksheet>');
  return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
let worker;
export function stopOCR() {
  worker?.terminate();
  worker=null;
}
async function recognize(canvas) {
  if(!worker) {
    await library('ocr/tesseract.min.js');
    const root=location.origin+'/assets/vendor/ocr/';
    worker=await window.Tesseract.createWorker('eng',1,{
      workerPath:root+'worker.min.js',corePath:root+'tesseract-core-lstm.wasm.js',
      langPath:root.slice(0,-1),cacheMethod:'none',gzip:true
    });
    await worker.setParameters({tessedit_pageseg_mode:'6'});
  }
  const {data}=await worker.recognize(canvas);
  return data.text.trim();
}
function surface(w,h,scale) {
  const canvas=document.createElement('canvas');
  const ratio=Math.min(scale,3200/Math.max(w,h),Math.sqrt(6500000/(w*h)));
  canvas.width=Math.ceil(w*ratio);
  canvas.height=Math.ceil(h*ratio);
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  return {canvas,ctx,ratio};
}
export async function readDocument(file,poll,available,progress) {
  if(file.size>20*1024*1024) throw Error('File exceeds 20 MB.');
  if(!poll && /\.pdf$/i.test(file.name)) {
    await library('pdf.min.js');
    const lib=window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc='/assets/vendor/pdf.worker.min.js';
    const task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
    try {
      const doc=await task.promise;
      if(doc.numPages>available) throw Error('Too many pages. Split the PDF into smaller batches.');
      const result=[];
      for(let i=1;i<=doc.numPages;i++){
        progress('Page '+i+' of '+doc.numPages);
        const page=await doc.getPage(i);
        const {items}=await page.getTextContent();
        let text=items.map(t=>(t.str||'')+(t.hasEOL?'\n':' ')).join('').trim();
        if(!text){
          const box=page.getViewport({scale:1});
          const {canvas,ctx,ratio}=surface(box.width,box.height,2.5);
          await page.render({canvasContext:ctx,viewport:page.getViewport({scale:ratio})}).promise;
          text=await recognize(canvas);
        }
        if(!text) throw Error('Could not read page '+i+'. Add the text manually.');
        result.push({source:file.name+' · p. '+i,text});
        page.cleanup();
      }
      return result;
    } finally {await task.destroy();}
  }
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('Unsupported file type.');
  const bitmap=await createImageBitmap(file);
  const {canvas,ctx}=surface(bitmap.width,bitmap.height,2);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  let text=await recognize(canvas);
  if(poll) text=text.split('\n').map(line=>line.replace(/\s+(?:(?:today|yesterday)[, ]+)?\d{1,2}:\d{2}\s*(?:am|pm)?\s*$/i,'').trim()).filter(line=>line&&!/^(?:view votes|show all|\d{1,2}:\d{2}\s*(?:am|pm)?)$/i.test(line)).join('\n');
  if(!text) throw Error('No readable text. Try a closer crop or paste names.');
  return [{source:file.name,text}];
}
