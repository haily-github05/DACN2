// Làm rõ các bước nấu hiện có, giữ nguyên nguyên liệu và thời lượng món.
// Mặc định chỉ xem trước; thêm --apply để ghi vào CSDL.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const db = require('../src/config/db');
const { recipes } = require('../data/recipes-9201-9300.json');

const shortRecipeSteps = {
  9101: [
    'Thấm ức gà cho ráo rồi thái miếng dày vừa ăn. Rửa tay và thớt sau khi sơ chế thịt sống.',
    'Ướp gà với tiêu đen và tỏi băm, trộn để các mặt được phủ đều. Nếu chưa chế biến ngay, đậy kín và bảo quản trong ngăn mát.',
    'Làm nóng chảo với ít dầu, áp chảo gà lửa vừa và trở đều đến khi mặt ngoài vàng, phần giữa chín hoàn toàn.',
    'Thêm phần nước sốt, hạ lửa và đảo để sốt áo đều miếng gà. Nếm lại, đun đến khi sốt hơi sánh rồi dọn nóng.'
  ],
  9102: [
    'Gọt cà rốt, thái hạt lựu nhỏ và đều để nhanh chín. Chuẩn bị sẵn các loại rau củ khác của món.',
    'Đập trứng vào tô, đánh đến khi lòng trắng và lòng đỏ hòa quyện; trộn rau củ vào trứng và nêm nhẹ.',
    'Làm nóng chảo chống dính ở lửa nhỏ, phết một lớp dầu mỏng rồi đổ trứng thành lớp vừa phải.',
    'Khi mặt trứng se nhưng còn hơi ẩm, cuộn từ mép chảo vào giữa. Áp thêm các mặt cho trứng chín hẳn, lấy ra và cắt khoanh.'
  ],
  9103: [
    'Nhặt bỏ lá dập, rửa rau củ dưới vòi nước sạch rồi để thật ráo để nước không làm loãng phần trộn.',
    'Cắt cà chua và dưa leo thành miếng vừa ăn, giữ kích thước tương đối đồng đều để dễ trộn và gắp.',
    'Cho rau củ vào tô lớn, trộn nhẹ tay để không làm nát lá. Nếu rau còn ướt, thấm hoặc để ráo trước khi trộn.',
    'Xếp rau, cà chua và dưa leo ra đĩa; dùng ngay khi rau còn giòn.'
  ],
  9104: [
    'Thái thịt bò ngang thớ thành lát mỏng đều để thịt nhanh chín và không bị dai.',
    'Trộn bò với gia vị theo công thức, để thấm khoảng 10 phút. Sơ chế bông cải thành nhánh nhỏ, rửa sạch.',
    'Chần bông cải trong nước sôi đến khi vừa chuyển xanh và hơi mềm, vớt ra để ráo; không chần quá lâu để giữ độ giòn.',
    'Làm nóng chảo ở lửa lớn, cho bò vào xào nhanh thành một lớp. Khi thịt vừa đổi màu, thêm bông cải và đảo đến khi bò chín, rau nóng đều.'
  ],
  9105: [
    'Gọt vỏ bí đỏ, bỏ hạt và phần xơ, rửa sạch rồi cắt miếng đều để bí chín cùng lúc.',
    'Làm nóng nồi với ít dầu, cho thịt bằm vào đảo tơi; xào đến khi thịt đổi màu và không còn phần sống.',
    'Thêm nước theo công thức, đun sôi rồi hớt bọt nếu có. Cho bí đỏ vào nồi và hạ lửa vừa.',
    'Nấu đến khi bí mềm nhưng chưa nát; kiểm tra phần miếng bí dày nhất bằng đầu đũa. Múc canh ra bát và dùng khi còn nóng.'
  ],
  9106: [
    'Đánh trứng trong tô đến khi lòng trắng và lòng đỏ hòa đều. Gọt cà rốt, thái hạt lựu nhỏ để nhanh chín.',
    'Làm nóng chảo với một ít dầu, đổ trứng vào đảo nhẹ đến khi trứng vừa đông lại; không để trứng khô hoặc cháy.',
    'Cho cơm đã để nguội vào chảo, dùng vá tách các phần vón rồi đảo để hạt cơm tơi và nóng đều.',
    'Thêm cà rốt và gia vị theo công thức, tiếp tục đảo đến khi cà rốt chín và cơm nóng bốc hơi. Nếm lại trước khi tắt bếp.'
  ],
  9107: [
    'Dùng khăn giấy sạch thấm khô hai mặt cá hồi để cá áp chảo vàng thay vì bị hấp hơi trong chảo.',
    'Ướp cá với muối và gia vị theo công thức, xoa nhẹ cho phủ đều. Chuẩn bị bông cải xanh ăn kèm trong lúc cá thấm gia vị.',
    'Làm nóng chảo và dầu ở lửa vừa. Đặt cá xuống chảo, để yên cho mặt dưới se vàng rồi mới lật để tránh làm vỡ miếng cá.',
    'Áp chảo mặt còn lại đến khi phần giữa vừa chín và cá tách thớ khi ấn nhẹ. Gắp ra nghỉ 1–2 phút rồi dùng nóng.'
  ],
  9108: [
    'Cắt đậu hũ thành miếng vừa ăn, thấm nhẹ cho ráo. Rửa cà chua và cắt múi hoặc hạt lựu.',
    'Làm nóng chảo với dầu, chiên đậu ở lửa vừa và trở các mặt đến khi vàng nhẹ. Gắp đậu ra để riêng.',
    'Dùng phần dầu còn lại, xào cà chua đến khi mềm và tiết nước; dằm nhẹ để tạo sốt, thêm gia vị theo công thức.',
    'Cho đậu trở lại chảo, đảo nhẹ để sốt phủ đều. Hạ lửa rim vài phút cho thấm, nếm lại rồi tắt bếp.'
  ]
};

