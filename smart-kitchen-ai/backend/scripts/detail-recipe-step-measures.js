// Bổ sung định lượng và thời gian tham khảo vào bước nấu.
// Chỉ xem trước nếu không truyền --apply; không đổi lượng nguyên liệu hiện có.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const db = require('../src/config/db');
const { recipes: sourceRecipes } = require('../data/recipes-9201-9300.json');

const chickenRecipeSteps = [
  'Chuẩn bị 300 g ức gà, thấm thật khô rồi khía nông 2–3 đường trên mặt để gia vị ngấm. Băm nhỏ 10 g tỏi.',
    'Ướp gà với 5 g (khoảng 1 muỗng) tiêu đen đập dập, 15 ml nước tương ít muối, 7.5 ml (1/2 muỗng canh) dầu ô liu và tỏi trong 5 phút; trở mặt giữa chừng.',
  'Làm nóng chảo ở lửa vừa, áp chảo gà khoảng 4–5 phút mỗi mặt tùy độ dày. Đo ở phần dày nhất, gà cần đạt 74°C trước khi lấy ra.',
  'Hạ lửa, dùng phần nước thịt còn lại trong chảo làm sốt tiêu. Rim gà thêm 2–3 phút cho sốt bám đều rồi dọn nóng.'
];

const shortRecipeSteps = {
  9101: chickenRecipeSteps,
  9102: [
    'Chuẩn bị 80 g cà rốt, gọt vỏ rồi thái hạt lựu nhỏ. Đập sẵn 3 quả trứng gà vào tô.',
    'Đánh trứng khoảng 30 giây đến khi lòng trắng và lòng đỏ hòa đều; trộn cà rốt vào, không đánh quá lâu để trứng không bị chai.',
    'Làm nóng chảo chống dính ở lửa nhỏ, láng một lớp dầu mỏng rồi đổ trứng thành lớp đều. Chiên khoảng 2–3 phút đến khi mặt dưới se.',
    'Cuộn trứng từ mép chảo khi mặt trên còn hơi ẩm; áp thêm 1 phút để phần giữa chín. Để nguội nhẹ rồi cắt khoanh.'
  ],
  9103: [
    'Rửa 150 g xà lách, 100 g cà chua và 100 g dưa leo dưới vòi nước sạch; để ráo hoàn toàn để salad không bị nhạt.',
    'Xé xà lách vừa ăn, cắt cà chua thành múi và dưa leo thành lát mỏng có độ dày tương đương.',
    'Cho rau củ vào tô lớn, trộn nhẹ tay trong 1–2 phút để không làm dập lá.',
    'Xếp ra đĩa và dùng ngay khi rau còn giòn; không trộn sẵn quá lâu.'
  ],
  9104: [
    'Thái 300 g thịt bò ngang thớ thành lát mỏng; băm nhỏ 10 g tỏi và để riêng.',
    'Ướp bò với tỏi và gia vị theo công thức trong 10 phút. Tách 200 g bông cải xanh thành nhánh vừa ăn, rửa sạch.',
    'Chần bông cải trong nước sôi 2–3 phút, vớt ra ngâm nước mát rồi để ráo để giữ màu xanh.',
    'Làm nóng chảo ở lửa lớn, xào bò 2–3 phút đến khi vừa đổi màu. Cho bông cải vào đảo thêm 2 phút rồi tắt bếp để bò không dai.'
  ],
  9105: [
    'Gọt vỏ 350 g bí đỏ, bỏ hạt rồi cắt khối khoảng 2–3 cm để bí chín đều.',
    'Làm nóng nồi với ít dầu, cho 150 g thịt heo bằm vào đảo tơi 3–4 phút đến khi thịt hết màu hồng.',
    'Thêm nước vừa đủ ngập thịt, đun sôi rồi cho bí đỏ vào. Hạ lửa vừa và nấu 10–12 phút đến khi bí mềm nhưng chưa nát.',
    'Nếm lại nước canh, tắt bếp ngay khi bí đạt độ mềm mong muốn rồi múc ra tô.'
  ],
  9106: [
    'Vo 300 g gạo, nấu thành cơm rồi để nguội và tơi hạt; cơm nguội giúp món chiên không bị nhão. Thái nhỏ 60 g cà rốt.',
    'Đánh tan 2 quả trứng. Làm nóng chảo với ít dầu, đổ trứng vào đảo 1–2 phút đến khi vừa đông rồi trút ra.',
    'Cho cơm vào chảo nóng, dàn mỏng và đảo 3–4 phút để hạt cơm nóng đều, không còn vón cục.',
    'Thêm cà rốt và trứng, nêm theo công thức rồi đảo thêm 3–4 phút đến khi cà rốt chín và cơm bốc hơi nóng.'
  ],
  9107: [
    'Chuẩn bị 300 g cá hồi, thấm thật khô hai mặt. Chia 150 g bông cải xanh thành nhánh nhỏ để làm phần ăn kèm.',
    'Ướp cá với muối và gia vị theo công thức trong 5 phút; giữ cá trong ngăn mát nếu chưa áp chảo ngay.',
    'Hấp hoặc luộc bông cải 4–5 phút đến khi xanh và vừa mềm, vớt ra để ráo.',
    'Áp chảo cá ở lửa vừa khoảng 4–5 phút mỗi mặt tùy độ dày. Cá hồi cần đạt 63°C ở giữa hoặc thịt chuyển đục và tách thớ dễ dàng.'
  ],
  9108: [
    'Cắt 300 g đậu hũ thành miếng dày khoảng 2 cm; cắt 200 g cà chua thành múi nhỏ để nhanh mềm.',
    'Thấm đậu cho ráo, chiên ở lửa vừa khoảng 3–4 phút mỗi mặt đến khi vàng nhẹ; gắp ra để riêng.',
    'Cho cà chua vào chảo, đảo 5–7 phút đến khi mềm và tiết nước; dằm nhẹ để tạo sốt, không cần thêm gia vị ngoài công thức.',
    'Cho đậu hũ trở lại chảo, hạ lửa rim 5 phút và trở nhẹ để sốt phủ đều. Tắt bếp khi sốt sánh.'
  ]
};

