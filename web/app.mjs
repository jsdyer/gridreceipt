import {matchRows,statistics,csv,valueLabel,groupReceipts,receiptChoices,hourChoices,deliveryStart} from './model.mjs';
import config from './config.mjs';
const $=id=>document.getElementById(id);
const text=(id,value)=>{$(id).textContent=value;};
const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=value;if(cls)node.className=cls;return node;};
const fmt=(value,digits=2)=>value===null?'—':new Intl.NumberFormat('en-CA',{maximumFractionDigits:digits}).format(value);
const when=value=>value ? new Date(value).toISOString().replace('T',' ').slice(0,16)+' UTC':'Not supplied';
let data,activeRows=[];
document.documentElement.style.setProperty('--accent',config.accent);
document.documentElement.style.setProperty('--accent-light',config.tint);
for(const [id,value] of Object.entries(config.text))if($(id))text(id,value);
for(const p of config.method)$('explanation').append(el('p',p));
for(const source of config.sources){const a=el('a',source.label);a.href=source.url;const li=el('li');li.append(a);$('sources').append(li);}
function link(label,href){const a=el('a',label);a.href=href;return a;}
function options(node,values){node.replaceChildren();for(const [value,label] of values){const o=el('option',label);o.value=value;node.append(o);}}
function receipts(){return data.receipts.filter(r=>r.entity===$('entity').value);}
let shortcuts = {}, selected = 0;
function setReceipts() {
  const available = receipts();
  shortcuts = receiptChoices(available, data.observations);
  options($('receipt'), available.map(r => {
    const archived = r.provenance === 'published_archive';
    const date = r.items[0]?.delivery_date?.slice(5) || 'No delivery date';
    const mark = archived ? 'archive ' + when(r.issued_at).slice(5,16) : 'saved ' + when(r.captured_at).slice(5,16);
    const count = statistics(matchRows(r, data.observations, config.kind)).count;
    return [r.id, date + ' · ' + mark + ' · ' + count + '/' + r.items.length + ' matched'];
  }));
  const start = shortcuts.complete || shortcuts.recent || shortcuts.newest;
  if (start) $('receipt').value = start.id;
  render();
}
for (const id of ['complete', 'recent', 'newest']) {
  $(id).addEventListener('click', () => {
    $('receipt').value = shortcuts[id].id;
    $('filter').value = 'all';
    render();
  });
}

const NS = 'http://www.w3.org/2000/svg';
function svgNode(parent, tag, attrs, value) {
  const node = document.createElementNS(NS, tag);
  for (const [key, v] of Object.entries(attrs)) node.setAttribute(key, v);
  if (value !== undefined) node.textContent = value;
  parent.append(node);
  return node;
}

