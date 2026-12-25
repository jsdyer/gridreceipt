import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,startingHour,stepIndex,tally,lead} from '../web/rewind-model.mjs';

function hour(...values) {
  return {observed:15000,forecasts:values.map((n,i)=>[i,n])};
}

test('first and last use absolute errors with ties separate and one vote per hour',()=>{
  const first=hour(15000,14500,15500,14950);
  assert.deepEqual(summarize(first),{errors:[0,-500,500,-50],gain:-50,widest:1});
  assert.deepEqual(tally({first,second:hour(15010,15000),third:hour(14900,15100)}),
    {first:1,last:1,tied:1});
});

test('URL selects a saved EST hour and one-based save, with safe defaults',()=>{
  const days={'2026-12-14':['23'],'2026-12-16':['09','16']};
  assert.equal(startingHour(days,'?at=2026-12-16-09'),'2026-12-16-09');
  for(const v of ['2026-12-16-20','../','__proto__','']) {
    assert.equal(startingHour(days,'?at='+v),'2026-12-14-23');
  }
  assert.equal(startingHour({'2026-12-16':['09','16']},''),'2026-12-16-16');
  assert.equal(startingHour({},''),null);
  assert.equal(stepIndex('?save=25',25),24);
  for(const v of ['26','3.14','-1','0','bad'])assert.equal(stepIndex('?save='+v,25),0);
});

test('lead uses save times in UTC and rounds down',()=>{
  const t='2026-12-15T04:00:00Z';
  assert.equal(lead(t,'2026-12-08T05:17:48Z'),'6 days 22 h');
  assert.equal(lead(t,'2026-12-15T02:34:31Z'),'1 h 25 min');
  assert.equal(lead(t,'2026-12-15T03:59:31Z'),'under 1 min');
});
