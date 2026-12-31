// Shared comparison rules. Never treat an OCR suggestion as a verified identity.
export function key(value) {
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
}
export function parseRows(text) {
  const rows = [];
  let cell = '', row = [], quoted = false;
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i] ?? '\n';
    if (ch === '"' && (quoted || !cell)) {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && /[,\t\n]/.test(ch)) {
      row.push(cell.trim());
      cell = '';
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else cell += ch;
  }
  if (quoted) throw Error('Close the quotation mark in your roster.');
  return rows;
}
export function csv(rows, safe = true) {
  return rows.map(row => row.map(value => {
    let text = String(value);
    if (safe && /^[\s\u0000-\u001f]*[+=@-]/.test(text.normalize('NFKC'))) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
export function roster(text) {
  const rows = parseRows(text);
  if (/^(full name|name|recipient|student name|voter)$/i.test(rows[0]?.[0])) rows.shift();
  if (rows.length > 2000) throw Error('Use at most 2,000 roster entries per report.');
  return rows.map(([name,id = '', ...extra],i) => {
    if (!name || extra.some(Boolean) || name.length > 200 || id.length > 120)
      throw Error('Check roster entry ' + (i+1) + '. Use a name and optional ID. Quote names containing commas.');
    return {name, id, label:key(name), code:key(id)};
  });
}
export function pollReport(records, people) {
  const names = new Map(), pairs = new Map(), found = new Set();
  for (const p of people) {
    if (names.has(p.label)) throw Error('Repeated roster name: ' + p.name + '. Add initials to distinguish people in both lists.');
    names.set(p.label,p);
  }
  for (const record of records) {
    const option = record.option.trim();
    if (!option) throw Error('Enter a poll option for each list.');
    for (const raw of record.text.split(/\r?\n/)) {
      const name = raw.trim(), label = key(name);
      if (!label) continue;
      const group = JSON.stringify([label,key(option)]);
      if (!pairs.has(group)) pairs.set(group,{name,option,label,count:0});
      pairs.get(group).count++;
      found.add(label);
    }
  }
  if (!pairs.size) throw Error('Add at least one voter name.');
  const rows = [['Voter','Option','Occurrences','Status']];
  let repeats = 0, missing = 0;
  for (const {name,option,label,count} of pairs.values()) {
    const flags = [];
    if (count > 1) { flags.push('Repeated entry'); repeats += count-1; }
    if (people.length && !names.has(label)) flags.push('Outside roster');
    rows.push([name,option,count,flags.join(' · ') || 'Recorded']);
  }
  for (const p of people) if (!found.has(p.label)) {
    rows.push([p.name,'',0,'No response']); missing++;
  }
  return {rows, summary:'Distinct names: '+found.size+' · Votes: '+pairs.size+' · Repeated entries: '+repeats+(people.length?' · '+missing+' without a response':'')};
}
function contains(text, match) {
  if (!match) return false;
  let index = -1;
  while ((index = text.indexOf(match,index+1)) !== -1) {
    if (!/[\p{L}\p{N}\p{M}]$/u.test(text.slice(0,index)) &&
        !/^[\p{L}\p{N}\p{M}]/u.test(text.slice(index+match.length))) return true;
  }
  return false;
}
function near(a,b) {
  if (a.length < 4 || Math.abs(a.length-b.length)>1) return false;
  if (a.length > b.length) [a,b]=[b,a];
  let i=0;
  while (i<a.length && a[i]===b[i]) i++;
  if (i===a.length) return a.length!==b.length;
  return a.slice(i+(a.length===b.length?1:0))===b.slice(i+1) ||
    (a.length===b.length && a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}
export function certReport(records,people) {
  if (!people.length) throw Error('Add a roster of certificate recipients.');
  const seen = new Map(), codes = new Set();
  for (const p of people) {
    if (p.code && codes.has(p.code)) throw Error('Duplicate ID in roster: '+p.id);
    if (p.code) codes.add(p.code);
  }
  const matches = records.map(record=>{
    const text=key(record.text);
    const byName=people.filter(p=>contains(text,p.label));
    const byId=people.filter(p=>contains(text,p.code));
    const both=byId.filter(p=>byName.includes(p));
    let person, status;
    if (byId.length>1) status='Multiple IDs';
    else if (both.length===1 && byName.every(x=>x.label===both[0].label)) person=both[0];
    else if (byName.length>1) status='Ambiguous name';
    else if (byId.length && !both.length) status='Name / ID mismatch';
    else if (byName.length && byName[0].code) status='ID missing or different';
    else if (byName.length) person=byName[0];
    else status='Unmatched';
    if (person) seen.set(person,(seen.get(person)||0)+1);
    let suggestions = [...new Set([...byName,...byId])];
    if (!suggestions.length) {
      const lines = record.text.split(/\r?\n/).slice(0,60).map(key);
      suggestions=people.filter(p=>lines.some(line=>near(p.label,line)));
      if (suggestions.length) status='Possible spelling error';
    }
    return {person,status,record,suggestions};
  });
  const rows=[['Source','Roster name','Expected ID','Status','Review candidates']];
  for (const {person,status,record,suggestions} of matches) {
    const flag=status || (seen.get(person)>1?'Duplicate certificate':'Matched');
    rows.push([record.source,person?.name||'',person?.id||'',flag,person?'':suggestions.slice(0,8).map(p=>p.name+(p.id?' ('+p.id+')':'')).join(' / ')]);
  }
  for(const p of people) if(!seen.has(p)) rows.push(['',p.name,p.id,'Missing exact match','']);
  return {rows,summary:'Pages: '+records.length+' · Recipients found: '+seen.size+' · Missing exact matches: '+(people.length-seen.size)+' · Pages to review: '+matches.filter(x=>!x.person||seen.get(x.person)>1).length};
}