const aliases = {
  'thit ga': ['ga', 'uc ga'], 'uc ga': ['ga'], 'thit heo': ['heo', 'thit', 'ba chi', 'lon'],
  'thit bo': ['bo'], 'suon heo': ['suon'], 'ca basa': ['ca'], 'ca hoi': ['ca'],
  'ca ro phi': ['ca'], 'ca dieu hong': ['ca'], 'ca nuc': ['ca'], 'ca thu': ['ca'],
  'tom kho': ['tom'], 'com chin': ['com'], 'dau an': ['dau an', 'dau nong', 'dau voi', 'it dau'], 'dau o liu': ['dau olive'],
  'xuong heo': ['xuong'], 'xuong bo': ['xuong'], 'nam dui ga': ['nam'], 'nam huong': ['nam'],
  'nam kim cham': ['nam'], 'bot gao': ['bot'], 'bot nang': ['bot'], 'hanh la': ['hanh la'],
  'hanh tim': ['hanh tim'], 'xa lach': ['rau'], 'rau mui': ['rau mui'], 'nuoc mam': ['nuoc mam'],
  'nuoc tuong': ['nuoc tuong'], 'dau phung': ['dau phung'], 'dau ha lan': ['dau ha lan'],
  'thit cua': ['cua'], 'cua dong': ['cua'], 'tom': ['tom'], 'muc': ['muc'], 'ngheu': ['ngheu'],
  'mi dong': ['mien'], 'mien dong': ['mien'], 'banh pho': ['pho'], 'bun tuoi': ['bun'],
  'mi quang': ['mi quang'], 'mi trung': ['mi'], 'com chay': ['com'], 'gao': ['gao'],
  'tieu': ['tieu'], 'dua leo': ['dua leo'], 'dua xanh': ['dua'], 'xoai xanh': ['xoai'],
  'xoai chin': ['xoai'], 'ca rot': ['ca rot'], 'bong cai xanh': ['bong cai'],
  'cai thia': ['cai thia'], 'cai xanh': ['cai xanh'], 'rau muong': ['rau muong'],
  'khoai tay': ['khoai tay'], 'khoai mo': ['khoai mo'], 'bi do': ['bi'], 'bi xanh': ['bi xanh'],
  'dau hu': ['dau hu'], 'dau xanh': ['dau xanh'], 'dua': ['dua'], 'chanh day': ['chanh day'],
  'chanh': ['chanh'], 'me': ['me'], 'ngo ngot': ['ngo'], 'ngo non': ['ngo'], 'nam moc nhi': ['moc nhi'],
  'moc nhi': ['moc nhi', 'nam meo'], 'la lot': ['la lot'], 'xa': ['xa'], 'sa': ['sa'],
  'toi': ['toi'], 'giam': ['giam'], 'duong': ['duong'], 'muoi': ['muoi'], 'trung ga': ['trung'],
  'sua tuoi': ['sua'], 'sua chua': ['sua chua'], 'bo sua': ['bo'], 'mat ong': ['mat ong'],
  'ruou vang do': ['ruou vang'], 'nuoc cot dua': ['nuoc cot dua'], 'dau me': ['dau me'],
  'bot mi': ['bot mi'], 'banh mi': ['banh mi'], 'banh trang': ['banh trang'],
  'sôt mayonnaise': ['mayonnaise'], 'sot mayonnaise': ['mayonnaise'], 'ca ngu dong hop': ['ca ngu'],
  'dua hau': ['dua hau']
};

