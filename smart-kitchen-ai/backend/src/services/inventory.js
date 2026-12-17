// Calculate in hundredths of the smallest compatible unit (pantry DECIMAL(10,2)).
const units = new Map();
for (const [base,small,large] of [
  ['g',['g','gram','gam'],['kg','kilogram']],
  ['ml',['ml','mililit'],['l','lít','lit','liter','litre']],
]) {
  for (const name of small) units.set(name,{base,factor:1});
  for (const name of large) units.set(name,{base,factor:1000});
}
function unitInfo(unit) {
  const name=String(unit??'').trim().toLowerCase();
  return units.get(name) || {base:name,factor:1};
}
const key = row => JSON.stringify([String(row.ingredient_id),unitInfo(row.unit).base]);
const ticks = (amount,unit) => Math.round(Number(amount)*unitInfo(unit).factor*100);
const quantity = (value,unit) => value/(100*unitInfo(unit).factor);
function stored(value,unit) {
  const {base,factor}=unitInfo(unit);
  return value%factor===0 ? {quantity:quantity(value,unit),unit} : {quantity:value/100,unit:base};
}
function indexLots(rows) {
  const index=new Map();
  for (const row of rows) {
    const k=key(row);
    if (!index.has(k)) index.set(k,[]);
    index.get(k).push({expiry:row.expiry,remaining:ticks(row.quantity,row.unit)});
  }
  for (const lots of index.values()) lots.sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999'));
  return index;
}
function available(index,row) {
  return quantity((index.get(key(row))||[]).reduce((sum,l)=>sum+l.remaining,0),row.unit);
}
function shoppingNeeds(demand,stock) {
  const index=indexLots(stock);
  const groups=new Map();
  for (const row of [...demand].sort((a,b)=>a.day.localeCompare(b.day))) {
    const k=key(row);
    const group=groups.get(k)||{...row,total:0,missing:0,contexts:new Set()};
    let remaining=ticks(row.required_quantity,row.unit);
    group.total+=remaining;
    for (const lot of index.get(k)||[]) {
      if (!remaining) break;
      if (lot.expiry && lot.expiry<row.day) continue;
      const used=Math.min(lot.remaining,remaining);
      lot.remaining-=used;
      remaining-=used;
    }
    group.missing+=remaining;
    const meal=({BREAKFAST:'bữa sáng',LUNCH:'bữa trưa',DINNER:'bữa tối'})[row.meal_type]||row.meal_type;
    group.contexts.add(`${row.recipe_name} · ${row.meal_date_label} · ${meal}`);
    groups.set(k,group);
  }
  return [...groups.values()].filter(g=>g.missing>0).map(g=>{
    const {base,factor}=unitInfo(g.unit);
    const unit=g.missing%factor || g.total%factor ? base : g.unit;
    return {...g,unit,required:quantity(g.total,unit),quantityToBuy:quantity(g.missing,unit),
      note:(`Thiếu cho thực đơn đã lưu: ${[...g.contexts].join('; ')}`).slice(0,255)};
  });
}
async function currentLots(db,userId) {
  const [rows]=await db.query(`SELECT ingredient_id,unit,quantity,DATE_FORMAT(expiry_date,'%Y-%m-%d') AS expiry
    FROM pantry_items WHERE user_id=? AND quantity>0 AND (expiry_date IS NULL OR expiry_date>=CURDATE())`,[userId]);
  return rows;
}
module.exports={unitInfo,key,ticks,quantity,stored,indexLots,available,shoppingNeeds,currentLots};