function chart(rows) {
  const holder = $('chart');
  holder.replaceChildren();
  holder.onclick = null;
  $('inspect').hidden = !rows.length;
  if (!rows.length) {
    holder.append(el('p', 'No hours in this view. Try All points.'));
    holder.setAttribute('aria-label','No hours match this filter.');
    return;
  }
  const width = Math.max(220, holder.clientWidth);
  const height = width < 480 ? 178 : 210;
  const svg = svgNode(holder, 'svg', {viewBox:'0 0 ' + width + ' ' + height,'aria-hidden':true});
  const values = rows.flatMap(r => r.observed === null ? [r.value] : [r.value, r.observed]);
  const min = Math.min(...values), max = Math.max(...values);
  const pad = (max - min) * 0.12 || 2;
  const high = max + pad, low = min - pad;
  const x1 = 50, x2 = width - 15, y1 = 12, y2 = height - 27;
  const x = row => x1 + (row.delivery_hour - 1) / 23 * (x2 - x1);
  const y = value => y1 + (high - value) * (y2 - y1) / (high - low);
  for (let i = 0; i <= 4; i++) {
    const n = low + (high - low) * i / 4;
    svgNode(svg, 'line', {x1, x2, y1:y(n), y2:y(n), class:'rule'});
    svgNode(svg, 'text', {x:x1 - 6, y:y(n) + 4,'text-anchor':'end'}, fmt(n,0));
  }
  for (const hour of width < 420 ? [0,6,12,18,23] : [0,3,6,9,12,15,18,21,23]) {
    const point = x({delivery_hour:hour + 1});
    svgNode(svg, 'line', {x1:point, x2:point, y1, y2, class:'rule'});
    svgNode(svg, 'text', {x:point, y:height - 6, 'text-anchor':'middle'}, String(hour).padStart(2,'0'));
  }
  // Keep a fixed day axis, and never join across hours omitted by a filter.
  const path = rows.map((row,i) => {
    const join = i > 0 && rows[i-1].delivery_hour + 1 === row.delivery_hour;
    return (join ? 'L' : 'M') + x(row) + ' ' + y(row.value);
  }).join(' ');
  svgNode(svg,'path',{d:path,class:'forecast-line'});
  for (const row of rows) {
    svgNode(svg, 'circle', {cx:x(row),cy:y(row.value),r:2.7,class:'forecast-dot'});
    if (row.observed !== null) {
      svgNode(svg, 'circle', {cx:x(row),cy:y(row.observed),r:4,class:'outcome-dot'});
    }
  }
  const marker = svgNode(svg, 'line', {y1, y2, class:'crosshair'});
  const ring = svgNode(svg, 'circle', {r:6,class:'focus-ring'});
  const {largest, peak} = hourChoices(rows);
  holder.setAttribute('aria-label', rows[0].delivery_date + ' · hourly average demand in MW, fixed EST. ' +
    rows.length + ' forecasts, ' + rows.filter(r => r.observed !== null).length + ' reported. Use the slider or read the table.');
  const cursor = $('cursor');
  cursor.max = rows.length - 1;
  cursor.disabled = rows.length === 1;
  function inspect(i) {
    const row = rows[i];
    selected = i;
    cursor.value = i;
    const label = deliveryStart(row) + ' EST';
    const forecast = fmt(row.value) + ' MW';
    const outcome = row.observed === null ? 'Pending' : fmt(row.observed) + ' MW';
    const delta = row.error === null ? '—' : (row.error > 0 ? '+' : '') + fmt(row.error) + ' MW';
    marker.setAttribute('x1', x(row));
    marker.setAttribute('x2', x(row));
    ring.setAttribute('cx', x(row));
    ring.setAttribute('cy', y(row.value));
    text('hour',label);
    text('forecast',forecast);
    text('outcome',outcome);
    text('delta',delta);
    cursor.setAttribute('aria-valuetext', label + ', forecast ' + forecast + ', reported ' + outcome + ', difference ' + delta);
    $('view-row').onclick = () => {
      const target = $('row-' + row.delivery_hour);
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'center'});
    };
    const table = $('rows');
    table.querySelector('[aria-current]')?.removeAttribute('aria-current');
    table.children[i].setAttribute('aria-current','true');
  }
  for (const [id,i] of Object.entries({largest, peak})) {
    $(id).disabled = i === -1;
    $(id).onclick = i === -1 ? null : () => inspect(i);
  }
  holder.onclick = e => {
    const pos = e.clientX - svg.getBoundingClientRect().left;
    const nearest = rows.reduce((best,row,i) =>
      Math.abs(x(row) - pos) < Math.abs(x(rows[best]) - pos) ? i : best, 0);
    inspect(nearest);
  };
  cursor.oninput = () => inspect(Number(cursor.value));
  inspect(selected);
}

