// Chức năng: Thông báo thật và trạng thái đã đọc lưu theo tài khoản trên thiết bị.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getCurrentUserId } from "./auth";
import { ApiError } from "./api";
import { kitchenRequest } from "./kitchenApi";

export type NotificationCategory = "pantry" | "meal" | "social" | "shopping";
export type AppNotification = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  occurredAt: string | null;
  route: string;
  params: Record<string, string>;
  action: string;
  urgent?: boolean;
  expired?: boolean;
  image?: string;
  secondaryRoute?: string | null;
  secondaryParams?: Record<string, string>;
  secondaryAction?: string;
  read: boolean;
  detectedAt: string;
};
type LocalState = { read: string[]; seen: Record<string, string> };
export type NotificationErrorKind = "network" | "session" | "forbidden" | "server" | "other";
type Snapshot = {
  userId: number | null;
  items: AppNotification[];
  loading: boolean;
  error: string;
  errorKind: NotificationErrorKind | null;
  unread: number;
};
const emptySnapshot = (userId: number | null): Snapshot => ({
  userId, items: [], loading: false, error: "", errorKind: null, unread: 0,
});
let snapshot: Snapshot = emptySnapshot(null);
let owner: number | null = null;
let local: LocalState = { read: [], seen: {} };
let generation = 0;
let pending: { userId: number; generation: number; promise: Promise<void> } | null = null;
let writes = Promise.resolve();
const listeners = new Set<() => void>();

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}
export const subscribeNotifications = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const getNotificationsSnapshot = () => snapshot;

// Invalidates pending requests immediately when the signed-in account changes or logs out.
export function resetNotificationsForUser(userId: number | null) {
  generation += 1;
  owner = userId;
  local = { read: [], seen: {} };
  pending = null;
  publish(emptySnapshot(userId));
}

function errorDetails(error: unknown): { kind: NotificationErrorKind; message: string } {
  if (error instanceof ApiError) {
    if (error.kind === "network") return { kind: "network", message: "Không kết nối được backend. Kiểm tra Wi-Fi, địa chỉ API và thử lại." };
    if (error.status === 401) return { kind: "session", message: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tải thông báo." };
    if (error.status === 403) return { kind: "forbidden", message: error.message || "Tài khoản không có quyền xem thông báo này." };
    if (error.status >= 500) return { kind: "server", message: "Backend hoặc cơ sở dữ liệu không tải được thông báo. Vui lòng thử lại." };
  }
  if (error instanceof TypeError) return { kind: "network", message: "Không nhận được phản hồi từ backend. Kiểm tra kết nối, URL LAN và cấu hình CORS rồi thử lại." };
  return { kind: "other", message: error instanceof Error ? error.message : "Không thể tải thông báo." };
}

export async function refreshNotifications() {
  let userId: number;
  try {
    userId = await getCurrentUserId();
  } catch {
    resetNotificationsForUser(null);
    publish({ ...emptySnapshot(null), error: "Vui lòng đăng nhập để xem thông báo.", errorKind: "session" });
    return;
  }

  if (owner !== userId) resetNotificationsForUser(userId);
  if (pending?.userId === userId && pending.generation === generation) return pending.promise;
  const requestGeneration = generation;
  const promise = (async () => {
    publish({ ...snapshot, userId, loading: true, error: "", errorKind: null });
    try {
      const [rows, raw] = await Promise.all([
        kitchenRequest<Omit<AppNotification, "read" | "detectedAt">[]>("notifications"),
        AsyncStorage.getItem("notification-state-v1:" + userId),
      ]);
      if (owner !== userId || generation !== requestGeneration || (await getCurrentUserId().catch(() => null)) !== userId) return;
      let stored: LocalState = { read: [], seen: {} };
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.read) && parsed.seen && typeof parsed.seen === "object") stored = parsed;
        } catch { /* Recover from invalid local state. */ }
      }
      const now = new Date().toISOString();
      const read = new Set([...stored.read, ...local.read]);
      const seen = { ...stored.seen, ...local.seen };
      const items = rows.map((row) => ({ ...row, read: read.has(row.id), detectedAt: seen[row.id] || now }));
      for (const item of items) seen[item.id] = item.detectedAt;
      local = { read: [...read].slice(-1000), seen: Object.fromEntries(Object.entries(seen).slice(-1000)) };
      publish({ userId, items, loading: false, error: "", errorKind: null, unread: items.filter((item) => !item.read).length });
      const content = JSON.stringify(local);
      writes = writes.catch(() => {}).then(() => AsyncStorage.setItem("notification-state-v1:" + userId, content));
      await writes;
    } catch (error) {
      if (owner === userId && generation === requestGeneration) {
        const details = errorDetails(error);
        publish({ ...snapshot, loading: false, error: details.message, errorKind: details.kind });
      }
    }
  })();
  pending = { userId, generation: requestGeneration, promise };
  try { await promise; }
  finally { if (pending?.promise === promise) pending = null; }
}

export async function markNotificationsRead(ids: string[]) {
  const userId = await getCurrentUserId().catch(() => null);
  if (userId === null || userId !== owner || snapshot.userId !== userId) {
    await refreshNotifications();
    return;
  }
  const read = new Set([...local.read, ...ids]);
  local = { ...local, read: [...read].slice(-1000) };
  const items = snapshot.items.map((item) => ({ ...item, read: read.has(item.id) }));
  publish({ ...snapshot, items, unread: items.filter((item) => !item.read).length });
  const content = JSON.stringify(local);
  writes = writes.catch(() => {}).then(() => AsyncStorage.setItem("notification-state-v1:" + userId, content));
  await writes;
  if ((await getCurrentUserId().catch(() => null)) !== userId || owner !== userId) return;
}
