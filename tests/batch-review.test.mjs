import {test} from 'node:test';
import assert from 'node:assert/strict';
import {csv, parseRows, roster, pollReport, certReport} from '../assets/batch-rules.js';

test('overlap is counted once per poll option and missing voters are listed',()=>{
  const {rows}=pollReport([{option:'Yes',text:'Ana\nJo'}, {option:'yes',text:'  JO\nTeo'}, {option:'Maybe',text:'Jo'}],roster('Ana\nJo\nAli'));
  assert.deepEqual(rows.slice(1),[
    ['Ana','Yes',1,'Recorded'],['Jo','Yes',2,'Repeated entry'],['Teo','yes',1,'Outside roster'],
    ['Jo','Maybe',1,'Recorded'],['Ali','',0,'No response']
  ]);
});
test('ambiguous display names require review',()=>{
  assert.throws(()=>pollReport([],roster('Maya\nMAYA')),/Repeated/);
  assert.throws(()=>pollReport([],[]),/voter/);
  assert.throws(()=>pollReport([{option:'',text:'Sam'}],[]),/option/);
});
test('CSV preserves quotes, line endings, Unicode and zero-prefixed identifiers',()=>{
  const rows=[['Doe, Ana','0004'],['Zoë "Jo"','Æ1']];
  assert.deepEqual(parseRows(csv(rows)),rows);
  assert.equal(roster('Name,ID\r\n"Lee, Alex",005')[0].id,'005');
  assert.throws(()=>roster('"bad'),/quotation/);
  assert.throws(()=>roster('Sam,1,2'),/entry/);
  assert.match(csv([['=1+1','+123','@name','-9']]),/^"'=1\+1","'\+123","'@name","'-9"$/);
});
const check=(list,...texts)=>certReport(texts.map((text,i)=>({text,source:String(i)})),roster(list)).rows.slice(1).map(x=>x[3]);
test('certificate IDs disambiguate names and preserve repeated documents',()=>{
  assert.deepEqual(check('Ana,01\nAna,02','ANA 01','Ana 02','Ana 02'),['Matched','Duplicate certificate','Duplicate certificate']);
  assert.deepEqual(check('Anne,01\nAnne,02','Anne'),['Ambiguous name','Missing exact match','Missing exact match']);
  assert.throws(()=>check('A,01\nB,01','A'),/Duplicate ID/);
});
test('substring, wrong ID, spelling and missing name must never pass automatically',()=>{
  assert.equal(check('Anne','Annelise')[0],'Unmatched');
  assert.equal(check('Sam Diaz','Sam Dias')[0],'Possible spelling error');
  assert.equal(check('Maya,003','Maya 0034')[0],'ID missing or different');
  assert.equal(check('Ana,1\nSam,2','Ana 2')[0],'Name / ID mismatch');
  assert.equal(check('Ana,1\nSam,2','Ana 1 2')[0],'Multiple IDs');
  assert.deepEqual(check('李明,001','Certificate\n李明\n001'),['Matched']);
  assert.throws(()=>check('','Alex'),/roster/);
});
