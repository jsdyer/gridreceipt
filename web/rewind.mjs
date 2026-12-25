import {examples,startingHour,stepIndex,summarize,tally,lead} from './rewind-model.mjs';

const $=id=>document.getElementById('rw-'+id);
const day=$('day'),hour=$('hour'),slider=$('step'),panel=document.querySelector('.rw-inner');
const number=n=>n.toLocaleString('en-CA',{maximumFractionDigits:3});
const power=n=>number(n)+' MW';
const gap=n=>n===0?'exact match':power(Math.abs(n))+(n>0?' high':' low');
const dateLabel=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{
  month:'short',year:'numeric',day:'numeric',timeZone:'UTC'});
const time=s=>s.replace('T',' ').replace('Z','');
const clock=h=>h%24===0?'midnight':h===12?'noon':((h+11)%12+1)+(h<12?' a.m.':' p.m.');
const node=(type,content)=>{
  const n=document.createElement(type);
  if(content!==undefined)n.textContent=content;
  return n;
};
const svg=(type,attrs,content)=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',type);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(content!==undefined)n.textContent=content;
  return n;
};
const load=async name=>{
  const res=await fetch('./data/rewind/'+name+'.json');
  if(!res.ok)throw Error('Rewind archive unavailable');
  return res.json();
};

let days,current,monthKey,archive,request=0;
function displayStatus(message){
  $('loading').textContent=message;
  $('loading').hidden=!message;
}
function draw(){
  if(!current)return;
  const plot=$('chart'),{forecasts,observed}=current.item;
  const w=Math.max(230,plot.clientWidth),h=203,start=61,end=w-11,top=17,bottom=h-30;
  const values=forecasts.map(f=>f[1]);
  const low=Math.min(...values,observed),high=Math.max(...values,observed);
  const step=Math.max(50,Math.ceil((high-low)/200)*50);
  const min=Math.floor((low+high)/2/step)*step-2*step;
  const max=min+5*step;
  const x=i=>start+(end-start)*i/(values.length-1);
  const y=v=>bottom-(bottom-top)*(v-min)/(max-min);
  const chart=svg('svg',{viewBox:'0 0 '+w+' '+h,'aria-hidden':true});
  for(let n=0;n<=5;n++){
    const v=min+n*step;
    chart.append(svg('line',{x1:start,x2:end,y1:y(v),y2:y(v),class:'rw-grid'}),
      svg('text',{x:start-8,y:y(v)+4,'text-anchor':'end'},number(v)));
  }
  chart.append(svg('line',{x1:start,x2:end,y1:y(observed),y2:y(observed),class:'rw-reference'}),
    svg('text',{x:start,y:h-5},'First save'),
    svg('text',{x:end,y:h-5,'text-anchor':'end'},'Last save'));
  chart.append(svg('polyline',{points:values.map((v,i)=>x(i)+','+y(v)).join(' '),class:'rw-path'}));
  values.forEach((v,i)=>chart.append(svg('circle',{cx:x(i),cy:y(v),r:3.6,class:'rw-dot'})));
  const marker=svg('line',{y1:top-4,y2:bottom+4,class:'rw-marker'});
  const ring=svg('circle',{r:7,class:'rw-ring'});
  chart.append(marker,ring);
  current.mark=i=>{
    marker.setAttribute('x1',x(i));
    marker.setAttribute('x2',x(i));
    ring.setAttribute('cx',x(i));
    ring.setAttribute('cy',y(values[i]));
  };
  plot.onclick=e=>{
    const ratio=(e.clientX-plot.getBoundingClientRect().left-start)/(end-start);
    inspect(Math.round(Math.min(1,Math.max(0,ratio))*(values.length-1)));
  };
  plot.replaceChildren(chart);
  current.mark(current.index);
}

function inspect(index){
  const {key,item,errors,receipts}=current;
  current.index=index;
  const [id,forecast]=item.forecasts[index];
  const label='Save '+(index+1)+' of '+item.forecasts.length;
  const advance=lead(item.target,receipts[id].captured_at)+' ahead';
  slider.value=index+1;
  $('step-label').textContent=label;
  $('lead').textContent=advance;
  const reading=power(forecast)+' · '+gap(errors[index]);
  $('reading').textContent=reading;
  slider.setAttribute('aria-valuetext',[label,advance,reading].join(', '));
  $('share').href='?at='+key+'&save='+(index+1)+'#rewind';
  $('rows').querySelector('[aria-current]')?.removeAttribute('aria-current');
  $('rows').children[index].setAttribute('aria-current','true');
  current.mark(index);
}

function evidence(item,receipts){
  const report=receipts[item.report];
  $('source').textContent='The delivery hour began at '+time(item.target)+' UTC. The first saved report at '+
    time(report.captured_at)+' UTC recorded '+power(item.observed)+'. Each link opens a compressed copy of the saved data.';
  $('observation').href='./'+report.file;
  $('month').href='./data/rewind/'+monthKey+'.json';
  $('rows').replaceChildren(...item.forecasts.map(([id,value],index)=>{
    const rec=receipts[id],row=node('tr'),head=node('th'),link=node('a','#'+(index+1));
    head.scope='row';
    link.href='./'+rec.file;
    link.download='';
    link.setAttribute('aria-label','Download saved forecast '+(index+1));
    head.append(link);
    row.append(head,...[time(rec.issued_at),time(rec.captured_at),number(value),
      number(value-item.observed)].map(v=>node('td',v)));
    return row;
  }));
}

