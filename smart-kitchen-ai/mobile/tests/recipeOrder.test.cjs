const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const source = require('node:fs').readFileSync(require.resolve('../lib/recipeOrder.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const api = {};
new Function('exports',code)(api);

test('one full match rotates to partial matches and wraps without reordering the list',()=>{
  const rows = [{match:29},{match:100},{match:75}];
  const ranked = api.rankFeatured(rows);
  let index = 0;
  const seen = Array.from({length:4},()=>{
    const match = ranked[index].match;
    index = api.nextFeaturedIndex(index,ranked.length);
    return match;
  });
  assert.deepEqual(seen,[100,75,29,100]);
  assert.deepEqual(rows.map(r=>r.match),[29,100,75]);
});
test('filtered suggestions handle no full match, ties, a single dish and an empty list',()=>{
  const rows = [{id:1,match:50},{id:2,match:50},{id:3,match:80}];
  assert.deepEqual(api.rankFeatured(rows).map(r=>r.id),[3,1,2]);
  assert.equal(api.nextFeaturedIndex(0,1),0);
  assert.deepEqual(api.rankFeatured([]),[]);
});
