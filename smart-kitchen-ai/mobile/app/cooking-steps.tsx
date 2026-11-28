import RequireLogin from "../components/RequireLogin";
// Trang: Đang nấu ăn — nguyên liệu theo khẩu phần và tiến độ từng bước.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Check, ChefHat, Clock3, CookingPot, Layers, ListOrdered, Pause, Play, RotateCcw, Soup, Timer, Users } from "lucide-react-native";
import AppHeader from "../components/AppHeader";
import FoodImage from "../components/FoodImage";
import { getRecipes, KitchenRecipe } from "../lib/kitchenApi";
import { cookingStyles as s } from "../components/cookingStyles";

type StepTimer = { stepIndex: number; durationSeconds: number; remainingSeconds: number; running: boolean; endsAt: number | null };

function getStepDurationSeconds(description: string) {
  const range = description.match(/(\d+(?:[.,]\d+)?)\s*(?:–|-|đến)\s*(\d+(?:[.,]\d+)?)\s*(phút|giờ)/iu);
  const single = range ? null : description.match(/(\d+(?:[.,]\d+)?)\s*(phút|giờ)/iu);
  const match = range || single;
  if (!match) return null;
  const firstValue = Number(match[1].replace(",", "."));
  const lastValue = range ? Number(range[2].replace(",", ".")) : firstValue;
  const unit = range ? range[3] : match[2];
  const factor = unit.toLocaleLowerCase("vi-VN") === "giờ" ? 3600 : 60;
  let seconds = Math.round(((firstValue + lastValue) / 2) * factor);
  if (/mỗi\s+(?:mặt|bên)/iu.test(description.slice(match.index))) seconds *= 2;
  return seconds > 0 ? seconds : null;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function CookingStepsScreen() {
  const { id, servings: requestedServings } = useLocalSearchParams<{ id?: string; servings?: string }>();
  const router = useRouter();
  const [recipe, setRecipe] = useState<KitchenRecipe | null>(null);
  const [servings, setServings] = useState(1);
  const [completed, setCompleted] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [stepTimer, setStepTimer] = useState<StepTimer | null>(null);
  const timerAlertedForStep = useRef<number | null>(null);
  useEffect(() => {
    let active = true;
    timerAlertedForStep.current = null;
    getRecipes().then(rows => {
      const found = rows.find(r => r.id === id);
      if (!found) throw new Error("Không tìm thấy món phù hợp với thiết lập hiện tại.");
      if (!found.steps.length) throw new Error("Món này chưa có hướng dẫn chế biến.");
      const count = Number(requestedServings);
      if (active) {
        setStepTimer(null);
        setRecipe(found);
        setServings(Number.isInteger(count) && count >= 1 && count <= 10 ? count : found.defaultServings);
      }
    }).catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, requestedServings, retry]);
  useEffect(() => {
    if (!stepTimer?.running) return;
    const interval = setInterval(() => {
      const now = Date.now();
      setStepTimer(current => {
        if (!current?.running) return current;
        const remainingSeconds = Math.max(0, Math.ceil(((current.endsAt ?? now) - now) / 1000));
        if (remainingSeconds === 0) return { ...current, remainingSeconds: 0, running: false, endsAt: null };
        return { ...current, remainingSeconds };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [stepTimer?.running]);
  useEffect(() => {
    if (stepTimer?.remainingSeconds !== 0 || timerAlertedForStep.current === stepTimer.stepIndex) return;
    timerAlertedForStep.current = stepTimer.stepIndex;
    Alert.alert("Hết giờ", "Hãy kiểm tra nguyên liệu đã chín và tiếp tục theo hướng dẫn.");
  }, [stepTimer]);
  const toggle = (index: number) => setCompleted(prev => prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]);
  const allDone = !!recipe?.steps.length && completed.length === recipe.steps.length;
  const ingredientMiddle = recipe ? Math.ceil(recipe.ingredients.length / 2) : 0;
  const progressPercent = recipe?.steps.length ? Math.round(completed.length / recipe.steps.length * 100) : 0;
  const leave = () => {
    const back = () => router.canGoBack() ? router.back() : router.replace("/recipes");
    if (completed.length) Alert.alert("Dừng nấu ăn?", "Tiến độ của lượt nấu này sẽ không được lưu.", [{ text: "Tiếp tục nấu", style: "cancel" }, { text: "Dừng nấu", onPress: back }]);
    else back();
  };
  return <SafeAreaView style={s.page} edges={["left", "right", "bottom"]}>
    <AppHeader />
    <View style={s.heading}><Pressable onPress={leave} accessibilityLabel="Quay lại" style={s.iconButton}><ArrowLeft color="#A23A00" /></Pressable><Text style={s.headingTitle}>Đang nấu ăn</Text></View>
    {loading ? <ActivityIndicator color="#A23A00" style={s.loader} /> : error ? <View style={s.content}>
      <Text style={s.body}>{error}</Text>
      <Pressable onPress={() => { setLoading(true); setError(""); setRetry(n => n + 1); }} style={s.button}><Text style={s.buttonText}>Thử lại</Text></Pressable>
      <Pressable onPress={() => router.replace("/recipes")}><Text style={s.link}>Chọn công thức khác</Text></Pressable>
    </View> : recipe && <>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.heroCard}>
          <FoodImage uri={recipe.image} style={s.heroImage} resizeMode="cover" />
          <View style={s.heroShade} />
          <View style={s.heroEyebrow}><ChefHat size={14} color="white" /><Text style={s.heroEyebrowText}>MÓN ĐANG NẤU</Text></View>
          <View style={s.heroCaption}>
            <Text numberOfLines={2} style={s.heroTitle}>{recipe.name}</Text>
            <View style={s.heroAccent} />
          </View>
        </View>
        <View style={s.metaRow}>
          <View style={s.metaChip}><Users size={18} color="#A23A00" /><Text style={s.metaChipText}>{servings} người</Text></View>
          <View style={s.metaChip}><Clock3 size={18} color="#A23A00" /><Text style={s.metaChipText}>{recipe.minutes} phút dự kiến</Text></View>
          <View style={s.metaChip}><Layers size={18} color="#A23A00" /><Text style={s.metaChipText}>{recipe.steps.length} bước</Text></View>
        </View>
        <View style={s.ingredientPanel}>
          <View style={s.ingredientPanelHeader}>
            <View style={s.ingredientPanelIcon}><Soup size={21} color="#A23A00" /></View>
            <Text style={s.ingredientPanelTitle}>Nguyên liệu cho {servings} người</Text>
          </View>
          <View style={s.ingredientColumns}>
            <View style={s.ingredientColumn}>
              {recipe.ingredients.slice(0, ingredientMiddle).map((item, index) => <View key={item.id} style={[s.ingredientLine, index < ingredientMiddle - 1 && s.ingredientLineBorder]}>
                <View style={s.ingredientDot} /><Text numberOfLines={1} style={s.ingredientLabel}>{item.name}</Text>
                <Text style={s.ingredientAmount}>{Number((item.amount * servings / recipe.defaultServings).toFixed(2))} {item.unit}</Text>
              </View>)}
            </View>
            {recipe.ingredients.length > ingredientMiddle && <View style={s.ingredientColumnDivider} />}
            <View style={s.ingredientColumn}>
              {recipe.ingredients.slice(ingredientMiddle).map((item, index, rows) => <View key={item.id} style={[s.ingredientLine, index < rows.length - 1 && s.ingredientLineBorder]}>
                <View style={s.ingredientDot} /><Text numberOfLines={1} style={s.ingredientLabel}>{item.name}</Text>
                <Text style={s.ingredientAmount}>{Number((item.amount * servings / recipe.defaultServings).toFixed(2))} {item.unit}</Text>
              </View>)}
            </View>
          </View>
        </View>
        <View style={s.progressCard}>
          <View style={s.progressHeader}>
            <View style={s.progressTitleGroup}>
              <View style={s.progressIcon}><CookingPot size={20} color="#A23A00" /></View>
              <Text style={s.progressTitle}>Đã xong {completed.length}/{recipe.steps.length} bước</Text>
            </View>
            <View style={s.progressPercent}><Text style={s.progressPercentText}>{progressPercent}%</Text></View>
          </View>
          <View style={s.track}><View style={[s.progress, { width: `${progressPercent}%` }]} /></View>
          <Text style={s.progressHint}>Chạm vào từng bước khi bạn thực hiện xong.</Text>
        </View>
        <View style={s.instructionsHeading}>
          <ListOrdered size={22} color="#A23A00" />
          <Text style={s.instructionsTitle}>Các bước thực hiện</Text>
        </View>
        {recipe.steps.map((step, index) => {
          const done = completed.includes(index);
          const durationSeconds = getStepDurationSeconds(step.description);
          const timerForStep = stepTimer?.stepIndex === index ? stepTimer : null;
          const remainingSeconds = timerForStep?.remainingSeconds ?? durationSeconds;
          return <View key={index} style={[s.stepCard, done && s.doneCard]}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} onPress={() => toggle(index)} style={s.stepContent}>
              <View style={s.row}><View style={[s.stepNumber, done && s.doneNumber]}>{done ? <Check size={18} color="white" /> : <Text style={s.stepNumberText}>{index + 1}</Text>}</View><Text style={s.cardTitle}>{step.title}</Text></View>
              <Text style={s.body}>{step.description}</Text>
              <Text style={s.muted}>{done ? "Đã hoàn thành · Chạm để bỏ đánh dấu" : "Chưa hoàn thành"}</Text>
            </Pressable>
            {durationSeconds !== null && remainingSeconds !== null && (
              <View style={s.timerCard}>
                <View style={s.timerIcon}><Timer size={19} color="#A23A00" /></View>
                <View style={s.timerInfo}>
                  <Text style={s.timerLabel}>{timerForStep?.remainingSeconds === 0 ? "Hết giờ · kiểm tra món ăn" : "Đồng hồ đếm ngược · thời gian tham khảo"}</Text>
                  <Text style={s.timerValue}>{formatTime(remainingSeconds)}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={timerForStep?.running ? "Tạm dừng đồng hồ" : "Bắt đầu hoặc tiếp tục đồng hồ"}
                  style={s.timerControl}
                  onPress={() => {
                    timerAlertedForStep.current = null;
                    const now = Date.now();
                    setStepTimer(current => {
                      if (current?.stepIndex !== index) {
                        return { stepIndex: index, durationSeconds, remainingSeconds: durationSeconds, running: true, endsAt: now + durationSeconds * 1000 };
                      }
                      if (current.running) {
                        const remaining = Math.max(0, Math.ceil(((current.endsAt ?? now) - now) / 1000));
                        return { ...current, remainingSeconds: remaining, running: false, endsAt: null };
                      }
                      const remaining = current.remainingSeconds || current.durationSeconds;
                      return { ...current, remainingSeconds: remaining, running: true, endsAt: now + remaining * 1000 };
                    });
                  }}
                >
                  {timerForStep?.running ? <Pause size={17} color="white" fill="white" /> : <Play size={17} color="white" fill="white" />}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đặt lại đồng hồ"
                  style={s.timerReset}
                  onPress={() => { timerAlertedForStep.current = null; setStepTimer({ stepIndex: index, durationSeconds, remainingSeconds: durationSeconds, running: false, endsAt: null }); }}
                >
                  <RotateCcw size={16} color="#735A51" />
                </Pressable>
              </View>
            )}
          </View>;
        })}
      </ScrollView>
      <View style={s.footer}><Pressable disabled={!allDone} style={[s.button, !allDone && s.disabled]} onPress={() => router.push({ pathname: "/cooking-complete", params: { id: recipe.id, servings: String(servings) } })}>
        <ChefHat size={20} color="white" /><Text style={s.buttonText}>{allDone ? "Hoàn thành món ăn" : `Còn ${recipe.steps.length - completed.length} bước`}</Text>
      </Pressable></View>
    </>}
  </SafeAreaView>;
}

// Người dùng khách cần đăng nhập trước khi truy cập chức năng cá nhân.
export default function ProtectedPage() { return <RequireLogin><CookingStepsScreen/></RequireLogin>; }