const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd');
function formatQuantity(value) {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}
function ingredientLabel(item, quantity = item.quantity) {
  const unit = String(item.unit || '').trim();
  const space = ['g', 'ml', 'kg', 'l'].includes(unit.toLowerCase()) ? ' ' : ' ';
  return `${formatQuantity(quantity)}${space}${unit} ${item.name.toLocaleLowerCase('vi')}`.trim();
}
function ingredientAliases(item) {
  const name = normalize(item.name);
  const values = [name, ...(aliases[name] || [])];
  if (name.startsWith('nam ')) values.push('nam');
  if (name.startsWith('thit ') && !values.includes('thit')) values.push('thit');
  if (name.startsWith('ca ')) values.push('ca');
  if (name.startsWith('rau ')) values.push('rau');
  return [...new Set(values)].filter(value => value.length >= 2).sort((a, b) => b.length - a.length);
}
function containsAlias(text, alias) {
  const expression = alias.split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return new RegExp(`\\b${expression}\\b`, 'u').test(text);
}
function alreadyQuantified(item, text) {
  const compact = normalize(text).replace(/\s+/g, '');
  const amount = formatQuantity(item.quantity).replace(/\s+/g, '');
  const unit = normalize(item.unit || '').replace(/\s+/g, '');
  return ingredientAliases(item).some(alias => {
    const index = compact.indexOf(alias.replace(/\s+/g, ''));
    return index >= 0 && compact.slice(Math.max(0, index - 48), index).includes(`${amount}${unit}`);
  });
}
function halfQualifier(text, alias) {
  const normalized = normalize(text);
  const phrase = alias.split(/\s+/).join('\\s+');
  return new RegExp(`\\bnua(?:\\s+(?:phan|luong))?\\s+${phrase}\\b`, 'u').test(normalized);
}
function splitInstructions(value) {
  return value.split(/;\s+|(?<=[.!?])\s+(?=[A-ZÀ-Ỵ])/u).map(part => {
    const cleaned = part.trim().replace(/[.!?]+$/u, '');
    return cleaned ? cleaned[0].toLocaleUpperCase('vi') + cleaned.slice(1) : '';
  }).filter(Boolean);
}
function hasExplicitTime(value) {
  return /\d+(?:[.,]\d+)?\s*(?:–|-|đến)?\s*\d*\s*(?:phút|giờ)/iu.test(value);
}
function methodOf(text) {
  const t = normalize(text);
  const methods = [
    ['ap chao', /\bap chao\b/g], ['lam nong', /\blam nong\b/g], ['uop', /\buop\b/g], ['nuong', /\bnuong\b/g], ['hap', /\bhap\b/g],
    ['chien', /\bchien\b/g], ['xao', /\bxao\b/g], ['luoc', /\bluoc\b/g], ['chan', /\bchan\b/g],
    ['ham', /\bham\b/g], ['ninh', /\bninh\b/g], ['kho', /^(?:kho)\b|\bkho (?:nho lua|tieu|tau|ca|thit|ca chua|giam duong)\b/g], ['om', /\bom\b/g],
    ['rim', /\brim\b/g], ['nau', /\bnau\b/g], ['dun', /\bdun\b/g], ['rang', /\brang\b/g],
    ['trang', /^trang\b|\btrang banh\b/g], ['tron', /\btron\b/g], ['pha', /\bpha\b/g]
  ];
  const found = methods.flatMap(([name, regex]) => {
    const match = regex.exec(t);
    return match ? [{ name, index: match.index }] : [];
  }).sort((a, b) => a.index - b.index);
  return found[0]?.name || '';
}
function estimatedTime(text, recipe, ingredients) {
  const method = methodOf(text);
  const all = normalize(`${recipe.name} ${ingredients.map(i => i.name).join(' ')}`);
  if (method === 'lam nong') return 'Làm nóng chảo/dầu khoảng 1 phút ở lửa vừa; dừng nếu dầu bắt đầu bốc khói.';
  if (method === 'uop') return 'Ướp khoảng 5–10 phút cho lát mỏng; nếu chờ lâu hơn, đậy kín và giữ lạnh.';
  if (method === 'nuong') {
    if (/\b(ca hoi|ca thu|ca ro phi|ca basa)\b/.test(all)) return 'Nướng khoảng 15–20 phút ở 190°C, kiểm tra cá chín ở giữa.';
    if (/\b(ga|vit)\b/.test(all)) return 'Nướng khoảng 25–30 phút ở 180°C; kiểm tra phần dày nhất đã chín.';
    return 'Nướng khoảng 20–25 phút ở 180–190°C, trở giữa chừng và kiểm tra độ chín.';
  }
  if (method === 'hap') {
    if (/\b(ga|vit)\b/.test(all)) return 'Hấp khoảng 25–30 phút; phần dày nhất của gia cầm cần đạt 74°C.';
    if (/\b(ca hoi|ca thu|ca ro phi|ca basa|ca dieu hong)\b/.test(all)) return 'Hấp khoảng 12–15 phút, đến khi thịt cá đục và tách thớ dễ dàng.';
    if (/\b(tom|muc|ngheu|cua)\b/.test(all)) return 'Hấp khoảng 5–8 phút; tôm/mực chuyển đục, nghêu mở miệng thì lấy ra.';
    return 'Hấp khoảng 8–12 phút, kiểm tra phần dày nhất đã chín và rau vừa mềm.';
  }
  if (method === 'chien' || method === 'ap chao') {
    if (/\b(ga|vit)\b/.test(all)) return 'Chiên khoảng 8–10 phút, trở đều; phần dày nhất của gia cầm cần đạt 74°C.';
    if (/\b(ca hoi|ca thu|ca ro phi|ca basa|ca dieu hong|ca nuc)\b/.test(all)) return 'Áp chảo khoảng 4–5 phút mỗi mặt tùy độ dày, đến khi cá chín đục và tách thớ.';
    if (/\b(tom|muc)\b/.test(all)) return 'Chiên khoảng 2–3 phút mỗi mặt, đến khi hải sản chuyển đục và vừa chín.';
    if (/\b(trung)\b/.test(all)) return 'Chiên khoảng 2–3 phút mỗi mặt ở lửa vừa đến khi trứng chín.';
    return 'Chiên khoảng 3–5 phút mỗi mặt ở lửa vừa đến khi vàng đều; để ráo dầu.';
  }
  if (method === 'xao') {
    if (/\b(bo)\b/.test(all)) return 'Xào khoảng 2–4 phút ở lửa lớn, đảo nhanh để thịt chín tới mà không dai.';
    if (/\b(tom|muc)\b/.test(all)) return 'Xào khoảng 2–4 phút đến khi hải sản chuyển đục; tránh xào lâu làm dai.';
    if (/\b(ga|vit)\b/.test(all)) return 'Xào khoảng 6–8 phút, đảo đều đến khi thịt chín; gia cầm cần đạt 74°C ở giữa.';
    return 'Xào khoảng 4–6 phút ở lửa vừa, đảo đều đến khi rau vừa chín.';
  }
  if (method === 'luoc' || method === 'chan') {
    if (/\b(trung)\b/.test(all)) return 'Luộc trứng 8–10 phút sau khi nước sôi để lòng đỏ chín.';
    if (/\b(ga|vit)\b/.test(all)) return 'Luộc khoảng 15–20 phút tùy kích thước miếng; gia cầm cần đạt 74°C ở phần dày nhất.';
    if (/\b(ca hoi|ca thu|ca ro phi|ca basa|ca dieu hong|ca nuc)\b/.test(all)) return 'Luộc nhẹ khoảng 8–10 phút đến khi cá đục và tách thớ.';
    return 'Chần khoảng 2–4 phút trong nước sôi rồi vớt ra ngay để giữ độ giòn.';
  }
  if (method === 'ham' || method === 'ninh') return /\b(bo)\b/.test(all) ? 'Hầm nhỏ lửa khoảng 60–75 phút, thử thịt bằng nĩa; thêm nước nóng nếu cạn.' : 'Hầm nhỏ lửa khoảng 35–45 phút đến khi nguyên liệu mềm.';
  if (method === 'kho' || method === 'om' || method === 'rim') return 'Kho/rim nhỏ lửa khoảng 20–30 phút, trở nhẹ giữa chừng và dừng khi nước sốt sánh.';
  if (method === 'nau' || method === 'dun') {
    if (/\b(gao|com)\b/.test(all)) return 'Nấu khoảng 15–20 phút hoặc theo chế độ của nồi cơm; để cơm nghỉ thêm 5 phút rồi xới tơi.';
    if (/chao/.test(normalize(recipe.name))) return 'Nấu nhỏ lửa khoảng 30–40 phút, khuấy đáy nồi định kỳ đến khi hạt gạo nở nhừ.';
    return 'Nấu khoảng 5–10 phút sau khi sôi, kiểm tra nguyên liệu mềm vừa và không để nước cạn.';
  }
  if (method === 'tron') return 'Trộn đều khoảng 1–2 phút rồi chuyển sang bước hấp/nấu tiếp theo.';
  if (method === 'pha') return 'Pha khoảng 1–2 phút, nếm lại rồi dùng kèm món.';
  if (method === 'rang') return 'Rang khoảng 3–5 phút ở lửa vừa, đảo đều đến khi dậy mùi thơm.';
  return '';
}