function splitSourceStep(text) {
  return text
    .split(/;\s+|(?<=[.!?])\s+(?=[A-ZÀ-Ỵ])/u)
    .map(part => {
      const cleaned = part.trim().replace(/[.!?]+$/u, '');
      return cleaned ? cleaned[0].toLocaleUpperCase('vi') + cleaned.slice(1) : '';
    })
    .filter(Boolean);
}

function addCookingDetail(text) {
  const t = text.toLocaleLowerCase('vi');
  if (/^ướp/u.test(t)) return `${text}. Trộn kỹ để gia vị phủ đều; giữ đúng thời gian ướp đã nêu và bảo quản lạnh nếu phải chờ.`;
  if (/^nướng/u.test(t)) return `${text}. Làm nóng lò trước và xếp nguyên liệu thành một lớp; kiểm tra phần dày nhất đã chín trước khi lấy ra.`;
  if (/^hấp/u.test(t)) return `${text}. Chỉ bắt đầu tính thời gian khi hơi nước đã lên đều; giữ nắp kín và kiểm tra độ chín ở phần dày nhất.`;
  if (/^chiên/u.test(t)) return `${text}. Làm nóng dầu ở lửa vừa, chiên từng lượt để chảo không quá đầy; trở khi mặt dưới đã se vàng rồi để ráo dầu.`;
  if (/^xào/u.test(t)) return `${text}. Làm nóng chảo trước, cho nguyên liệu vào theo thứ tự trong công thức và đảo đều để chín tới mà không bị khô.`;
  if (/^(luộc|chần)/u.test(t)) return `${text}. Cho nguyên liệu vào khi nước sôi, giữ mức sôi vừa và kiểm tra độ chín trước khi vớt; để ráo trước bước tiếp theo.`;
  if (/^(hầm|kho|om|rim)/u.test(t)) return `${text}. Khi nồi sôi, hạ lửa nhỏ và đậy hé nắp; kiểm tra nước không cạn, trở nguyên liệu nhẹ nhàng để thấm đều.`;
  if (/^(nấu|đun|ninh)/u.test(t)) return `${text}. Khuấy hoặc hớt bọt khi cần, giữ lửa vừa để không trào; kiểm tra độ mềm trước khi tắt bếp.`;
  if (/^(trộn|pha)/u.test(t)) return `${text}. Cho phần gia vị lỏng từ từ, trộn nhẹ và nếm lại để điều chỉnh trước khi dùng.`;
  if (/\bhấp\b/u.test(t)) return `${text}. Chỉ bắt đầu tính thời gian khi hơi nước đã lên đều; giữ nắp kín và kiểm tra thực phẩm đã chín trước khi lấy ra.`;
  if (/\brang\b/u.test(t)) return `${text}. Rang ở lửa vừa và đảo liên tục để nguyên liệu chín đều, dừng khi dậy mùi thơm và chưa bị sậm màu.`;
  if (/^(ăn cùng|dọn cùng|dùng ngay|bày ra|dọn nóng|dọn ra)/u.test(t)) return `${text}. Sắp xếp món ra đĩa hoặc tô sạch và dùng ngay để giữ kết cấu, nhiệt độ phù hợp.`;
  if (/^cho .*\btrộn\b/u.test(t)) return `${text}. Trộn nhẹ tay để các phần phân bố đều mà không làm nát nguyên liệu mềm.`;
  if (/^(thái|cắt|băm|gọt|rửa|ngâm|bóc|làm sạch|đánh|bào|nhặt|vớt|thấm|xếp)/u.test(t)) return `${text}. Dùng dụng cụ sạch, giữ các miếng có kích thước gần bằng nhau và để riêng từng nhóm nguyên liệu.`;
  if (/^(thêm|cho vào|rót|đổ)/u.test(t)) return `${text}. Thêm từ từ và đảo nhẹ để nguyên liệu hòa đều; tiếp tục đun đến khi phần vừa thêm nóng hoặc chín theo món.`;
  return `${text}. Hoàn tất theo đúng thứ tự công thức và kiểm tra các phần đã được phân bố đều trước khi dùng.`;
}

