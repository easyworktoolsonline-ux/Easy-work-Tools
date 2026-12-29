const sizes = {KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024**2, GiB: 1024**3, TiB: 1024**4};
const speeds = {Kbps: 1e3, Mbps: 1e6, Gbps: 1e9, 'MB/s': 8e6, 'MiB/s': 8*1024**2};

export function estimate(size, unit, speed, rateUnit, efficiency, done) {
  if (![size,speed,efficiency,done].every(Number.isFinite) || size <= 0 || speed <= 0 ||
      efficiency <= 0 || efficiency > 100 || done < 0 || done > 100 ||
      !Object.hasOwn(sizes,unit) || !Object.hasOwn(speeds,rateUnit)) {
    throw new RangeError('Enter a positive size and speed, efficiency above 0 and up to 100%, and progress from 0 to 100%.');
  }
  const left = size * sizes[unit] * ((100-done)/100);
  const bytesPerSecond = speed * speeds[rateUnit] / 8 * (efficiency/100);
  const seconds = left / bytesPerSecond;
  if (!Number.isFinite(seconds) || !Number.isFinite(bytesPerSecond) || seconds > Number.MAX_SAFE_INTEGER ||
      (seconds === 0 && done < 100)) throw new RangeError('Please check the size and speed units.');
  return {seconds, bytesPerSecond};
}

export function duration(seconds) {
  if (seconds === 0) return 'Complete';
  if (seconds < 1) return 'Under 1 sec';
  let n = Math.ceil(seconds);
  const result = [];
  for (const [length, label] of [[86400,'day'],[3600,'hr'],[60,'min'],[1,'sec']]) {
    const count = Math.floor(n / length);
    if (count) result.push(count+' '+label+(label==='day' && count>1?'s':''));
    n %= length;
  }
  return result.join(' ');
}

function mount(form) {
  const field = name => form.elements.namedItem(name);
  const output = id => document.getElementById(id);
  const format = new Intl.NumberFormat('en-US',{maximumSignificantDigits:4});
  function update() {
    const size = field('size').valueAsNumber;
    const unit = field('sizeUnit').value;
    const efficiency = field('efficiency').valueAsNumber;
    const done = field('done').valueAsNumber;
    const summary = output('transferSummary');
    const error = output('transferError');
    try {
      const calculate = (speed,rate) => estimate(size, unit, speed, rate, efficiency, done);
      for (const type of ['download','upload']) {
        const {seconds,bytesPerSecond} = calculate(field(type).valueAsNumber,field(type+'Unit').value);
        output(type+'Time').textContent = duration(seconds);
        output(type+'Rate').textContent = format.format(bytesPerSecond / 1e6)+' MB/s effective';
      }
      output('transferNote').textContent = format.format(size*(100-done)/100)+' '+unit+' left at '+efficiency+'% efficiency';
      const list = output('transferCompare');
      list.replaceChildren();
      for (const mbps of [10,25,50,100,300,1000]) {
        const row = list.insertRow();
        const label = document.createElement('th');
        label.scope = 'row';
        label.textContent = mbps===1000?'1 Gbps':mbps+' Mbps';
        row.append(label);
        row.insertCell().textContent = duration(calculate(mbps,'Mbps').seconds);
      }
      summary.hidden = false;
      error.textContent = '';
    } catch (err) {
      summary.hidden = true;
      error.textContent = err.message;
    }
  }
  form.addEventListener('input',update);
  form.addEventListener('reset',()=>queueMicrotask(update));
  form.addEventListener('submit',e=>{e.preventDefault();update();});
  for (const btn of form.querySelectorAll('[data-size]')) {
    btn.addEventListener('click',()=>{
      field('size').value = btn.dataset.size;
      field('sizeUnit').value = btn.dataset.unit;
      field('done').value = 0;
      update();
    });
  }
  update();
}
if (typeof document !== 'undefined') mount(document.getElementById('transferForm'));