function safetyNote(text, ingredients, recipe) {
  if (!['ap chao', 'chien', 'xao', 'luoc', 'chan', 'nuong', 'hap', 'kho', 'om', 'rim', 'ham', 'ninh', 'nau', 'dun'].includes(methodOf(text))) return '';
  if (/\b(?:cần\s+)?(?:đạt|chạm|đến)\s*\d{2,3}\s*°?c\b/iu.test(text)) return '';
  const t = normalize(text).replace(/\bnuoc luoc (ga|vit)\b/g, '');
  const all = normalize(`${recipe.name} ${ingredients.map(i => i.name).join(' ')}`);
  if (/\b(ga|vit)\b/.test(t) && /\b(ga|vit)\b/.test(all)) return ' An toàn thực phẩm: kiểm tra phần dày nhất đạt 74°C bằng nhiệt kế.';
  if (/\b(tom|muc|ngheu|hen|so|cua)\b/.test(t) && /\b(tom|muc|ngheu|hen|so|cua)\b/.test(all)) return ' Hải sản cần chín đục hoàn toàn; bỏ nghêu/sò không mở miệng sau khi nấu.';
  if (/\bca\b/.test(t) && /\b(ca hoi|ca thu|ca ro phi|ca basa|ca dieu hong|ca nuc)\b/.test(all)) return ' Cá chín khi đạt 63°C hoặc thịt đục và tách thớ dễ dàng.';
  if (/\b(thit|suon)\b/.test(t) && /\b(thit heo|suon heo)\b/.test(all)) {
    return /bam|xay|nem ran|nh oi/.test(`${t} ${normalize(recipe.name)}`)
      ? ' Thịt bằm cần chín hoàn toàn ở giữa (71°C nếu có nhiệt kế).'
      : ' Với miếng thịt nguyên, kiểm tra đạt 63°C rồi để nghỉ ít nhất 3 phút.';
  }
  if (/\b(bo|thit bo)\b/.test(t) && /\bthit bo\b/.test(all)) return ' Với miếng bò nguyên, kiểm tra đạt 63°C rồi để nghỉ ít nhất 3 phút.';
  return '';
}

