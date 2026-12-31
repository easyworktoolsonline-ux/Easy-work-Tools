const el = id => document.getElementById(id)
const picker = el('sourcePDF')
const status = el('scanStatus')
const proofs = el('proofs')
const scripts = new Map()
let generation = 0
let active, source, pages = [], jobs, checklist

function library(name) {
  if (!scripts.has(name)) {
    scripts.set(name, new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = '/assets/vendor/' + name + '.min.js'
      script.onload = resolve
      script.onerror = () => {
        scripts.delete(name)
        reject(new Error('Library unavailable'))
      }
      document.head.append(script)
    }))
  }
  return scripts.get(name)
}

function reset() {
  generation++
  active?.destroy().catch(() => {})
  active = source = null
  pages = []
  proofs.replaceChildren()
  el('steps').replaceChildren()
  el('work').hidden = true
  picker.value = ''
  status.textContent = 'Choose a document to start.'
}

function detect(ctx, w, h) {
  const pixels = ctx.getImageData(0, 0, w, h).data
  let faint = 0, strong = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i+1], b = pixels[i+2]
    const spread = Math.max(r,g,b) - Math.min(r,g,b)
    if (spread >= 12) faint++
    if (spread >= 32) strong++
  }
  return [faint >= 4, strong >= 12, strong >= Math.max(50, w*h*0.002)]
}

async function scan(file) {
  reset()
  const run = generation
  if (!file || file.size > 50000000 || !file.size) {
    status.textContent = 'Choose a non-empty PDF up to 50 MB.'
    return
  }
  status.textContent = 'Opening PDF…'
  try {
    await library('pdf')
    const pdf = window.pdfjsLib
    pdf.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdf.worker.min.js'
    const bytes = await file.arrayBuffer()
    if (run !== generation) return
    const task = active = pdf.getDocument({data:bytes, isEvalSupported:false, stopAtErrors:true})
    const doc = await task.promise
    if (run !== generation) return
    if (!doc.numPages || doc.numPages > 300) {
      reset()
      status.textContent = 'Choose a PDF with 1 to 300 pages.'
      return
    }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', {willReadFrequently:true})
    for (let n = 1; n <= doc.numPages; n++) {
      status.textContent = 'Checking page ' + n + ' of ' + doc.numPages
      const page = await doc.getPage(n)
      if (run !== generation) return
      const size = page.getViewport({scale:1})
      const viewport = page.getViewport({scale:900 / Math.max(size.width,size.height)})
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({canvasContext:ctx, viewport}).promise
      if (run !== generation) return
      const thumb = document.createElement('canvas')
      thumb.width = Math.max(1, Math.round(canvas.width / 3))
      thumb.height = Math.max(1, Math.round(canvas.height / 3))
      thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height)
      const button = document.createElement('button')
      const caption = document.createElement('span')
      button.append(thumb,caption)
      proofs.append(button)
      const entry = {button,caption,flags:detect(ctx,canvas.width,canvas.height),manual:null}
      pages.push(entry)
      button.onclick = () => {
        entry.manual = entry.manual === null ? !entry.color : entry.manual === entry.auto ? null : entry.auto
        update()
      }
      page.cleanup()
    }
    active = null
    task.destroy().catch(() => {})
    source = file
    status.textContent = file.name + ' · ' + pages.length + ' pages checked'
    el('work').hidden = false
    update()
  } catch (error) {
    if (run !== generation) return
    reset()
    status.textContent = error.name === 'PasswordException' ? 'Unlock this PDF first.' : 'Could not read this file. Try a valid unlocked PDF or reload the page.'
  }
}

const span = (first,last) => first === last ? String(first) : first + '–' + last

function update() {
  const stride = Number(el('sides').value)
  jobs = {Color:[], Mono:[]}
  const groups = []
  pages.forEach((p,i) => {
    p.auto = p.flags[el('level').value]
    p.color = p.manual ?? p.auto
    p.button.dataset.color = p.color
    p.caption.textContent = (i+1) + ' · ' + (p.color ? 'Color' : 'Mono') + (p.manual === null ? ' (auto)' : ' (manual)')
  })
  for (let i = 0; i < pages.length; i += stride) {
    const sheet = pages.slice(i,i+stride)
    const job = sheet.some(p => p.color) ? 'Color' : 'Mono'
    const last = groups.at(-1)
    if (last?.job === job) last.end = i + sheet.length
    else groups.push({job, start:i+1, end:i+sheet.length, offset:jobs[job].length/stride+1})
    sheet.forEach((_,j) => jobs[job].push(i+j))
  }
  const names = Object.keys(jobs)
  el('totals').textContent = names.map(k => k + ' sheets ' + Math.ceil(jobs[k].length/stride)).join('  ·  ')
  el('ranges').textContent = names.map(k => k + ' pages  ' + (groups.filter(g => g.job === k).map(g => span(g.start,g.end)).join(', ') || 'None')).join('\n')
  el('feedback').textContent = ''
  el('steps').replaceChildren()
  checklist = ['Step,Printer,First sheet in job,Last sheet in job,First source page,Last source page']
  groups.forEach(({job,start,end,offset},i) => {
    const final = offset + Math.floor((end-start)/stride)
    const label = document.createElement('label')
    const check = document.createElement('input')
    check.type = 'checkbox'
    label.append(check, job + ' · ' + (offset === final ? 'sheet ' : 'sheets ') + span(offset,final) + ' (original pages ' + span(start,end) + ')')
    el('steps').append(label)
    checklist.push([i+1,job,offset,final,start,end].join(','))
  })
  for (const k of names) el(k.toLowerCase()+'Job').hidden = !jobs[k].length
}

function download(data,type,suffix) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data],{type}))
  link.download = source.name.replace(/\.pdf$/i,'') + '-' + suffix
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

async function exportJob(name) {
  const plan = jobs, file = source
  const feedback = el('feedback')
  feedback.textContent = 'Preparing ' + name + ' PDF…'
  try {
    await library('pdf-lib')
    const PDF = window.PDFLib.PDFDocument
    const doc = await PDF.load(await file.arrayBuffer())
    const result = await PDF.create()
    const copies = await result.copyPages(doc,plan[name])
    copies.forEach(page => result.addPage(page))
    const data = await result.save()
    if (file !== source || plan !== jobs) return
    download(data,'application/pdf',name.toLowerCase()+'.pdf')
    feedback.textContent = name + ' PDF ready · ' + copies.length + ' pages'
  } catch {
    if (file === source && plan === jobs) feedback.textContent = 'Export failed. Try an unlocked, flattened PDF.'
  }
}

picker.onchange = () => scan(picker.files[0])
el('resetSplit').onclick = reset
el('sides').onchange = el('level').onchange = update
el('colorJob').onclick = () => exportJob('Color')
el('monoJob').onclick = () => exportJob('Mono')
el('exportPlan').onclick = () => download(checklist.join('\r\n'),'text/csv','stack.csv')
