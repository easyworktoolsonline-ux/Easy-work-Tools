import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../tools/pdf-compressor/index.html', import.meta.url), 'utf8');
const script = html.match(/<script>\s*(\/\/ pdf-lib\.min\.js[\s\S]*?)<\/script>/)[1];

function setup(bytes = 900000, sizes = [[595,842],[792,612]]) {
  const nodes = {};
  const pages = [];
  const revoked = [];
  let output, quality, attempts = 0;
  function element() {
    return {
      classList: {remove() {}},
      addEventListener(name, fn) { this[name] = fn; },
      append(...children) { this.children = children; },
      appendChild(child) { this.children=[child]; },
      reportValidity() { return Number(this.value) >= 1; },
      getContext() { return {}; },
      toBlob(cb, type, q) { quality = q; cb(new Blob(['image'])); }
    };
  }
  const source = {
    numPages:sizes.length,
    getPage(n) {
      return {
        getViewport({scale}) { return {width:sizes[n-1][0]*scale,height:sizes[n-1][1]*scale}; },
        render() { return {promise:Promise.resolve()}; },
        cleanup() {}
      };
    }
  };
  const document = {
    getElementById(id) { return nodes[id] ??= element(); },
    createElement:element
  };
  const window = {
    pdfjsLib:{GlobalWorkerOptions:{},getDocument:()=>({promise:Promise.resolve(source),destroy(){}})},
    PDFLib:{PDFDocument:{create:()=>({
      embedJpg(){},
      addPage(size) {
        pages.push([...size]);
        return {drawImage(_,box) { assert.deepEqual([box.width,box.height],[...size]); }};
      },
      save() { attempts++; return new Uint8Array(Math.round(quality*1000000)); }
    })}}
  };
  vm.runInNewContext(script,{
    document,window,Blob,
    EwtLibs:{load(){},preload(){},url:v=>v},
    URL:{createObjectURL(file){output=file;return 'blob:test';},revokeObjectURL:u=>revoked.push(u)}
  });
  const original = {type:'application/pdf',size:bytes,name:'<b>sample</b>.pdf',arrayBuffer:async()=>new ArrayBuffer(1)};
  nodes.fileInput.files=[original];
  nodes.fileInput.change();
  async function run(mode,limit=500) {
    nodes.levelSelect.value=mode;
    nodes.levelSelect.change();
    nodes.limitKB.value=limit;
    await nodes.compressBtn.click();
    return {output,attempts,status:nodes.statusMsg.textContent};
  }
  return {run,nodes,pages,original,revoked};
}

test('compression presets preserve each visible page size, including landscape',async()=>{
  for(const mode of ['low','medium','high']){
    const {run,pages,nodes}=setup();
    await run(mode);
    assert.deepEqual(pages,[[595,842],[792,612]]);
    assert.equal(nodes.resultGrid.children[0].children[0].textContent,'<b>sample</b>.pdf');
  }
});

test('target accepts the exact byte boundary and stops within four passes',async()=>{
  const {run}=setup();
  const r=await run('target',500);
  assert.equal(r.output.size,500000);
  assert.match(r.status,/Within/);
  assert.ok(r.attempts<=4);
});

test('unreachable limit is clearly labelled and invalid limits start no work',async()=>{
  const {run}=setup();
  assert.equal((await run('target',0)).attempts,0);
  const r=await run('target',200);
  assert.equal(r.output.size,300000);
  assert.match(r.status,/over the limit/);
});

test('keep original when compression grows a file or it already fits',async()=>{
  const {run,original,revoked,nodes}=setup(12000);
  assert.equal((await run('target')).attempts,0);
  assert.equal((await run('low')).output,original);
  nodes.clearBtn.click();
  assert.equal(revoked.length,2);
  assert.equal(nodes.compressBtn.disabled,true);
});

test('clearing during library load cancels stale output',async()=>{
  const {run,nodes}=setup();
  const pending=run('medium');
  nodes.clearBtn.click();
  assert.equal((await pending).output,undefined);
  assert.equal(nodes.compressBtn.disabled,true);
});