function buildSteps(recipe, ingredients) {
  const source = shortRecipeSteps[recipe.recipe_id] || sourceRecipes.find(item => item.recipe_id === recipe.recipe_id)?.steps;
  assert(source?.length, `Thiếu hướng dẫn nguồn cho món ${recipe.recipe_id}`);
  const rawSteps = shortRecipeSteps[recipe.recipe_id] ? source : source.flatMap(splitInstructions);
  const assigned = new Set();
  const usedHalf = new Set();
  const remaining = new Map(ingredients.map(item => [item.ingredient_id, Number(item.quantity)]));
  let addedSafety = false;
  return rawSteps.map(raw => {
    let text = raw.trim();
    if (!/[.!?]$/u.test(text)) text += '.';
    const amounts = [];
    for (const item of ingredients) {
      if (!ingredientAliases(item).some(alias => containsAlias(normalize(text), alias))) continue;
      if (alreadyQuantified(item, text)) {
        assigned.add(item.ingredient_id);
        remaining.set(item.ingredient_id, 0);
        continue;
      }
      const left = remaining.get(item.ingredient_id) || 0;
      if (!left) continue;
      const half = halfQualifier(text, ingredientAliases(item)[0]) && !usedHalf.has(item.ingredient_id);
      const useNow = half ? Number((left / 2).toFixed(2)) : left;
      const label = ingredientLabel(item, useNow);
      amounts.push(half ? `${label} (nửa lượng)` : label);
      remaining.set(item.ingredient_id, Number((left - useNow).toFixed(2)));
      if (half) usedHalf.add(item.ingredient_id);
      else assigned.add(item.ingredient_id);
    }
    if (amounts.length) text += ` Lượng dùng: ${amounts.join('; ')}.`;
    const duration = hasExplicitTime(text) ? '' : estimatedTime(text, recipe, ingredients);
    if (duration) text += ` ${duration}`;
    if (!addedSafety) {
      const safety = safetyNote(text, ingredients, recipe);
      if (safety) { text += safety; addedSafety = true; }
      else if (methodOf(text) && /\b\d{2,3}\s*°?c\b/iu.test(text)) addedSafety = true;
    }
    return text.trim();
  }).map((text, index, rows) => {
    const missing = index === 0 ? ingredients.filter(item => !assigned.has(item.ingredient_id)) : [];
    if (missing.length) {
      missing.forEach(item => assigned.add(item.ingredient_id));
      const lastIndex = rows.length - 1;
      if (index === lastIndex) text += ` Dùng kèm/hoàn tất món: ${missing.map(item => ingredientLabel(item)).join('; ')}.`;
      else rows[lastIndex] += ` Dùng kèm/hoàn tất món: ${missing.map(item => ingredientLabel(item)).join('; ')}.`;
    }
    return text;
  });
}

