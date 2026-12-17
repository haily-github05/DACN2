import RequireLogin from "../components/RequireLogin";
// Trang: Hoàn thành nấu ăn — xác nhận khẩu phần và lưu lịch sử món đã nấu.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BadgeCheck, ChefHat, CheckCircle2, Clock3, CookingPot, Flame, Layers, Sparkles, Users } from "lucide-react-native";
import { getRecipes, kitchenRequest, KitchenRecipe } from "../lib/kitchenApi";
import AppHeader from "../components/AppHeader";
import FoodImage from "../components/FoodImage";
import { cookingStyles as s } from "../components/cookingStyles";

function CookingCompleteScreen() {
  const { id, servings: requestedServings } = useLocalSearchParams<{ id?: string; servings?: string }>();
  const router = useRouter();
  const [recipe, setRecipe] = useState<KitchenRecipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [deductionSummary, setDeductionSummary] = useState<{
    deductions: { name: string; quantity: number; unit: string }[];
    missingIngredients: { name: string; quantity: number; unit: string }[];
    pantryRemaining: { name: string; quantity: number; unit: string }[];
    hasStockDetails: boolean;
  } | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const submitting = useRef(false);
  const requestId = useRef("");
  const count = Number(requestedServings);
  const servings = Number.isInteger(count) && count >= 1 && count <= 10 ? count : 1;
  useEffect(() => {
    let active = true;
    getRecipes().then(rows => {
      const found = rows.find(r => r.id === id);
      if (!found) throw new Error("Không tìm thấy món ăn theo thiết lập hiện tại.");
      if (active) setRecipe(found);
    }).catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, retry]);
  const save = async () => {
    if (!recipe || submitting.current || saved) return;
    submitting.current = true;
    requestId.current ||= `cook-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setSaving(true);
    try {
      const result = await kitchenRequest<{
        id: number;
        deductions?: { name: string; quantity: number; unit: string }[];
        missingIngredients?: { name: string; quantity: number; unit: string }[];
        pantryRemaining?: { name: string; quantity: number; unit: string }[];
        totalIngredients: number;
      }>("cooking", "POST", { requestId: requestId.current, recipeId: recipe.id, servings, rating, note });
      setDeductionSummary({
        deductions: Array.isArray(result.deductions) ? result.deductions : [],
        missingIngredients: Array.isArray(result.missingIngredients) ? result.missingIngredients : [],
        pantryRemaining: Array.isArray(result.pantryRemaining) ? result.pantryRemaining : [],
        hasStockDetails: Array.isArray(result.missingIngredients) && Array.isArray(result.pantryRemaining),
      });
      setSaved(true);
      setShowSaveSuccess(true);
    } catch (err) {
      submitting.current = false;
      Alert.alert("Không thể lưu lịch sử", err instanceof Error ? err.message : "Vui lòng thử lại.");
    } finally { setSaving(false); }
  };
  return <SafeAreaView style={s.page} edges={["left", "right", "bottom"]}>
    <AppHeader />
    <ScrollView contentContainerStyle={s.content}>
      {loading ? <ActivityIndicator color="#A23A00" style={s.loader} /> : error ? <>
        <Text style={s.body}>{error}</Text>
        <Pressable style={s.button} onPress={() => { setLoading(true); setError(""); setRetry(n => n + 1); }}><Text style={s.buttonText}>Thử lại</Text></Pressable>
      </> : recipe && <>
        <View style={s.completeHero}>
          <FoodImage uri={recipe.image} style={s.completeHeroImage} resizeMode="cover" accessibilityLabel={recipe.name} />
          <View style={s.completeHeroShade} />
          <View style={s.completeHeroBadge}><ChefHat size={15} color="white" /><Text style={s.completeHeroBadgeText}>MÓN VỪA HOÀN THÀNH</Text></View>
          <View style={s.completeHeroCaption}>
            <Text numberOfLines={2} style={s.completeHeroTitle}>{recipe.name}</Text>
            {!!recipe.description && <Text numberOfLines={2} style={s.completeHeroDescription}>{recipe.description}</Text>}
          </View>
        </View>
        <View style={s.completeMetaRow}>
          <View style={s.completeMetaChip}><Users size={17} color="#A23A00" /><Text style={s.completeMetaText}>{servings} người</Text></View>
          <View style={s.completeMetaChip}><Clock3 size={17} color="#A23A00" /><Text style={s.completeMetaText}>{recipe.minutes} phút dự kiến</Text></View>
          <View style={s.completeMetaChip}><Layers size={17} color="#A23A00" /><Text style={s.completeMetaText}>{recipe.steps?.length ?? 0} bước</Text></View>
        </View>
        <View style={s.completeCalories}><Flame size={17} color="#A23A00" /><Text style={s.completeCaloriesLabel}>Năng lượng ước tính</Text><Text style={s.completeCaloriesValue}>{recipe.calories == null ? "Chưa có dữ liệu" : `${recipe.calories * servings} kcal`}</Text></View>
        <View style={s.ratingPanel}>
          <View style={s.ratingHeading}><Sparkles size={17} color="#A23A00" /><Text style={s.ratingTitle}>Bạn thấy món ăn lần này thế nào?</Text></View>
          <View style={s.ratingStars}>{[1,2,3,4,5].map(value => (
            <Pressable key={value} disabled={saving || saved} accessibilityLabel={value + " sao"}
              onPress={() => setRating(prev => prev === value ? null : value)} style={s.ratingStarButton}>
              <Text style={[s.ratingStar, rating !== null && value <= rating && s.ratingStarActive]}>★</Text>
            </Pressable>
          ))}</View>
          <Text style={s.ratingCaption}>{rating ? `${rating}/5 sao · Cảm ơn bạn đã đánh giá` : "Chạm số sao để đánh giá (tùy chọn)"}</Text>
        </View>
        <View style={s.stockPanel}>
          <View style={s.stockPanelHeader}>
            <View style={s.stockPanelTitleGroup}>
              <View style={s.stockPanelIcon}>{saved ? <CheckCircle2 size={17} color="#16734A" /> : <CookingPot size={17} color="#A23A00" />}</View>
              <View style={s.stockPanelHeadingText}>
                <Text style={s.stockPanelTitle}>Kho nguyên liệu</Text>
                <Text style={s.stockPanelSubtitle}>
                  {!saved
                    ? "Xem trước lượng nguyên liệu sẽ trừ khi bạn xác nhận"
                    : !deductionSummary?.hasStockDetails
                      ? "Đã ghi nhận lượng đã trừ · Cập nhật backend để xem tồn kho"
                      : deductionSummary.missingIngredients.length
                        ? "Đã cập nhật kho · Có nguyên liệu cần mua thêm"
                        : "Đã tự động trừ kho thành công"}
                </Text>
              </View>
            </View>
            <Text style={s.stockAdjusted}>{saved ? "Đã trừ" : "Sẽ trừ"}</Text>
          </View>
          {(recipe.ingredients ?? []).map(item => {
            const required = Number((item.amount * servings / (recipe.defaultServings || 1)).toFixed(2));
            const hasPreviewStock = item.availableQuantity !== undefined;
            const available = Number(item.availableQuantity) || 0;
            const deducted = saved
              ? deductionSummary?.deductions.find(row => row.name === item.name && row.unit === item.unit)?.quantity || 0
              : hasPreviewStock ? Math.min(available, required) : 0;
            const shortage = saved
              ? deductionSummary?.missingIngredients.find(row => row.name === item.name && row.unit === item.unit)?.quantity || 0
              : hasPreviewStock ? Math.max(0, Number((required - available).toFixed(2))) : 0;
            const remaining = saved
              ? deductionSummary?.pantryRemaining.find(row => row.name === item.name && row.unit === item.unit)?.quantity || 0
              : Math.max(0, Number((available - deducted).toFixed(2)));
            const hasActualStockDetails = Boolean(saved && deductionSummary?.hasStockDetails);
            return <View key={item.id} style={s.stockIngredientRow}>
              <View style={s.stockIngredientIcon}><CookingPot size={14} color="#A23A00" /></View>
              <View style={s.stockIngredientInfo}>
                <Text numberOfLines={1} style={s.stockIngredientName}>{item.name}</Text>
                <Text style={s.stockIngredientUsed}>{saved ? "Đã trừ " : "Sẽ trừ "}<Text style={s.stockIngredientUsedAmount}>{saved || hasPreviewStock ? `${deducted} ${item.unit}` : "chưa rõ tồn kho"}</Text> / {required} {item.unit}</Text>
              </View>
              <View style={s.stockIngredientRight}>
                {!saved && !hasPreviewStock || saved && !hasActualStockDetails
                  ? <Text style={s.stockPending}>Chưa tải tồn kho</Text>
                  : shortage > 0
                  ? <Text style={s.stockShortage}>Thiếu {shortage} {item.unit}</Text>
                  : <Text style={s.stockRemaining}>Kho còn: {remaining} {item.unit}</Text>}
              </View>
            </View>;
          })}
        </View>
        <View style={s.card}>
          <View style={s.completeSavedInfo}>
            <BadgeCheck size={19} color="#397C57" />
            <Text style={s.muted}>{saved ? "Món ăn và số người ăn đã được ghi vào lịch sử nấu ăn." : "Xác nhận lưu món vừa nấu vào lịch sử của bạn."}</Text>
          </View>
          <Text style={s.cardTitle}>Ghi chú cho lần nấu sau</Text>
          <TextInput editable={!saving && !saved} value={note} onChangeText={setNote} multiline maxLength={2000}
            placeholder="Ví dụ: Giảm muối, áp chảo thêm 2 phút…"
            style={{minHeight:100,padding:12,borderWidth:1,borderColor:"#EED9CF",borderRadius:12,textAlignVertical:"top",color:"#201A17"}} />
        </View>
        {!saved && <Text style={s.muted}>Khi xác nhận, lượng nguyên liệu đang có trong kho sẽ được trừ theo khẩu phần đã nấu.</Text>}
        <Pressable disabled={saving || saved} onPress={() => void save()} style={[s.button, (saving || saved) && s.disabled]}>
          {saved && <CheckCircle2 color="white" size={20} />}
          <Text style={s.buttonText}>{saved ? "Đã lưu lịch sử" : saving ? "Đang lưu…" : "Lưu lịch sử & trừ nguyên liệu"}</Text>
        </Pressable>
      </>}
      {saved && <Pressable onPress={() => router.replace({ pathname: "/my-activity", params: { tab: "cooked" } })}><Text style={s.link}>Xem lịch sử vừa lưu</Text></Pressable>}
    </ScrollView>
    {showSaveSuccess && deductionSummary && <View style={s.saveSuccessOverlay}>
      <View accessibilityRole="alert" style={s.saveSuccessCard}>
        <View style={s.saveSuccessIcon}><CheckCircle2 size={31} color="#278052" /></View>
        <Text style={s.saveSuccessTitle}>Đã lưu món và cập nhật kho!</Text>
        <Text style={s.saveSuccessMessage}>Món {recipe?.name ? `“${recipe.name}” ` : ""}đã được ghi vào lịch sử nấu ăn.</Text>
        <View style={s.saveSuccessSummary}>
          <Text style={s.saveSuccessSummaryTitle}>
            {deductionSummary.deductions.length ? `Đã trừ ${deductionSummary.deductions.length} nguyên liệu` : "Chưa trừ được nguyên liệu nào"}
          </Text>
          {deductionSummary.deductions.length > 0 && <Text style={s.saveSuccessSummaryText}>
            {deductionSummary.deductions.slice(0, 4).map(item => `${item.name}: ${item.quantity} ${item.unit}`).join("\n")}
            {deductionSummary.deductions.length > 4 ? `\n+ ${deductionSummary.deductions.length - 4} nguyên liệu khác` : ""}
          </Text>}
          {deductionSummary.missingIngredients.length > 0 && <Text style={s.saveSuccessMissing}>
            Còn thiếu: {deductionSummary.missingIngredients.slice(0, 3).map(item => `${item.name} (${item.quantity} ${item.unit})`).join(", ")}
            {deductionSummary.missingIngredients.length > 3 ? ` và ${deductionSummary.missingIngredients.length - 3} nguyên liệu khác` : ""}
          </Text>}
        </View>
        <Pressable style={s.saveSuccessPrimaryButton} onPress={() => router.replace("/home")}>
          <Text style={s.saveSuccessPrimaryText}>Về trang chủ</Text>
        </Pressable>
        <Pressable style={s.saveSuccessSecondaryButton} onPress={() => router.replace({ pathname: "/my-activity", params: { tab: "cooked" } })}>
          <Text style={s.saveSuccessSecondaryText}>Xem lịch sử đã lưu</Text>
        </Pressable>
      </View>
    </View>}
  </SafeAreaView>;
}

// Người dùng khách cần đăng nhập trước khi truy cập chức năng cá nhân.
export default function ProtectedPage() { return <RequireLogin><CookingCompleteScreen/></RequireLogin>; }