function monthly(hours){
  const counts=tally(hours);
  const keys=Object.keys(hours).sort();
  const list=node('div');
  list.className='rw-bars';
  list.setAttribute('aria-hidden','true');
  const base=keys.length;
  for(const k of ['first','last','tied']){
    const item=node('span');
    item.style.width=(100*counts[k]/base)+'%';
    list.append(item);
  }
  const first=node('strong','First closer '+number(counts.first));
  const last=node('strong','Last closer '+number(counts.last));
  const tie=node('strong','Tied '+number(counts.tied));
  const start=keys[0].slice(0,10),end=keys.at(-1).slice(0,10);
  const range=start===end?dateLabel(start):dateLabel(start).split(' ')[0]+' '+Number(start.slice(-2))+'–'+Number(end.slice(-2))+', '+start.slice(0,4);
  const total=node('span',range+' · '+number(base)+(base===1?' comparable hour':' comparable hours'));
  const summary=node('div');
  summary.append(first,last,tie);
  $('pattern').replaceChildren(total,list,summary);
}

async function select(key,search=''){
  const token=++request;
  const d=key.slice(0,10),month=d.slice(0,7);
  if(month!==monthKey){
    displayStatus('Opening saved forecasts…');
    const file=await load(month);
    if(token!==request)return;
    archive=file;
    monthKey=month;
    monthly(archive.hours);
  }
  const item=archive.hours[key];
  if(!item)throw Error('Missing hour');
  const {forecasts,observed}=item;
  const {errors,widest,gain}=summarize(item);
  const index=stepIndex(search,forecasts.length);
  current={key,item,errors,index,receipts:archive.receipts};
  day.value=d;
  hour.replaceChildren(...days[d].map(h=>new Option(clock(+h),h)));
  hour.value=key.slice(-2);
  for(const btn of $('picks').children)btn.setAttribute('aria-pressed',btn.dataset.key===key);
  const first=forecasts[0][1],last=forecasts.at(-1)[1];
  const conclusion=gain>0?'The last was closer.':gain<0?'The first was closer.':'Both were equally close.';
  const saved=i=>lead(item.target,archive.receipts[forecasts.at(i)[0]].captured_at);
  $('conclusion').replaceChildren(node('strong',conclusion),
    document.createTextNode(' At '+saved(0)+' ahead, the forecast was '+power(first)+' ('+gap(errors[0])+'). At '+saved(-1)+' ahead it was '+power(last)+' ('+gap(errors.at(-1))+').'));
  $('demand').textContent=power(observed);
  $('interval').textContent=dateLabel(d)+' · '+clock(+hour.value)+' to '+clock(+hour.value+1)+' EST';
  $('chart').setAttribute('aria-label','Forecasts in megawatts, in order saved. First '+number(first)+
    ', last '+number(last)+', reported '+number(observed)+'. Largest absolute gap '+power(Math.abs(errors[widest]))+
    '. Use the slider to inspect every save.');
  slider.max=forecasts.length;
  slider.oninput=()=>inspect(Number(slider.value)-1);
  $('first').onclick=()=>inspect(0);
  $('last').onclick=()=>inspect(forecasts.length-1);
  $('gap').onclick=()=>inspect(widest);
  evidence(item,archive.receipts);
  panel.hidden=false;
  document.querySelector('.rw-foot').hidden=false;
  displayStatus('');
  draw();
  inspect(index);
}

function failed(error){
  console.warn('Could not open the forecast history.',error);
  if(current){
    day.value=current.key.slice(0,10);
    hour.value=current.key.slice(-2);
  }
  displayStatus('This comparison could not load. Reload to try again or use the recent receipts below.');
}
try {
  days=await load('days');
  const start=startingHour(days,location.search);
  const choices=Object.keys(days).sort().reverse();
  if(!start)throw Error('No comparable hours');
  const requested=new URLSearchParams(location.search).get('at');
  if(requested && requested!==start){
    const alert=node('p','That delivery hour is unavailable. Showing a saved example instead.');
    alert.className='notice';
    alert.setAttribute('role','status');
    panel.before(alert);
  }
  day.replaceChildren(...choices.map(d=>new Option(dateLabel(d),d)));
  for(const [key,title] of [...examples,[choices[0]+'-'+days[choices[0]].at(-1),'Latest']]){
    if(!days[key.slice(0,10)]?.includes(key.slice(-2)))continue;
    const button=node('button',title);
    button.type='button';
    button.dataset.key=key;
    button.onclick=()=>select(key).catch(failed);
    $('picks').append(button);
  }
  day.onchange=()=>select(day.value+'-'+(days[day.value].includes(hour.value)?hour.value:days[day.value][0])).catch(failed);
  hour.onchange=()=>select(day.value+'-'+hour.value).catch(failed);
  await select(start,location.search);
  new ResizeObserver(draw).observe($('chart'));
  if(['#rewind','#explorer','#hourly','#method'].includes(location.hash))document.querySelector(location.hash).scrollIntoView();
} catch(error){failed(error);}
