const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function discovery(user) {
  const calls = [];
  const deps = {
    './auth': {getAuthUser:async()=>user,getCurrentUserId:async()=>user.user_id},
    './api': {apiRequest:async (path)=>{
      calls.push(path);
      return [{id:'2',name:'Z',match:25,aiReason:'Món nhanh'},{id:'1',name:'A',match:100}];
    }},
    './recipeOrder': {sortRecipesByName:rows=>[...rows].sort((a,b)=>a.name.localeCompare(b.name))},
  };
  const source = fs.readFileSync(require.resolve('../lib/kitchenApi.ts'),'utf8');
  const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const api = {};
  new Function('exports','require',code)(api,name=>deps[name]);
  return {api,calls};
}
test('discovery keeps the returned rank and explanation, ordinary loads remain alphabetical',async()=>{
  const {api,calls}=discovery({user_id:7});
  const rows=await api.getDiscoveryRecipes();
  assert.deepEqual(rows.map(r=>r.id),['2','1']);
  assert.equal(rows[0].aiReason,'Món nhanh');
  assert.deepEqual((await api.getRecipes()).map(r=>r.id),['1','2']);
  assert.deepEqual(calls,['/api/kitchen/7/recipes?hybrid=1','/api/kitchen/7/recipes']);
});
test('guests never request a personalized ranking',async()=>{
  const {api,calls}=discovery(null);
  await api.getDiscoveryRecipes();
  assert.deepEqual(calls,['/api/kitchen/public-recipes']);
});