async function main() {
  const applying = process.argv.includes('--apply');
  const conn = await db.getConnection();
  try {
    const [recipes] = await conn.query('SELECT recipe_id,name FROM recipes WHERE recipe_id BETWEEN 9101 AND 9300 ORDER BY recipe_id');
    assert.equal(recipes.length, 108, 'CSDL phải có đủ 108 công thức trong dải ID 9101–9300.');
    const [ingredientRows] = await conn.query(`SELECT ri.recipe_id,ri.ingredient_id,i.name,ri.quantity,ri.unit FROM recipe_ingredients ri JOIN ingredients i ON i.ingredient_id=ri.ingredient_id WHERE ri.recipe_id BETWEEN 9101 AND 9300 ORDER BY ri.recipe_id,ri.recipe_ingredient_id`);
    const [oldSteps] = await conn.query('SELECT * FROM recipe_steps WHERE recipe_id BETWEEN 9101 AND 9300 ORDER BY recipe_id,step_number');
    const ingredientsByRecipe = new Map();
    for (const item of ingredientRows) {
      if (!ingredientsByRecipe.has(Number(item.recipe_id))) ingredientsByRecipe.set(Number(item.recipe_id), []);
      ingredientsByRecipe.get(Number(item.recipe_id)).push(item);
    }
    const stepsByRecipe = new Map();
    for (const step of oldSteps) {
      if (!stepsByRecipe.has(Number(step.recipe_id))) stepsByRecipe.set(Number(step.recipe_id), []);
      stepsByRecipe.get(Number(step.recipe_id)).push(step);
    }
    const plans = recipes.map(recipe => {
      const id = Number(recipe.recipe_id);
      const ingredients = [...(ingredientsByRecipe.get(id) || [])];
      if (id === 9101) {
        for (const [name, quantity, unit] of [['Tiêu', 5, 'g'], ['Nước tương', 15, 'ml'], ['Dầu ô liu', 7.5, 'ml']]) {
          const found = ingredients.find(item => normalize(item.name) === normalize(name));
          if (!found) {
            const ingredient = { name, quantity, unit, ingredient_id: `new:${id}:${name}` };
            ingredients.push(ingredient);
          } else if (!ingredients.some(item => item.recipe_id === id && item.name === name)) {
            ingredients.push({ ...found, quantity, unit, ingredient_id: `${found.ingredient_id}:recipe-${id}` });
          }
        }
      }
      const generated = buildSteps(recipe, ingredients);
      const existing = stepsByRecipe.get(id) || [];
      assert(existing.length >= 2, `Thiếu bước hiện tại của món ${id}`);
      return { recipe, ingredients, existing, generated };
    });
    const newCount = plans.reduce((sum, plan) => sum + plan.generated.length, 0);
    const preview = plans.filter(plan => [9101, 9201, 9202, 9293].includes(Number(plan.recipe.recipe_id))).map(plan => ({ recipe_id: plan.recipe.recipe_id, name: plan.recipe.name, steps: plan.generated }));
    if (!applying) {
      console.log(JSON.stringify({ mode: 'DRY_RUN', recipes: plans.length, oldSteps: oldSteps.length, newSteps: newCount, addIngredientsForChicken: plans.find(plan => Number(plan.recipe.recipe_id) === 9101).ingredients.map(item => `${formatQuantity(item.quantity)} ${item.unit} ${item.name}`), preview }, null, 2));
      return;
    }

    const ingredientLookup = new Map();
    const [neededIngredients] = await conn.query("SELECT ingredient_id,name FROM ingredients WHERE name IN ('Tiêu','Nước tương','Dầu ô liu')");
    neededIngredients.forEach(item => ingredientLookup.set(normalize(item.name), item.ingredient_id));
    for (const name of ['Tiêu', 'Nước tương', 'Dầu ô liu']) assert(ingredientLookup.has(normalize(name)), `Thiếu ingredient catalog: ${name}`);

    const [chickenLinks] = await conn.query('SELECT * FROM recipe_ingredients WHERE recipe_id=9101 ORDER BY recipe_ingredient_id');
    const backupDir = path.join(__dirname, '../backups');
    await fs.mkdir(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `recipe-step-measures-before-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`);
    await fs.writeFile(backupPath, `${JSON.stringify({ steps: oldSteps, recipe_ingredients_9101: chickenLinks }, null, 2)}\n`, { mode: 0o600 });

    await conn.beginTransaction();
    try {
      await conn.query('UPDATE recipe_steps SET step_number = step_id + 1000000 WHERE recipe_id BETWEEN 9101 AND 9300');
      for (const { recipe, existing, generated } of plans) {
        const id = Number(recipe.recipe_id);
        for (const obsolete of existing.slice(generated.length)) await conn.query('DELETE FROM recipe_steps WHERE step_id=?', [obsolete.step_id]);
        for (let index = 0; index < generated.length; index++) {
          const instruction = generated[index].slice(0, 5000);
          if (existing[index]) await conn.query('UPDATE recipe_steps SET step_number=?,instruction=? WHERE step_id=?', [index + 1, instruction, existing[index].step_id]);
          else await conn.query('INSERT INTO recipe_steps(recipe_id,step_number,instruction) VALUES(?,?,?)', [id, index + 1, instruction]);
        }
      }
      const chicken = plans.find(plan => Number(plan.recipe.recipe_id) === 9101);
      for (const [name, quantity, unit] of [['Tiêu', 5, 'g'], ['Nước tương', 15, 'ml'], ['Dầu ô liu', 7.5, 'ml']]) {
        const ingredientId = ingredientLookup.get(normalize(name));
        const present = chickenLinks.some(item => Number(item.ingredient_id) === Number(ingredientId));
        if (!present) await conn.query('INSERT INTO recipe_ingredients(recipe_id,ingredient_id,quantity,unit,is_optional,note) VALUES(?,?,?,?,0,?)', [9101, ingredientId, quantity, unit, name === 'Nước tương' ? 'Dùng loại ít muối.' : null]);
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    }
    const [[stats]] = await conn.query(`SELECT COUNT(*) AS steps,COUNT(DISTINCT recipe_id) AS recipes,MIN(CHAR_LENGTH(instruction)) AS shortest FROM recipe_steps WHERE recipe_id BETWEEN 9101 AND 9300`);
    assert.equal(Number(stats.recipes), 108);
    console.log(JSON.stringify({ mode: 'APPLIED', backup: backupPath, ...stats }));
  } finally {
    conn.release();
    await db.end();
  }
}

main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
