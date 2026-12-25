// Keys use a fixed EST delivery date followed by the zero-based hour.
export const examples=[
  ['2026-12-14-23','Late night'],
  ['2026-12-01-08','Breakfast'],
  ['2026-12-16-12','Noon']
];

export function startingHour(days,search){
  const key=new URLSearchParams(search).get('at');
  const valid=s=>/^\d{4}-\d\d-\d\d-\d\d$/.test(s)&&days[s.slice(0,10)]?.includes(s.slice(-2));
  if(valid(key))return key;
  const day=Object.keys(days).sort().at(-1);
  return valid(examples[0][0])?examples[0][0]:day?day+'-'+days[day].at(-1):null;
}

export function summarize(hour){
  const errors=hour.forecasts.map(([,value])=>value-hour.observed);
  const widest=errors.reduce((best,v,i)=>Math.abs(v)>Math.abs(errors[best])?i:best,0);
  const gain=Math.abs(errors[0])-Math.abs(errors.at(-1));
  return {errors,widest,gain};
}

export function tally(hours){
  const result={first:0,last:0,tied:0};
  for(const hour of Object.values(hours)){
    const {gain}=summarize(hour);
    result[gain>0?'last':gain<0?'first':'tied']++;
  }
  return result;
}

export function stepIndex(search,count){
  const save=Number(new URLSearchParams(search).get('save'));
  return Number.isInteger(save)&&save>=1&&save<=count?save-1:0;
}

export function lead(target,saved){
  const seconds=(Date.parse(target)-Date.parse(saved))/1000;
  const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60;
  if(!h&&!m)return 'under 1 min';
  if(h>=24){
    const d=Math.floor(h/24);
    return d+(d===1?' day':' days')+(h%24?' '+(h%24)+' h':'');
  }
  return [h? h+' h':'',m?m+' min':''].filter(Boolean).join(' ');
}
