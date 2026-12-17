const test=require('node:test'), assert=require('node:assert/strict');
const inv=require('../src/services/inventory');
const lot=(unit,quantity,expiry=null)=>({ingredient_id:1,quantity,unit,expiry});
const meal=(unit,required_quantity,day)=>({ingredient_id:1,unit,required_quantity,day});
test('compatible stock only, exact residuals and no conversion across dimensions',()=>{
 const lots=inv.indexLots([lot('KG',1),lot('g',50),lot('lít',1),lot('quả',4)]);
 assert.equal(inv.available(lots,lot('g')),1050);
 assert.equal(inv.available(lots,lot('kg')),1.05);
 assert.equal(inv.available(lots,lot('ml')),1000);
 assert.equal(inv.available(lots,lot('quả')),4);
 assert.equal(inv.available(lots,lot('hộp')),0);
 assert.deepEqual(inv.stored(inv.ticks(1,'kg')-inv.ticks(1,'g'),'kg'),{quantity:999,unit:'g'});
 assert.deepEqual(inv.stored(inv.ticks(500,'ml'),'lít'),{quantity:0.5,unit:'lít'});
});
test('meal demand consumes nearest expiry once, including expiry day, before undated lots',()=>{
 const today='2026-12-17',tomorrow='2026-12-18';
 const stock=[lot('g',100),lot('kg',0.2,today),lot('g',900,'2026-12-16')];
 const needs=inv.shoppingNeeds([meal('kg',0.3,tomorrow),meal('g',150,today)],stock);
 assert.equal(needs.length,1);
 assert.equal(needs[0].quantityToBuy,200);
 assert.equal(needs[0].required,450);
 assert.deepEqual(inv.shoppingNeeds([meal('g',300,today)],stock),[]);
});
