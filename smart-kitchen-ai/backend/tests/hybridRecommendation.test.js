const test = require('node:test');
const assert = require('node:assert/strict');
const {createHybridRanker} = require('../src/services/hybridRecommendationService');
const row = (id,match) => ({
  id,match,name:'Món '+id,minutes:12,ingredients:[{name:'Cải',available:match===100}],
  preferenceInfo:{dislikedIngredients:[]},
});
const pick = recipeId => ({recipeId,reason:'Phù hợp thời gian nấu.'});
const reply = (recommendations,finishReason='STOP') => ({
  ok:true,json:async()=>({candidates:[{finishReason,content:{parts:[{text:JSON.stringify({recommendations})}]}}]}),
});
const base = {apiKey:'mock',userId:7,profile:{max_cooking_time:15,email:'private'},
  rows:[row('a',100),row('b',20),row('c',60)]};

test('ranked IDs retain Gemini order, trusted fields and the complete rule-based tail',async()=>{
  const rank=createHybridRanker();
  const {data,activity}=await rank({...base,fetchImpl:async(url,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(body.generationConfig.responseMimeType,'application/json');
    const input=JSON.parse(body.contents[0].parts[0].text);
    assert.deepEqual(input.preferences,{max_cooking_time:15});
    assert.deepEqual(input.candidates.map(x=>x.recipeId),['a','c','b']);
    return reply([pick('b'),pick('a')]);
  }});
  assert.equal(activity.status,'SUCCESS');
  assert.deepEqual(data.map(x=>x.id),['b','a','c']);
  assert.equal(data[0].match,20);
  assert.equal(data[0].aiReason,pick('b').reason);
  assert.equal(data[2].aiReason,undefined);
});
test('rejects the whole ranking for unknown, duplicate, blank, injected, malformed or incomplete results',async()=>{
  for (const result of [reply([pick('a'),pick('x')]),reply([pick('a'),pick('a')]),reply([]),
    reply([{...pick('b'),reason:'  '}]),reply([{...pick('b'),name:'forged'}]),
    reply([pick('b')],'MAX_TOKENS'),{ok:true,json:async()=>{throw SyntaxError();}},
    {ok:false,status:429},{ok:false,status:503}]){
    const {data,activity}=await createHybridRanker()({...base,fetchImpl:async()=>result});
    assert.equal(activity.status,'FAILURE');
    assert.deepEqual(data,[base.rows[0],base.rows[2],base.rows[1]]);
  }
});
test('deadline aborts fetch and returns rules without a retry',async()=>{
  const rank=createHybridRanker({timeoutMs:10});
  let calls=0;
  const fetchImpl=(_,options)=>new Promise((resolve,reject)=>{
    calls++;
    const timer=setTimeout(()=>resolve(reply([pick('b')])),300);
    options.signal.addEventListener('abort',()=>{clearTimeout(timer);reject(options.signal.reason);});
  });
  const result=await rank({...base,fetchImpl});
  assert.equal(result.activity.errorCode,'TIMEOUT');
  assert.equal(result.data[0].id,'a');
  assert.equal(calls,1);
});
test('coalesces parallel requests, refreshes on profile, inventory, owner or TTL changes and rehydrates fresh images',async()=>{
  let now=0,calls=0;
  const rank=createHybridRanker({now:()=>now});
  const opts={...base,fetchImpl:async()=>{calls++;return reply([pick('b')]);}};
  await Promise.all([rank(opts),rank(opts)]);
  const {data}=await rank({...opts,rows:opts.rows.map(r=>({...r,image:'new'}))});
  assert.equal(data[0].image,'new');
  assert.equal(calls,1);
  await rank({...opts,userId:8});
  await rank({...opts,profile:{max_cooking_time:10}});
  await rank({...opts,rows:[row('a',0),...opts.rows.slice(1)]});
  assert.equal(calls,4);
  now=600001;
  await rank(opts);
  assert.equal(calls,5);
});
test('no key or no dishes skips Gemini, 429 gets a five-minute cooldown',async()=>{
  let calls=0,now=0;
  const opts={...base,fetchImpl:async()=>{calls++;return {ok:false,status:429};}};
  const rank=createHybridRanker({now:()=>now});
  await rank({...opts,apiKey:''});
  await rank({...opts,rows:[]});
  assert.equal(calls,0);
  await rank(opts);
  now=299999;
  await rank(opts);
  assert.equal(calls,1);
  now=300001;
  await rank(opts);
  assert.equal(calls,2);
});
test('bounded shortlist rejects a valid DB ID outside the submitted candidates',async()=>{
  const rows=Array.from({length:45},(_,i)=>row(String(i),100));
  let count=0;
  const {data,activity}=await createHybridRanker()({...base,rows,fetchImpl:async(_,opts)=>{
    count=JSON.parse(JSON.parse(opts.body).contents[0].parts[0].text).candidates.length;
    return reply([pick('44')]);
  }});
  assert.equal(count,40);
  assert.equal(activity.status,'FAILURE');
  assert.deepEqual(data,rows);
});
