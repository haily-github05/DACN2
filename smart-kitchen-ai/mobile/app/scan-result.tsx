import { vietnamToday, isoDay, parseCalendarDate } from "../lib/calendar";
import DateField from "../components/DateField";
import AsyncStorage from "@react-native-async-storage/async-storage";
import RequireLogin from "../components/RequireLogin";
// Trang: Kết quả nhận diện — chỉnh sửa, xác nhận và lưu nguyên liệu vào kho.
import { normalizeDetections } from "../lib/scanApi";
import { kitchenRequest } from "../lib/kitchenApi";
import React, { useEffect, useRef, useState } from "react";
import AppHeader from "../components/AppHeader";
import BottomNav from "../components/BottomNav";
import FoodImage from "../components/FoodImage";
import { CatalogIngredient, getIngredientCatalog } from "../lib/ingredients";
import { normalizeSearch } from "../lib/search";
import {
  View,
  Text,
  Image,
  TextInput,
  ScrollView,
  Pressable,
  StyleSheet,
  Alert,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";

import {
  ArrowLeft,
  Pencil,
  Plus,
  Check,
  Trash2,
  MapPin,
  Minus,
  X,
} from "lucide-react-native";

const C = {
  orange: "#A23A00",
  cream: "#FFF8F6",
  peach: "#FEF1EB",
  white: "#FFFFFF",
  dark: "#201A17",
  muted: "#735A51",
  border: "#EED9CF",
  green: "#39845A",
};

type Ingredient = {
  id: string;
  ingredientId?: string;
  name: string;
  image?: string;
  cropImage?: string;
  quantity: string;
  unit: string;
  confidence: number | null;
  suggested?: boolean;
  selected: boolean;
  category: string;
  location: string;
  purchaseDate: string;
  expiryDate: string;
  note: string;
};

const categories = ["Rau củ", "Thịt cá", "Sữa & trứng", "Ngũ cốc", "Khác"];
const locations = ["Ngăn mát", "Ngăn đông", "Bên ngoài"];
function normalizedName(name: string) {
  return name
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function suggestStorage(name: string) {
  const normalized = normalizedName(name);
  const includesAny = (words: string[]) => words.some((word) => normalized.includes(word));
  let category = "Rau củ";
  let location = "Ngăn mát";
  let shelfLifeDays = 7;

  const fishName = /^ca(\s|$)/.test(normalized) && !/^(ca chua|ca tim|ca rot)$/.test(normalized);
  const poultryName = /(^| )uc ga( |$)|(^| )ga tuoi( |$)/.test(normalized);
  const beefName = /(^| )bo( |$)/.test(normalized);
  if (includesAny([
    "thit", "heo", "lon", "tom", "muc", "hai san", "xuc xich",
    "cua", "ghe", "ngheu", "hen", "hau", "bach tuoc", "hai san co vo",
  ]) || fishName || poultryName || beefName) {
    category = "Thịt cá";
    shelfLifeDays = 2;
  } else if (includesAny(["sua", "trung", "pho mai", "sua chua", "yogurt", "bo sua"])) {
    category = "Sữa & trứng";
    shelfLifeDays = normalized.includes("trung") ? 14 : 7;
  } else if (includesAny(["gao", "bot", "mi ", "bun", "pho ", "ngu coc", "yen mach", "dau xanh", "dau nanh"])) {
    category = "Ngũ cốc";
    location = "Bên ngoài";
    shelfLifeDays = 30;
  } else if (!name.trim()) {
    category = "Khác";
  }

  const now = vietnamToday();
  const purchaseDate = isoDay(now.getFullYear(), now.getMonth(), now.getDate());
  const expiry = new Date(now.getFullYear(), now.getMonth(), now.getDate() + shelfLifeDays);
  return {
    category,
    location,
    purchaseDate,
    expiryDate: isoDay(expiry.getFullYear(), expiry.getMonth(), expiry.getDate()),
    note: "",
  };
}

function displayDate(value: string) {
  const date = parseCalendarDate(value);
  return date ? `${String(date.day).padStart(2, "0")}/${String(date.month + 1).padStart(2, "0")}/${date.year}` : "Chưa chọn";
}

function daysBetween(start: string, end: string) {
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  if (!first || !last) return null;
  const startUtc = Date.UTC(first.year, first.month, first.day);
  const endUtc = Date.UTC(last.year, last.month, last.day);
  return Math.round((endUtc - startUtc) / 86400000);
}

function findCatalogIngredient(name: string, catalog: CatalogIngredient[]) {
  const target = normalizeSearch(name);
  if (!target) return undefined;
  const exact = catalog.find((item) => normalizeSearch(item.name) === target);
  if (exact) return exact;

  // Hỗ trợ tên AI có thêm mô tả như màu sắc/giống; chọn mục khớp dài nhất.
  const partial = catalog
    .filter((item) => {
      const candidate = normalizeSearch(item.name);
      return candidate.length >= 5 && target.startsWith(`${candidate} `);
    })
    .sort((a, b) => normalizeSearch(b.name).length - normalizeSearch(a.name).length)[0];
  return partial;
}

function estimatedUnitQuantity(name: string, detectedCount: number, unit: string) {
  const normalized = normalizeSearch(name);
  const normalizedUnit = normalizeSearch(unit);
  if (normalizedUnit === "g" || normalizedUnit === "gram") {
    const grams = normalized.includes("bong cai") || normalized.includes("broccoli") ? 300
      : normalized.includes("nam") || normalized.includes("mushroom") ? 100
        : normalized.includes("uc ga") || normalized.includes("thit") || normalized.includes("ca ") ? 200
          : normalized.includes("gao") || normalized.includes("rice") ? 100
            : 150;
    return String(detectedCount * grams);
  }
  if (normalizedUnit === "kg") return String(Number((detectedCount * 0.2).toFixed(1)));
  if (normalizedUnit === "ml" || normalizedUnit === "l") return String(detectedCount * (normalizedUnit === "l" ? 0.25 : 100));
  return String(detectedCount);
}

function fallbackUnit(name: string) {
  const normalized = normalizeSearch(name);
  if (normalized.includes("trung") || normalized === "cam" || normalized.includes("dua leo") || normalized.includes("tao") || normalized.includes("chuoi")) return "quả";
  if (normalized.includes("sua") && !normalized.includes("sua chua")) return "ml";
  return "g";
}

function suggestedUnit(name: string, catalogUnit?: string) {
  const normalized = normalizeSearch(name);
  // Đồ đếm theo từng quả giữ đơn vị quả dù catalog quản lý khối lượng theo gram.
  if (["ot chuong", "bell pepper", "trung", "cam", "dua leo", "cucumber", "tao", "chuoi"].some((term) => normalized.includes(term))) return "quả";
  return catalogUnit?.trim() || fallbackUnit(name);
}

// Chuyển JSON model thành danh sách có thể chỉnh sửa; confidence model là 0..1.
function parseDetections(raw: string | string[] | undefined, photoUri?: string): Ingredient[] {
  try {
    const parsed = JSON.parse((Array.isArray(raw) ? raw[0] : raw) || "[]");
    return normalizeDetections(parsed).map((item, index) => ({
      ...suggestStorage(item.name),
      id: `${index}-${item.name}`,
      name: item.name,
      cropImage: item.image || (item.suggested ? photoUri : undefined),
      quantity: String(item.count),
      unit: "cái",
      suggested: item.suggested === true,
      selected: item.suggested !== true,
      confidence:
        item.confidence === null ? null : Math.round(item.confidence * 100),
    }));
  } catch {
    return [];
  }
}

function ScanResultScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    detections?: string | string[];
    photo?: string | string[];
  detectionKey?: string | string[];
  }>();
  const photoUri = Array.isArray(params.photo) ? params.photo[0] : params.photo;
  const rawKey = Array.isArray(params.detectionKey) ? params.detectionKey[0] : params.detectionKey;
  const detectionKey = rawKey?.startsWith("scan-result:") ? rawKey : undefined;

  const [ingredients, setIngredients] = useState<Ingredient[]>(() =>
    parseDetections(params.detections, photoUri),
  );

  useEffect(() => {
    let active = true;
    const storedDetections = detectionKey
      ? AsyncStorage.getItem(detectionKey).catch(() => null)
      : Promise.resolve(null);
    Promise.all([
      getIngredientCatalog().catch(() => [] as CatalogIngredient[]),
      storedDetections,
    ])
      .then(([items, raw]) => {
        if (!active) return;
        const detected = parseDetections(raw || params.detections, photoUri);
        setIngredients(
          detected.map((item) => {
            const catalogItem = findCatalogIngredient(item.name, items);
            const unit = suggestedUnit(item.name, catalogItem?.unit);
            const count = Number(item.quantity) || 1;
            return {
              ...item,
              ingredientId: catalogItem?.id,
              category: catalogItem?.category?.trim() || item.category,
              image: catalogItem?.image?.trim() || undefined,
              unit,
              quantity: estimatedUnitQuantity(item.name, count, unit),
            };
          }),
        );
      })
      .finally(() => {
        if (detectionKey) AsyncStorage.removeItem(detectionKey).catch(() => {});
      });
    return () => {
      active = false;
    };
  }, [detectionKey, params.detections, photoUri]);

  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const saveLock = useRef(false);
  const savedOnce = useRef(false);
  const requestId = useRef("");
  const [saved, setSaved] = useState(false);

  const updateIngredient = (
    id: string,
    field:
      | "name"
      | "quantity"
      | "unit"
      | "category"
      | "location"
      | "purchaseDate"
      | "expiryDate"
      | "note",
    value: string,
  ) => {
    setIngredients((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              [field]: value,
              ...(field === "name" && value.trim() !== item.name ? { ingredientId: undefined, image: undefined } : {}),
            }
          : item,
      ),
    );
  };

  const editingIngredient = ingredients.find((item) => item.id === editingId);

  const toggleIngredientSelection = (id: string) => {
    setIngredients((current) =>
      current.map((item) => item.id === id ? { ...item, selected: !item.selected } : item),
    );
  };

  const adjustQuantity = (item: Ingredient, delta: number) => {
    const currentValue = Number(item.quantity.replace(",", "."));
    const normalizedUnit = normalizeSearch(item.unit);
    const step = ["g", "gram", "ml"].includes(normalizedUnit) ? 50
      : ["kg", "l"].includes(normalizedUnit) ? 0.1
        : 1;
    const nextValue = Math.max(step, (Number.isFinite(currentValue) ? currentValue : step) + delta * step);
    updateIngredient(item.id, "quantity", String(nextValue));
  };

  const addIngredient = () => {
    const id = Date.now().toString();
    setIngredients((current) => [
      ...current,
      {
        ...suggestStorage(""),
        id,
        name: "",
        quantity: "1",
        unit: "g",
        confidence: null,
        selected: true,
      },
    ]);
    setEditingId(id);
  };

  const removeIngredient = (id: string) => {
    setIngredients((current) => current.filter((item) => item.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const confirmSave = async () => {
    if (saveLock.current || savedOnce.current) return;
    if (ingredients.length === 0) {
      Alert.alert(
        "Chưa có nguyên liệu",
        "Vui lòng thêm ít nhất một nguyên liệu.",
      );
      return;
    }

    const selectedIngredients = ingredients.filter((item) => item.selected);
    if (selectedIngredients.length === 0) {
      Alert.alert("Chưa chọn nguyên liệu", "Hãy chọn ít nhất một nguyên liệu để lưu vào kho.");
      return;
    }

    const invalid = selectedIngredients.some(
      (item) =>
        !item.name.trim() ||
        !item.unit.trim() ||
        !item.quantity.trim() ||
        !Number.isFinite(Number(item.quantity.replace(",", "."))) ||
        Number(item.quantity.replace(",", ".")) <= 0,
    );

    if (invalid) {
      Alert.alert(
        "Thông tin chưa hợp lệ",
        "Vui lòng nhập tên, số lượng lớn hơn 0 và đơn vị cho tất cả nguyên liệu.",
      );
      return;
    }

    const invalidStorage = selectedIngredients.find((item) => {
      const purchased = parseCalendarDate(item.purchaseDate),
        expiry = parseCalendarDate(item.expiryDate);
      return (
        !purchased ||
        !expiry ||
        expiry.iso < purchased.iso ||
        !locations.includes(item.location) ||
        !item.category.trim()
      );
    });
    if (invalidStorage) {
      Alert.alert(
        "Thông tin bảo quản chưa đủ",
        `Hãy chọn ngày mua, hạn sử dụng hợp lệ và nơi bảo quản cho ${invalidStorage.name}. Hạn sử dụng không được trước ngày mua.`,
      );
      return;
    }
    if (!requestId.current)
      requestId.current = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    saveLock.current = true;
    setSaving(true);
    try {
      const items = await Promise.all(selectedIngredients.map(async (item) => {
        let image = item.image?.trim() || "";
        if (!image && !item.suggested && item.cropImage?.startsWith("data:image/jpeg;base64,")) {
          const uploaded = await kitchenRequest<{ url: string }>("pantry/image", "POST", { image: item.cropImage });
          image = uploaded.url;
        }
        return {
          name: item.name.trim(),
          ...(item.ingredientId ? { ingredientId: item.ingredientId } : {}),
          quantity: Number(item.quantity.replace(",", ".")),
          unit: item.unit.trim(),
          category: item.category,
          location: item.location,
          purchaseDate: parseCalendarDate(item.purchaseDate)!.iso,
          expiryDate: parseCalendarDate(item.expiryDate)!.iso,
          note: item.note,
          ...(image ? { image } : {}),
        };
      }));
      const result = await kitchenRequest<{
        count: number;
        items: {
          id: string;
          purchaseDate: string;
          expiryDate: string;
          location: string;
        }[];
      }>("pantry/batch", "POST", { requestId: requestId.current, items });
      if (
        !result.items ||
        result.count !== items.length ||
        result.items.some(
          (row, index) =>
            row.purchaseDate !== items[index].purchaseDate ||
            row.expiryDate !== items[index].expiryDate ||
            row.location !== items[index].location,
        )
      )
        throw new Error(
          "Chưa xác nhận được ngày đã lưu. Hãy kiểm tra kho và khởi động lại backend nếu đang chạy bản cũ.",
        );
      savedOnce.current = true;
      setSaved(true);
      Alert.alert(
        "Đã lưu vào kho",
        "Đã lưu nguyên liệu cùng ngày mua, hạn sử dụng và nơi bảo quản.",
        [{ text: "Về kho", onPress: () => router.replace("/pantry") }],
      );
      setIngredients([]);
    } catch (error) {
      Alert.alert(
        "Không thể lưu",
        error instanceof Error ? error.message : "Vui lòng thử lại",
      );
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={[]}>
      <AppHeader showNotification />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* TIÊU ĐỀ */}
        <View style={styles.heading}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ArrowLeft size={22} color={C.orange} />
          </Pressable>

          <Text style={styles.title}>Kết quả nhận diện</Text>
        </View>

        {/* THÔNG BÁO AI */}
        <View style={styles.aiCard}>
          <View style={styles.aiHeading}>

            <Text style={styles.aiTitle}>
              AI nhận diện hoặc gợi ý {ingredients.length} nguyên liệu
            </Text>
          </View>

          <Text style={styles.aiDescription}>
            Đã chọn {ingredients.filter((item) => item.selected).length}/{ingredients.length}. Gợi ý ConvNeXt không khoanh vị trí hoặc đếm số lượng nên được bỏ chọn sẵn; hãy kiểm tra ảnh và sửa lượng trước khi lưu.
          </Text>
        </View>

        {photoUri && (
          <Image
            source={{ uri: photoUri }}
            style={{
              width: "100%",
              height: 180,
              borderRadius: 12,
              marginTop: 14,
            }}
            resizeMode="contain"
            accessibilityLabel="Ảnh thực phẩm đã quét"
          />
        )}
        {!ingredients.length && (
          <Text style={styles.subtitle}>
            Chưa có nguyên liệu nhận diện được. Bạn có thể thêm thủ công hoặc
            quét lại ảnh.
          </Text>
        )}
        {/* DANH SÁCH NGUYÊN LIỆU */}
        <View style={styles.ingredientList}>
          {ingredients.map((item) => {
            const today = vietnamToday();
            const todayIso = isoDay(today.getFullYear(), today.getMonth(), today.getDate());
            const daysLeft = daysBetween(todayIso, item.expiryDate);
            return (
              <View key={item.id} style={styles.ingredientGroup} pointerEvents={saving || saved ? "none" : "auto"}>
                <View style={[styles.ingredientCard, !item.selected && styles.ingredientCardUnselected]}>
                  <View style={styles.ingredientMainRow}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${item.selected ? "Bỏ chọn" : "Chọn"} ${item.name}`}
                      accessibilityState={{ checked: item.selected }}
                      onPress={() => toggleIngredientSelection(item.id)}
                      style={[styles.checkBox, item.selected && styles.checkBoxSelected]}
                    >
                      {item.selected && <Check size={15} color={C.white} strokeWidth={3} />}
                    </Pressable>
                    <FoodImage
                      uri={item.image || item.cropImage}
                      style={styles.ingredientPhoto}
                      resizeMode="cover"
                      accessibilityLabel={`Ảnh nguyên liệu ${item.name}`}
                    />

                    <View style={styles.ingredientInfo}>
                      <>
                        <Text style={styles.ingredientName} numberOfLines={1}>{item.name || "Nguyên liệu mới"}</Text>
                        <View style={styles.badgeRow}>
                          <View style={styles.categoryPill}>
                            <Text style={styles.categoryPillText} numberOfLines={1}>{item.category}</Text>
                          </View>
                          {item.confidence !== null && (
                            <View style={styles.confidencePill}>
                              <Text style={styles.confidencePillText}>✦ {item.confidence}%</Text>
                            </View>
                          )}
                          {item.suggested && (
                            <View style={styles.suggestionPill}>
                              <Text style={styles.suggestionPillText}>Gợi ý · kiểm tra ảnh</Text>
                            </View>
                          )}
                        </View>
                      </>
                    </View>

                    <View style={styles.itemActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Chỉnh sửa ${item.name || "nguyên liệu"}`}
                        onPress={() => setEditingId(item.id)}
                        style={styles.smallIconButton}
                      >
                        <Pencil size={16} color="#73817B" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Xóa ${item.name}`}
                        onPress={() => removeIngredient(item.id)}
                        style={styles.smallIconButton}
                      >
                        <Trash2 size={16} color="#73817B" />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.storageStrip}>
                    <View style={styles.storageSummary}>
                      <View style={styles.storageLocationRow}>
                        <MapPin size={14} color={C.green} />
                        <Text style={styles.storageLocationText} numberOfLines={1}>
                          {item.location}{daysLeft === null ? "" : daysLeft === 0 ? " · Hết hạn hôm nay" : daysLeft < 0 ? " · Kiểm tra HSD" : ` · Hạn ~${daysLeft} ngày`}
                        </Text>
                      </View>
                      <Text style={styles.storageDates} numberOfLines={1}>
                        Mua {displayDate(item.purchaseDate)} · HSD {displayDate(item.expiryDate)}
                      </Text>
                    </View>
                    <View style={styles.quantityStepper}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Giảm số lượng ${item.name}`}
                          onPress={() => adjustQuantity(item, -1)}
                          style={styles.stepButton}
                        ><Minus size={14} color="#48534F" /></Pressable>
                        <Text style={styles.stepValue} numberOfLines={1}>{item.quantity} {item.unit}</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Tăng số lượng ${item.name}`}
                          onPress={() => adjustQuantity(item, 1)}
                          style={styles.stepButton}
                        ><Plus size={14} color="#48534F" /></Pressable>
                    </View>
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        {/* CHỈNH SỬA / THÊM */}
        <View style={styles.actionRow}>
          <Pressable style={styles.addButton} onPress={addIngredient}>
            <Plus size={18} color={C.orange} />
            <Text style={styles.actionText}>Thêm dòng</Text>
          </Pressable>
        </View>

        {/* XÁC NHẬN */}
        <Pressable
          style={[styles.confirmButton, saving && { opacity: 0.6 }]}
          disabled={saving || saved}
          onPress={confirmSave}
        >
          <Check size={21} color={C.white} />
          <Text style={styles.confirmText}>
            {saved
              ? "Đã lưu vào kho"
              : saving
                ? "Đang lưu…"
                : "Xác nhận và lưu vào kho"}
          </Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={!!editingIngredient}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingId(null)}
      >
        <View style={styles.editorOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditingId(null)}
            accessibilityLabel="Đóng chỉnh sửa"
          />
          {editingIngredient && (
            <View style={styles.editorDialog} accessibilityViewIsModal>
              <View style={styles.editorHeader}>
                <View style={styles.editorHeaderIcon}><Pencil size={18} color={C.orange} /></View>
                <View style={styles.editorHeaderText}>
                  <Text style={styles.editorTitle}>Chỉnh sửa nguyên liệu</Text>
                  <Text style={styles.editorSubtitle}>Kiểm tra và chuẩn hóa dữ liệu nhận diện</Text>
                </View>
                <Pressable style={styles.editorClose} onPress={() => setEditingId(null)} accessibilityLabel="Đóng">
                  <X size={21} color={C.muted} />
                </Pressable>
              </View>
              <ScrollView
                style={styles.editorScroll}
                contentContainerStyle={styles.editorContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.editorPreview}>
                  <FoodImage
                    uri={editingIngredient.image || editingIngredient.cropImage}
                    style={styles.editorPhoto}
                    resizeMode="cover"
                    accessibilityLabel={`Ảnh ${editingIngredient.name || "nguyên liệu"}`}
                  />
                  <View style={styles.editorPreviewText}>
                    {editingIngredient.confidence !== null && (
                      <View style={styles.confidencePill}>
                        <Text style={styles.confidencePillText}>✦ Độ tin cậy AI: {editingIngredient.confidence}%</Text>
                      </View>
                    )}
                    <Text style={styles.editorDescription}>
                      {editingIngredient.suggested
                        ? "Gợi ý từ ảnh toàn cảnh; AI chưa xác định vị trí hoặc số lượng. Hãy kiểm tra và sửa trước khi lưu."
                        : "Nhận diện từ ảnh đã quét. Bạn có thể sửa thông tin trước khi lưu vào kho."}
                    </Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>Tên nguyên liệu *</Text>
                <TextInput
                  style={styles.editorInput}
                  value={editingIngredient.name}
                  placeholder="Nhập tên nguyên liệu"
                  placeholderTextColor="#A18B81"
                  onChangeText={(value) => updateIngredient(editingIngredient.id, "name", value)}
                />

                <Text style={styles.fieldLabel}>Nhóm nguyên liệu</Text>
                <View style={styles.optionRow}>
                  {categories.map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: editingIngredient.category === value }}
                      style={[styles.option, editingIngredient.category === value && styles.optionSelected]}
                      onPress={() => updateIngredient(editingIngredient.id, "category", value)}
                    >
                      <Text style={styles.optionText}>{value}</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.editorTwoColumns}>
                  <View style={styles.editorColumn}>
                    <Text style={styles.fieldLabel}>Số lượng</Text>
                    <TextInput
                      style={styles.editorInput}
                      value={editingIngredient.quantity}
                      keyboardType="decimal-pad"
                      onChangeText={(value) => updateIngredient(editingIngredient.id, "quantity", value)}
                    />
                  </View>
                  <View style={styles.editorColumn}>
                    <Text style={styles.fieldLabel}>Đơn vị</Text>
                    <TextInput
                      style={styles.editorInput}
                      value={editingIngredient.unit}
                      placeholder="g, ml, quả…"
                      onChangeText={(value) => updateIngredient(editingIngredient.id, "unit", value)}
                    />
                  </View>
                </View>

                <View style={styles.editorSectionHeading}>
                  <Text style={styles.fieldLabel}>Vị trí bảo quản</Text>
                  <Text style={styles.editorSuggestion}>◉ Gợi ý tự động</Text>
                </View>
                <View style={styles.locationGrid}>
                  {locations.map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: editingIngredient.location === value }}
                      style={[styles.locationOption, editingIngredient.location === value && styles.locationOptionSelected]}
                      onPress={() => updateIngredient(editingIngredient.id, "location", value)}
                    >
                      <View style={[styles.radioOuter, editingIngredient.location === value && styles.radioOuterSelected]}>
                        {editingIngredient.location === value && <View style={styles.radioInner} />}
                      </View>
                      <View style={styles.locationOptionText}>
                        <Text style={styles.locationOptionTitle}>{value}</Text>
                        <Text style={styles.locationOptionHint}>{value === "Ngăn mát" ? "Hạn ~7 ngày" : value === "Ngăn đông" ? "Bảo quản đông lạnh" : "Nhiệt độ phòng"}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>

                <DateField
                  label="Ngày mua"
                  title={`Ngày mua · ${editingIngredient.name}`}
                  value={editingIngredient.purchaseDate}
                  disabled={saving}
                  onChangeText={(value) => updateIngredient(editingIngredient.id, "purchaseDate", value)}
                />
                <DateField
                  label="Hạn sử dụng"
                  title={`Hạn sử dụng · ${editingIngredient.name}`}
                  value={editingIngredient.expiryDate}
                  minDate={parseCalendarDate(editingIngredient.purchaseDate)?.iso}
                  disabled={saving}
                  onChangeText={(value) => updateIngredient(editingIngredient.id, "expiryDate", value)}
                />
                <Text style={styles.fieldLabel}>Ghi chú (không bắt buộc)</Text>
                <TextInput
                  accessibilityLabel={`Ghi chú cho ${editingIngredient.name}`}
                  style={styles.noteInput}
                  multiline
                  maxLength={2000}
                  value={editingIngredient.note}
                  placeholder="Ví dụ: đã mở bao bì…"
                  onChangeText={(value) => updateIngredient(editingIngredient.id, "note", value)}
                />
                <Text style={styles.storageHint}>
                  Hạn dùng chỉ là ước tính để theo dõi kho, không được đọc từ ảnh. Hãy ưu tiên hạn ghi trên bao bì.
                </Text>
              </ScrollView>
              <View style={styles.editorFooter}>
                <Pressable
                  style={styles.editorCancelButton}
                  disabled={saving}
                  onPress={() => setEditingId(null)}
                >
                  <Text style={styles.editorCancelText}>Đóng</Text>
                </Pressable>
                <Pressable
                  style={[styles.editorSaveButton, saving && { opacity: 0.6 }]}
                  disabled={saving}
                  onPress={() => setEditingId(null)}
                >
                  <Check size={17} color={C.white} />
                  <Text style={styles.editorSaveText}>Lưu thay đổi</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* BOTTOM NAV */}
      <BottomNav />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  editorOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 26,
    backgroundColor: "rgba(23, 30, 43, 0.38)",
  },
  editorDialog: {
    width: "100%",
    maxWidth: 500,
    maxHeight: "94%",
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: C.cream,
    borderWidth: 1,
    borderColor: C.border,
    elevation: 12,
    shadowColor: "#302019",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
  },
  editorHeader: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#F1E3DC",
    backgroundColor: "#FFFCFB",
    gap: 10,
  },
  editorHeaderIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFE3D7",
  },
  editorHeaderText: { flex: 1, minWidth: 0 },
  editorTitle: { fontSize: 16, fontWeight: "800", color: "#26364B" },
  editorSubtitle: { marginTop: 2, fontSize: 10, color: "#73817B" },
  editorClose: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  editorScroll: { flexShrink: 1 },
  editorContent: { padding: 16, gap: 12 },
  editorPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 11,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#EDF0EF",
    backgroundColor: C.white,
  },
  editorPhoto: { width: 68, height: 68, borderRadius: 13, backgroundColor: C.peach },
  editorPreviewText: { flex: 1, gap: 6 },
  editorDescription: { fontSize: 11, lineHeight: 16, color: "#53605A" },
  editorInput: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#DCE5E0",
    borderRadius: 12,
    backgroundColor: C.white,
    color: C.dark,
    fontSize: 13,
  },
  editorTwoColumns: { flexDirection: "row", gap: 10 },
  editorColumn: { flex: 1, gap: 7 },
  editorSectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  editorSuggestion: { fontSize: 10, fontWeight: "600", color: C.green },
  locationGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  locationOption: {
    flexGrow: 1,
    flexBasis: "47%",
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E5EBE7",
    borderRadius: 13,
    backgroundColor: C.white,
  },
  locationOptionSelected: { borderWidth: 2, borderColor: C.green, backgroundColor: "#F0F7F2" },
  radioOuter: { width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: "#839088", alignItems: "center", justifyContent: "center" },
  radioOuterSelected: { borderColor: "#2563EB", backgroundColor: "#2563EB" },
  radioInner: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.white },
  locationOptionText: { flex: 1, minWidth: 0 },
  locationOptionTitle: { fontSize: 11, fontWeight: "700", color: "#26364B" },
  locationOptionHint: { marginTop: 3, fontSize: 9, color: C.green },
  editorFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 13,
    borderTopWidth: 1,
    borderTopColor: "#F1E3DC",
    backgroundColor: "#FFFCFB",
  },
  editorCancelButton: {
    minWidth: 74,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EBCBC0",
    borderRadius: 12,
    backgroundColor: C.white,
  },
  editorCancelText: { color: C.muted, fontSize: 12, fontWeight: "700" },
  editorSaveButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    backgroundColor: C.orange,
  },
  editorSaveText: { color: C.white, fontSize: 13, fontWeight: "800" },
  categoryPill: {
    backgroundColor: "#E3ECFF",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  categoryPillText: { fontSize: 10, color: "#334A72", fontWeight: "700" },
  confidencePill: {
    backgroundColor: "#E7F2EB",
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  confidencePillText: { fontSize: 10, color: C.green, fontWeight: "700" },
  suggestionPill: {
    backgroundColor: "#FFF1DA",
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  suggestionPillText: { fontSize: 9, color: "#875000", fontWeight: "700" },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  itemActions: { flexDirection: "row", alignItems: "center", gap: 1 },
  smallIconButton: {
    width: 24,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  ingredientGroup: { gap: 2 },
  ingredientMainRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  checkBox: {
    width: 22,
    height: 22,
    borderWidth: 1.5,
    borderColor: "#B7C1D2",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.white,
  },
  checkBoxSelected: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  ingredientPhoto: { width: 58, height: 58, borderRadius: 10, backgroundColor: C.peach },
  storageStrip: {
    marginTop: 10,
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "#F3F6FF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  storageSummary: { flex: 1, minWidth: 0, gap: 3 },
  storageLocationRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  storageLocationText: { flexShrink: 1, fontSize: 10, color: "#35443E", fontWeight: "600" },
  storageDates: { fontSize: 9, color: C.muted, paddingLeft: 19 },
  quantityStepper: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 32,
    paddingHorizontal: 3,
    borderRadius: 9,
    backgroundColor: C.white,
  },
  stepButton: { width: 28, height: 30, alignItems: "center", justifyContent: "center" },
  stepValue: { minWidth: 48, maxWidth: 74, textAlign: "center", fontSize: 11, color: "#172438", fontWeight: "700" },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: C.dark },
  optionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: {
    minHeight: 40,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 9,
  },
  optionSelected: { backgroundColor: C.peach, borderColor: C.orange },
  optionText: { fontSize: 11, color: C.orange },
  noteInput: {
    minHeight: 65,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 12,
    color: C.dark,
    textAlignVertical: "top",
  },
  storageHint: { fontSize: 10, lineHeight: 17, color: C.muted },
  safe: {
    flex: 1,
    backgroundColor: C.cream,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 25,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  backButton: {
    width: 25,
    height: 36,
    justifyContent: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: C.dark,
  },
  subtitle: {
    fontSize: 12,
    color: C.muted,
    marginTop: 13,
  },
  aiCard: {
    marginTop: 10,
    padding: 15,
    backgroundColor: C.peach,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.border,
  },
  aiHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  aiTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: C.orange,
  },
  aiDescription: {
    marginTop: 10,
    fontSize: 12,
    color: C.muted,
    lineHeight: 20,
  },
  ingredientList: {
    marginTop: 18,
    gap: 10,
  },
  ingredientCard: {
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E7EDF8",
    backgroundColor: C.white,
  },
  ingredientCardUnselected: {
    borderColor: C.border,
    backgroundColor: "#FFFCFB",
  },
  ingredientInfo: {
    flex: 1,
    minWidth: 0,
  },
  ingredientName: {
    fontSize: 14,
    fontWeight: "800",
    color: C.dark,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
  },
  addButton: {
    flex: 1,
    height: 46,
    backgroundColor: C.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionText: {
    fontSize: 12,
    color: C.orange,
    fontWeight: "800",
  },
  confirmButton: {
    marginTop: 23,
    height: 54,
    borderRadius: 13,
    backgroundColor: C.orange,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  confirmText: {
    color: C.white,
    fontSize: 14,
    fontWeight: "800",
  },
});

// Người dùng khách cần đăng nhập trước khi truy cập chức năng cá nhân.
export default function ProtectedPage() {
  return (
    <RequireLogin>
      <ScanResultScreen />
    </RequireLogin>
  );
}