function detailedStepsFor(row) {
  if (shortRecipeSteps[row.recipe_id]) return shortRecipeSteps[row.recipe_id];
  const source = recipes.find(r => r.recipe_id === row.recipe_id);
  assert(source, `Thiếu dữ liệu công thức ${row.recipe_id}`);
  return source.steps.flatMap(splitSourceStep).map(addCookingDetail);
}

async function main() {
  const applying = process.argv.includes('--apply');
  const conn = await db.getConnection();
  try {
    const [recipeRows] = await conn.query('SELECT recipe_id,name FROM recipes WHERE recipe_id BETWEEN 9101 AND 9300 ORDER BY recipe_id');
    assert.equal(recipeRows.length, 108, 'Danh sách công thức trong CSDL không khớp dự kiến (9101–9108, 9201–9300)');
    const [oldSteps] = await conn.query('SELECT * FROM recipe_steps WHERE recipe_id BETWEEN 9101 AND 9300 ORDER BY recipe_id,step_number');
    const byRecipe = new Map();
    for (const step of oldSteps) {
      if (!byRecipe.has(step.recipe_id)) byRecipe.set(step.recipe_id, []);
      byRecipe.get(step.recipe_id).push(step);
    }
    const plans = recipeRows.map(recipe => {
      const existing = byRecipe.get(recipe.recipe_id) || [];
      const generated = detailedStepsFor(recipe);
      assert(existing.length >= 2, `Thiếu bước nguồn của món ${recipe.recipe_id}`);
      return { recipe, existing, generated };
    });
    const newCount = plans.reduce((sum, plan) => sum + plan.generated.length, 0);
    const preview = plans.filter(({ recipe }) => [9101, 9201, 9288, 9300].includes(recipe.recipe_id)).map(({ recipe, generated }) => ({ recipe_id: recipe.recipe_id, name: recipe.name, steps: generated }));
    if (!applying) {
      console.log(JSON.stringify({ mode: 'DRY_RUN', recipes: plans.length, oldSteps: oldSteps.length, newSteps: newCount, preview }, null, 2));
      return;
    }

    const backupDir = path.join(__dirname, '../backups');
    await fs.mkdir(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `recipe-steps-before-enrichment-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`);
    await fs.writeFile(backupPath, `${JSON.stringify(oldSteps, null, 2)}\n`, { mode: 0o600 });

    await conn.beginTransaction();
    try {
      // Tạm chuyển số thứ tự để không đụng khóa unique (recipe_id, step_number).
      await conn.query('UPDATE recipe_steps SET step_number = step_id + 1000000 WHERE recipe_id BETWEEN 9101 AND 9300');
      for (const { recipe, existing, generated } of plans) {
        for (const obsolete of existing.slice(generated.length)) {
          await conn.query('DELETE FROM recipe_steps WHERE step_id=?', [obsolete.step_id]);
        }
        for (let index = 0; index < generated.length; index++) {
          const original = existing[index];
          const instruction = generated[index].slice(0, 5000);
          if (original) {
            await conn.query('UPDATE recipe_steps SET step_number=?,instruction=? WHERE step_id=?', [index + 1, instruction, original.step_id]);
          } else {
            await conn.query('INSERT INTO recipe_steps (recipe_id,step_number,instruction) VALUES (?,?,?)', [recipe.recipe_id, index + 1, instruction]);
          }
        }
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    }

    const [check] = await conn.query(`SELECT COUNT(*) AS total, COUNT(DISTINCT recipe_id) AS recipes, MIN(CHAR_LENGTH(instruction)) AS shortest FROM recipe_steps WHERE recipe_id BETWEEN 9101 AND 9300`);
    assert.equal(Number(check[0].recipes), 108);
    console.log(JSON.stringify({ mode: 'APPLIED', backup: backupPath, ...check[0], recipes: plans.length }));
  } finally {
    conn.release();
    await db.end();
  }
}

main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
