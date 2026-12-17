const test = require('node:test');
const assert = require('node:assert/strict');
const dbPath = require.resolve('../src/config/db');
const events=[];
async function query(sql,args) {
  if(sql.startsWith('SELECT * FROM recipes')) return [[1,2,3].map(recipe_id=>({recipe_id,name:'Món '+recipe_id}))];
  if(sql.startsWith('SELECT ri.*')) return [['Trứng','Gạo','Cải'].map((name,i)=>({
    recipe_id:i+1,ingredient_id:i+1,name,quantity:500,unit:'g',
  }))];
  if(sql.includes('FROM pantry_items')) {
    assert.match(sql,/expiry_date IS NULL OR expiry_date>=CURDATE/);
    assert.deepEqual(args,[7]);
    return [[{ingredient_id:2,unit:'kg',quantity:1}]];
  }
  if(sql.startsWith('SELECT * FROM recipe_steps')) return [[]];
  if(sql.startsWith('SELECT allergies')) return [[{allergies:['Trứng'],disliked_ingredients:[],taste_preference:'Cay'}]];
  if(sql.includes('INSERT INTO ai_activity_logs')) {events.push(args);return [{}];}
  assert.fail(sql);
}
require.cache[dbPath]={id:dbPath,filename:dbPath,loaded:true,exports:{query}};
const router=require('../src/routes/kitchenRoutes');
async function run(query) {
  const route=router.stack.find(layer=>layer.route?.path==='/:userId/recipes');
  let data;
  await route.route.stack[0].handle({query,userId:7},{json:body=>{data=body.data;}},error=>{throw error;});
  return data;
}
test('route applies allergy and stock rules before Gemini, only on explicit opt-in',async t=>{
  const key=process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY='mock';
  t.after(()=>{if(key===undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY=key;});
  const calls=t.mock.method(globalThis,'fetch',async(_,options)=>{
    const input=JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
    assert.deepEqual(input.candidates.map(r=>[r.recipeId,r.match]),[['2',100],['3',0]]);
    assert.equal(input.preferences.taste_preference,'Cay');
    const text=JSON.stringify({recommendations:[{recipeId:'3',reason:'Phù hợp khẩu vị.'}]});
    return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
  });
  assert.deepEqual((await run({})).map(r=>r.id),['2','3']);
  assert.equal(calls.mock.callCount(),0);
  const result=await run({hybrid:'1'});
  assert.deepEqual(result.map(r=>r.id),['3','2']);
  assert.equal(result[0].aiReason,'Phù hợp khẩu vị.');
  assert.equal(result[1].ingredients[0].availableQuantity,1000);
  assert.deepEqual(await run({hybrid:'1'}),result);
  assert.equal(calls.mock.callCount(),1);
  assert.equal(events.length,2);
});
