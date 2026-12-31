import {parseRows, csv, roster, pollReport, certReport} from './batch-rules.js';
import {readSheet, workbook, readDocument, stopOCR} from './batch-files.js';

const $=id=>document.getElementById(id);
const root=document.querySelector('.batch');
const poll=root.dataset.kind==='poll';
const limit=poll?50:500;
let report=null, busy=false, sequence=0;
function status(message,error=false) {
  $('status').textContent=message;
  $('status').classList.toggle('error',error);
}
function invalidate() {
  report=null;
  $('result').hidden=true;
  root.querySelector('table').replaceChildren();
  status('');
}
function clear() {
  invalidate();
  $('records').replaceChildren();
  $('roster').value='';
  if(poll) $('option').value='Yes';
  sequence=0;
}
function add({source,text='',option=''}) {
  if($('records').childElementCount>=limit) throw Error('Start a new batch after '+limit+' entries.');
  const item=document.createElement('details');
  item.innerHTML='<summary></summary><div class="review">'+(poll?'<label>Option<input maxlength="80"></label>':'')+'<label><span></span><textarea rows="4"></textarea></label><button class="btn-ghost">Remove</button></div>';
  item.querySelector('summary').textContent=source;
  item.querySelector('span').textContent=poll?'Voters · one per line':'Certificate text';
  if(poll) item.querySelector('input').value=option;
  item.querySelector('textarea').value=text;
  item.querySelector('button').onclick=()=>{item.remove();invalidate();};
  item.open=poll||!text;
  $('records').append(item);
}
function generate() {
  invalidate();
  try {
    const records=[...$('records').children].map(item=>({
      source:item.querySelector('summary').textContent,
      text:item.querySelector('textarea').value.trim(),
      option:item.querySelector('input')?.value
    }));
    if(!records.length || records.some(x=>!x.text)) throw Error('Fill in or remove empty entries before running the report.');
    if(records.some(x=>x.text.length>20000)||records.reduce((n,x)=>n+x.text.length,0)>1500000)
      throw Error('Use a smaller batch or trim long entries.');
    if(poll&&records.reduce((n,x)=>n+x.text.split('\n').length,0)>5000) throw Error('Limit each report to 5,000 votes.');
    const people=roster($('roster').value);
    report=poll?pollReport(records,people):certReport(records,people);
    $('stats').textContent=report.summary;
    const table=root.querySelector('table');
    const head=table.createTHead(),body=table.createTBody();
    report.rows.forEach((row,i)=>{
      const tr=(i?body:head).insertRow();
      row.forEach((value,j)=>{
        const cell=document.createElement(i?'td':'th');
        if(!i) cell.scope='col';
        else cell.dataset.heading=report.rows[0][j];
        if(i && j===3) cell.className=['Matched','Recorded'].includes(value)?'ok':'check';
        cell.textContent=value;
        tr.append(cell);
      });
    });
    $('result').hidden=false;
    status('Report ready. Edit any source entry above to make corrections.');
    $('result').scrollIntoView({block:'start'});
  } catch(e){status(e.message,true);}
}
root.addEventListener('input',event=>{
  if(event.target.id!=='option'&&event.target.type!=='file') invalidate();
});
$('reset').onclick=clear;
$('run').onclick=generate;
$('manual').onclick=()=>{
  try{
    add({source:'Manual entry '+(++sequence),option:$('option')?.value});
    invalidate();
    $('records').lastElementChild.querySelector('textarea').focus();
  }catch(e){status(e.message,true);}
};
$('demo').onclick=()=>{
  if(($('records').children.length||$('roster').value)&&!confirm('Replace this working list with example data?')) return;
  clear();
  $('roster').value=poll?'Maya Chen\nAlex Lee\nSam Diaz\nNoor Ali':'Maya Chen,001\nAlex Lee,002\nSam Diaz,003\nNoor Ali,004';
  if(poll){
    add({source:'Saturday · screenshot 1',option:'Saturday',text:'Maya Chen\nAlex Lee'});
    add({source:'Saturday · screenshot 2',option:'Saturday',text:'Alex Lee\nSam Diaz'});
    add({source:'Sunday · screenshot 1',option:'Sunday',text:'Sam Diaz'});
  }else{
    ['Maya Chen\n001','Alex Lee\n002','Alex Lee\n002','Sam Dias\n003'].forEach((text,i)=>add({source:'awards.pdf · p. '+(i+1),text}));
  }
  generate();
};
async function task(handler) {
  if(busy) return;
  busy=true;
  root.setAttribute('aria-busy','true');
  const controls=[...root.querySelectorAll('button,input,textarea')];
  controls.forEach(c=>c.disabled=true);
  try {await handler();}
  catch(e){status(e.message||'Could not read the file. Try plain text.',true);}
  finally{
    busy=false;
    controls.forEach(c=>c.disabled=false);
    root.removeAttribute('aria-busy');
    $('sheet').value=$('files').value='';
  }
}
$('sheet').onchange=()=>task(async()=>{
  const file=$('sheet').files[0];
  if(!file) return;
  if(file.size>5000000) throw Error('Choose a roster under 5 MB.');
  status('Reading roster…');
  const rows=/\.xlsx$/i.test(file.name)?await readSheet(file):parseRows(await file.text());
  const text=csv(rows,false);
  if(!roster(text).length) throw Error('This roster is empty.');
  invalidate();
  $('roster').value=text;
  status('Roster loaded. Check the names before comparing.');
});
function importFiles(list) {
  const files=Array.from(list);
  if(!files.length) return;
  task(async()=>{
    const option=$('option')?.value.trim();
    if(poll&&!option) throw Error('Set an option for these screenshots.');
    const records=[],errors=[];
    try{
      for(const file of files){
        const left=limit-$('records').childElementCount-records.length;
        if(left<=0){errors.push('Batch full. Remaining files were skipped.');break;}
        const progress=message=>status(file.name+' · '+message);
        progress('Reading locally…');
        try{
          const entries=await readDocument(file,poll,left,progress);
          records.push(...entries);
        }catch(e){errors.push(file.name+': '+e.message);}
      }
    }finally{stopOCR();}
    if(records.length) invalidate();
    for(const record of records)add({...record,option});
    status(records.length+(records.length===1?' entry':' entries')+' added. Review the text for errors. '+errors.join(' '),!!errors.length);
  });
}
$('files').onchange=()=>importFiles($('files').files);
$('drop').ondragover=e=>e.preventDefault();
$('drop').ondrop=e=>{e.preventDefault();importFiles(e.dataTransfer.files);};
for(const format of ['csv','xlsx']) {
  $(format).onclick=()=>task(async()=>{
    if(!report)return;
    const blob=format==='xlsx'?await workbook(report.rows):new Blob(['\uFEFF'+csv(report.rows)],{type:'text/csv;charset=utf-8'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=(poll?'poll-results':'certificate-review')+'.'+format;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  });
}
$('print').onclick=()=>window.print();
