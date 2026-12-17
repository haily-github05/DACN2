const test = require('node:test');
const assert = require('node:assert/strict');
const dbPath = require.resolve('../src/config/db');
let query;
require.cache[dbPath] = { loaded: true, exports: { query: (...args) => query(...args) } };
const { moderationFailure } = require('../src/services/communityModerationService');
const { classifyCommunityContent } = require('../src/services/geminiContentModerationService');
const router = require('../src/routes/adminContentModerationRoutes');

test('moderation reports a named timeout instead of the numeric DOM code', () => {
  const failure = moderationFailure(new DOMException('timeout', 'TimeoutError'));
  assert.equal(failure.code, 'TIMEOUT');
  assert.match(failure.reason, /thời gian/);
  assert.match(moderationFailure({code:'HTTP_429'}).reason, /giới hạn/);
});

test('truncated output cannot be approved even if it contains valid JSON', async () => {
  const text = JSON.stringify({flags:[], riskScore:0, confidence:98, reason:'OK', highlights:[], recommendation:'APPROVE'});
  const run = finishReason => classifyCommunityContent({
    apiKey:'test', type:'POST', title:'Canh', content:'Canh bí',
    fetchImpl: async () => ({ok:true, json:async () => ({candidates:[{finishReason,content:{parts:[{text}]}}]})}),
  });
  await assert.rejects(run('MAX_TOKENS'), {code:'MAX_TOKENS'});
  assert.equal((await run('STOP')).recommendation, 'APPROVE');
});

test('a second retry cannot schedule a review already being processed', async () => {
  let calls = 0;
  query = async (sql, args) => {
    calls++;
    assert.match(sql, /UPDATE ai_content_reviews/);
    assert.match(sql, /WHERE review_id=\? AND decision_status='PENDING' AND analysis_status='FAILED'/);
    assert.deepEqual(args,[11]);
    return [{affectedRows:0}];
  };
  const handler = router.stack.find(l => l.route?.path.endsWith('/retry')).route.stack[0].handle;
  let status = 200;
  await handler({params:{reviewId:'11'}}, {set(){return this;},status(code){status=code;return this;},json(){}});
  assert.equal(status,409);
  assert.equal(calls,1);
});

test('newest uses publication time for posts and comments before pagination and filtering', async () => {
  const handler = router.stack.find(l => l.route?.path === '/ai-moderation').route.stack[0].handle;
  for (const sort of [undefined, 'NEWEST', 'RISK_DESC']) {
    const queries = [];
    query = async sql => {
      queries.push(sql);
      return [[{total:0}]];
    };
    await handler({query:{sort, days:'7',status:'ALL'}}, {set(){return this;},json(){}});
    const [list,count] = queries;
    for (const sql of [list,count]) {
      assert.match(sql,/IF\(r.content_type='COMMENT',c.created_at,p.created_at\),r.created_at\)>=DATE_SUB/);
      assert.match(sql,/LEFT JOIN community_comments/);
    }
    assert.match(list,/content_created_at DESC,r.content_id DESC,r.review_id DESC LIMIT/);
    assert.equal(list.includes('r.risk_score DESC'),sort==='RISK_DESC');
  }
});

const { saveAnalysis } = require('../src/services/communityModerationService');
for (const [type, riskScore, flags, expected] of [
  ['POST',0,[],'APPROVED'], ['RECIPE',29,[],'APPROVED'],
  ['POST',29,['SPAM'],'PENDING'], ['POST',30,[],'PENDING'],
  ['POST',80,['SPAM'],'PENDING'], ['POST',81,[],'REJECTED'],
  ['RECIPE',100,['SPAM'],'REJECTED'], ['COMMENT',95,['SPAM'],'PENDING'],
]) {
  test(`${type} risk ${riskScore} flags ${flags.length} -> ${expected}`, async () => {
    const calls = [];
    query = async (sql,args) => {calls.push({sql,args});return [{affectedRows:1}];};
    await saveAnalysis(17,type,{flags,riskScore,confidence:90,highlights:[],reason:'Lý do',recommendation:'REVIEW'});
    assert.equal(calls.length,1);
    const [{sql,args}] = calls;
    assert.match(sql,/r.decision_status='PENDING'/);
    if(expected==='PENDING'){
      assert.doesNotMatch(sql,/community_posts/);
      assert.equal(args[6],'PENDING');
    } else {
      assert.match(sql,/p.visibility='PUBLIC' AND p.moderation_status='PENDING'/);
      assert.match(sql,/BINARY p.description=BINARY r.content_text/);
      assert.equal(args[7],'AUTO_'+expected);
      assert.equal(args[8],expected);
      if(expected==='REJECTED') assert.match(args[9],/Lý do/);
      else assert.equal(args[9],null);
    }
  });
}

test('unknown flags cannot become an empty list for automatic approval', async () => {
  const text = JSON.stringify({flags:['UNKNOWN'],riskScore:0,confidence:100,reason:'OK',highlights:[],recommendation:'APPROVE'});
  await assert.rejects(classifyCommunityContent({
    apiKey:'test',type:'POST',title:'Canh',content:'Bí',
    fetchImpl:async()=>({ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})}),
  }),{code:'INVALID_SCHEMA'});
});
