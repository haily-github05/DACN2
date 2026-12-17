const test=require('node:test'),assert=require('node:assert/strict'),ts=require('typescript');
const code=ts.transpileModule(require('node:fs').readFileSync(require.resolve('../lib/auth.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
test('logout clears session and temporary scans without deleting user drafts, then allows account switch',async()=>{
 const data=new Map([['scan-result:1','old'],['community-post-draft-v1:7','draft']]);
 const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),
  getAllKeys:()=>[...data.keys()],multiRemove:keys=>keys.forEach(k=>data.delete(k))};
 const resets=[],auth={};
 new Function('require','exports',code)(name=>name==='./notificationsStore'?{resetNotificationsForUser:id=>resets.push(id)}:{__esModule:true,default:storage},auth);
 await auth.saveAuthUser({user_id:7,token:'first'});
 assert.ok(data.has('authUser'));
 await auth.logoutUser();
 assert.equal(await auth.getAuthUser(),null);
 assert.deepEqual([...data.keys()],['community-post-draft-v1:7']);
 await auth.saveAuthUser({user_id:9,sessionToken:'second'},false);
 assert.equal(await auth.getCurrentUserId(),9);
 assert.deepEqual(await auth.sessionHeaders(),{Authorization:'Bearer second'});
 assert.equal(data.has('authUser'),false);
 assert.deepEqual(resets,[7,null,9]);
});
