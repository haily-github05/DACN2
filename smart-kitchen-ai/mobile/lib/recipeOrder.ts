// Chức năng: Sắp xếp danh sách món A–Z theo tiếng Việt, giữ nguyên dữ liệu đầu vào.
const vietnameseNames = new Intl.Collator("vi", { numeric: true });
export function sortRecipesByName<T>(
  items: readonly T[],
  name: (item: T) => string,
): T[] {
  return [...items].sort((a, b) =>
    vietnameseNames.compare(name(a).trim(), name(b).trim()),
  );
}

// Xếp riêng thẻ gợi ý, giữ nguyên thứ tự danh sách công thức bên dưới.
export function rankFeatured<T extends { match: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => b.match - a.match);
}

export function nextFeaturedIndex(index: number, count: number) {
  return count > 1 ? (index + 1) % count : 0;
}
