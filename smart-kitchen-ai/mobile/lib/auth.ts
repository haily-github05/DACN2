// Chức năng: Quản lý phiên đăng nhập và tài khoản hiện tại trên thiết bị.

import AsyncStorage from "@react-native-async-storage/async-storage";

const AUTH_KEY = "authUser";
let revision = 0;
let sessionUser: AuthUser | null = null;

export type AuthUser = {
  token?: string;
  sessionToken?: string;
  user_id: number;
  full_name: string;
  phone: string | null;
  email?: string | null;
};

export async function saveAuthUser(
  user: AuthUser,
  remember = true,
): Promise<void> {
  const userId = Number(user.user_id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error("user_id không hợp lệ");
  }

  const previousUser = await getAuthUser();
  revision++;
  sessionUser = {
    ...user,
    user_id: userId,
  };

  if (remember) {
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(sessionUser));
  } else {
    await AsyncStorage.removeItem(AUTH_KEY);
  }
  if (Number(previousUser?.user_id) !== userId) {
    const { resetNotificationsForUser } = await import("./notificationsStore");
    resetNotificationsForUser(userId);
  }
}

export async function getAuthUser(): Promise<AuthUser | null> {
  if (sessionUser) return sessionUser;

  try {
    const version = revision;
    const saved = await AsyncStorage.getItem(AUTH_KEY);
    if (version !== revision) return sessionUser;

    if (!saved) return null;

    const user = JSON.parse(saved) as AuthUser;

    if (
      !Number.isSafeInteger(Number(user.user_id)) ||
      Number(user.user_id) <= 0
    ) {
      return null;
    }
    sessionUser = user;

    return user;
  } catch {
    return null;
  }
}

export async function sessionHeaders(): Promise<Record<string, string>> {
  const user = await getAuthUser();
  const token = user?.token || user?.sessionToken;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getCurrentUserId(): Promise<number> {
  const user = await getAuthUser();

  if (!user) {
    throw new Error("Bạn chưa đăng nhập");
  }

  return Number(user.user_id);
}

export async function logoutUser(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_KEY);
  revision++;
  sessionUser = null;
  const { resetNotificationsForUser } = await import("./notificationsStore");
  resetNotificationsForUser(null);
  const keys = await AsyncStorage.getAllKeys();
  const scans = keys.filter(key => key.startsWith("scan-result:"));
  if (scans.length) await AsyncStorage.multiRemove(scans);
}
