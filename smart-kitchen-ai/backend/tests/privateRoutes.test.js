const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {createToken} = require('../src/services/sessionService');
const {withAppSession} = require('../src/services/appSession');
const router = express.Router();
require('../src/services/privateRoutes')(router);
router.use((req,res)=>res.status(200).json({}));
function status(url, method, token) {
  return new Promise((resolve,reject)=>{
    const req={url,method,get path(){return this.url.split('?')[0];},headers:token?{authorization:'Bearer '+token}:{}};
    router.handle(req,{locals:{},set(){return this;},status(n){this.code=n;return this;},json(){resolve(this.code);}},reject);
  });
}
test('private URL owner check covers both session formats and every user namespace', async()=>{
  for(const route of ['GET pantry/7','POST pantry/7','GET users/7/preferences','PUT users/7/preferences',
    'GET home/7','PUT profile/7','POST profile/7/avatar','DELETE kitchen/7/pantry/9',
    'POST kitchen/7/cooking','GET kitchen/7/shopping','PUT kitchen/7/plans']){
    const [method,path]=route.split(' ');
    const check=token=>status('/api/'+path,method,token);
    assert.equal(await check(),401,route);
    assert.equal(await check('invalid'),401,route);
    assert.equal(await check(createToken(8)),403,route);
    assert.equal(await check(createToken(7)),200,route);
    assert.equal(await check(withAppSession({user_id:7}).sessionToken),200,route);
    assert.equal(await check(withAppSession({user_id:8}).sessionToken),403,route);
  }
});
test('guest catalog and post reads stay public',async()=>{
  for(const path of ['public-recipes','public-ingredients','post-categories','public-posts','public-posts/3/comments'])
    assert.equal(await status('/api/kitchen/'+path,'GET'),200);
});
test('pantry photo is scoped to the uploader',async()=>{
 const path='/uploads/pantry/7_cafe-affe.jpg';
 assert.equal(await status(path,'GET'),401);
 assert.equal(await status(path,'GET',createToken(8)),403);
 assert.equal(await status(path,'GET',createToken(7)),200);
});
