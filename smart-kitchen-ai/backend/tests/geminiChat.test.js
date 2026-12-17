const test=require('node:test'),assert=require('node:assert/strict');
const {requestGeminiReply}=require('../src/services/geminiChatService');
const buildPrompt=require('../src/services/chatPrompt');
const options={apiKey:'test-key',primaryModel:'primary',history:[],systemInstruction:'Tiếng Việt',message:'Nấu gì?'};
test('chat prompt loads and includes kitchen context',()=>{assert.match(buildPrompt('{"pantry":[]}'),/"pantry":\[\]/);});
test('chat sends server-side key, system instruction and conversation to Gemini',async()=>{
 const reply=await requestGeminiReply({...options,fetchImpl:async(url,request)=>{assert.match(url,/primary:generateContent/);assert.equal(request.headers['x-goog-api-key'],'test-key');const body=JSON.parse(request.body);assert.equal(body.contents[0].parts[0].text,'Nấu gì?');assert.equal(body.systemInstruction.parts[0].text,'Tiếng Việt');return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Không hiển thị',thought:true},{text:'Chào bạn'}]}}]})};}});assert.equal(reply,'Chào bạn');
});
test('temporary provider failure uses configured fallback',async()=>{let calls=0;const reply=await requestGeminiReply({...options,fallbackModel:'fallback',fetchImpl:async()=>++calls===1?{ok:false,status:503,json:async()=>({})}:{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Món gợi ý'}]}}]})}});assert.equal(calls,2);assert.equal(reply,'Món gợi ý');});
test('quota and configuration failures return actionable errors without provider secrets',async()=>{for(const [status,expected] of [[429,429],[403,503],[400,503]])await assert.rejects(()=>requestGeminiReply({...options,fetchImpl:async()=>({ok:false,status,json:async()=>({error:{message:'secret provider details'}})})}),e=>e.status===expected&&!e.message.includes('secret'));});

test('uses the default fallback when the primary model cannot be reached', async () => {
  const calls = [];
  const reply = await requestGeminiReply({
    ...options,
    fetchImpl: async url => {
      calls.push(url);
      if (calls.length === 1) throw new TypeError('fetch failed');
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }) };
    },
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1], /\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(reply, 'OK');
});

test('reports exhausted transport attempts with a safe diagnostic code', async () => {
  await assert.rejects(requestGeminiReply({
    ...options,
    fetchImpl: async () => { throw new TypeError('private transport details'); },
  }), error => error.status === 503 && error.code === 'GEMINI_NETWORK_ERROR' && !error.message.includes('private'));
});

test('tries the fallback for an empty token-limited response but stops on a blocked prompt', async () => {
  for (const [result, expectedCalls, code] of [
    [{ candidates: [{ finishReason: 'MAX_TOKENS' }] }, 2, 'GEMINI_EMPTY_RESPONSE'],
    [{ promptFeedback: { blockReason: 'SAFETY' } }, 1, 'GEMINI_BLOCKED'],
  ]) {
    let calls = 0;
    await assert.rejects(requestGeminiReply({
      ...options,
      fetchImpl: async () => {
        calls++;
        return { ok: true, json: async () => result };
      },
    }), error => error.code === code);
    assert.equal(calls, expectedCalls);
  }
});

test('authentication failure identifies the backend key without retrying', async () => {
  let calls = 0;
  await assert.rejects(requestGeminiReply({
    ...options,
    fetchImpl: async () => {
      calls++;
      return { ok: false, status: 401 };
    },
  }), error => error.code === 'GEMINI_HTTP_401' && error.message.includes('GEMINI_API_KEY'));
  assert.equal(calls, 1);
});