new ResizeObserver(() => { if (activeRows.length) chart(activeRows); }).observe($('chart'));
function render(){
  const receipt=receipts().find(r=>r.id===$('receipt').value);
  const all=matchRows(receipt,data.observations,config.kind);const stats=statistics(all);
  activeRows=all.filter(r=>$('filter').value==='all'||($('filter').value==='matched'?r.observed!==null:r.observed===null));
  text('matched',`${stats.count} / ${stats.total}`);text('mae',stats.mae===null?'—':`${fmt(stats.mae)} ${config.unit}`);text('bias',stats.bias===null?'—':`${stats.bias>0?'+':''}${fmt(stats.bias)} ${config.unit}`);
  text('mae-help',stats.count?`${stats.count} matched points in this receipt`:'This receipt has no matched outcomes yet');
  $('export').disabled=!activeRows.length;
  $('receipt-meta').replaceChildren();
  if(receipt){$('receipt-meta').append(el('span',`Captured ${when(receipt.captured_at)}`),link('Saved receipt (.json.gz)','./'+receipt.file),link('Source',receipt.source_url));if(receipt.issued_at)$('receipt-meta').append(el('span',`Issued ${when(receipt.issued_at)}`));if(receipt.provenance==='published_archive')$('receipt-meta').append(el('strong','Published archive: retrieved after issue, not captured live.'));}
  for (const [id,r] of Object.entries(shortcuts)) {
    $(id).disabled = !r;
    $(id).setAttribute('aria-pressed', String(Boolean(r && r.id === receipt?.id)));
  }
  const day = receipt?.items[0]?.delivery_date;
  text('plot-title', day ? day + ' · MW by hour (EST)' : 'Hourly demand');
  text('table-caption', (day || 'Ontario') + ' · Hourly demand in MW. Times mark the start of each interval.');
  text('time-note', day ? 'Dates use MM-DD. Delivery in fixed EST (UTC−5). ' +
    (receipt.provenance === 'published_archive' ? 'Archived issue' : 'Issued') + ' ' +
    when(receipt.issued_at) + ' · Saved ' + when(receipt.captured_at) : 'No forecast available.');
  text('chart-caption', activeRows.length ? config.chartCaption : '');
  $('rows').replaceChildren();
  for(const r of activeRows.slice(0,150)){
    const tr=el('tr');
    tr.id='row-' + r.delivery_hour;
    tr.tabIndex=-1;
    const target=el('td',when(r.target_time||r.target));
    target.append(el('small',deliveryStart(r) + ' EST · Hour ' + r.delivery_hour));if(r.label)target.append(el('small',r.label));tr.append(target);
    tr.append(el('td',valueLabel(r.value,config.kind)),el('td',valueLabel(r.observed,config.kind),r.observed===null?'pending':''));
    tr.append(el('td',r.error===null?'—':`${r.error>0?'+':''}${fmt(r.error)} ${config.unit}`,r.error===null?'pending':r.error>=0?'positive':'negative'));
    tr.append(el('td',config.kind==='transit'?`${fmt(r.lead*60,1)} min`:`${fmt(r.lead,1)} h`));const evidence=el('td');if(r.evidence)evidence.append(link(config.kind==='transit'?r.evidence.method||'Vehicle sighting':'Source receipt','./'+r.evidence.file));else evidence.textContent='Pending';
    if (r.evidence?.source_url) evidence.append(' · ',link('IESO CSV',r.evidence.source_url));
    tr.append(evidence);
    Array.from(tr.cells).forEach((cell,i) => cell.dataset.label = ['Time','Forecast (MW)','Reported (MW)','Difference','Lead','Evidence'][i]);
    $('rows').append(tr);
  }
  selected = Math.max(0, hourChoices(activeRows).largest);
  chart(activeRows);
  $('empty').hidden=Boolean(activeRows.length);text('empty',all.length?'No points match this filter. Try All points.':'No future predictions were available at this location during the saved collection window.');
  $('back').hidden = !activeRows.length;
  text('table-note',`Showing ${Math.min(activeRows.length,150)} of ${activeRows.length} points. CSV includes every point in this view. CSV times are UTC. ${config.tableNote}`);
}
$('entity').addEventListener('change',setReceipts);$('receipt').addEventListener('change',render);$('filter').addEventListener('change',render);
$('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([csv(activeRows,config.kind)],{type:'text/csv;charset=utf-8'}));const a=link('Download',url);a.download=config.id+'-comparison.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
try{
 const response=await fetch('./data/index.json');if(!response.ok)throw new Error('Data unavailable');data=await response.json();
 text('archive-date',data.archive_began.slice(0,10));text('archive-count',`${data.archive_count.toLocaleString()} permanent source receipts`);
 text('status',`Latest collection: ${when(data.collection.checked_at)}`);
 text('coverage',data.collection.providers.map(p=>`${p.name}: ${p.status}`).join(' · '));
 const age=(Date.now()-Date.parse(data.collection.checked_at))/3600000;if(age>config.staleHours)text('status',`Collection is overdue. Last checked ${when(data.collection.checked_at)}. Showing saved data.`);
 options($('entity'),groupReceipts(data.receipts));setReceipts();
}catch(error){text('status','The saved data could not be loaded. Reload the page or use the repository archive.');$('export').disabled=true;console.error(error);}
