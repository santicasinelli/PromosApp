import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
export const base = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const configured = !!(base && url && key);
const storage = {
  async getItem(k: string) {
    const n = Number(await SecureStore.getItemAsync(k));
    if (!n) return null;
    const arr = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(k + '.' + i)));
    return arr.some((v) => v === null) ? null : arr.join('');
  },
  async removeItem(k: string) {
    const n = Number(await SecureStore.getItemAsync(k));
    await SecureStore.deleteItemAsync(k);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(k + '.' + i);
  },
  async setItem(k: string, v: string) {
    await storage.removeItem(k);
    const arr = v.match(/[\s\S]{1,480}/gu) || [];
    for (const [i, val] of arr.entries()) await SecureStore.setItemAsync(k + '.' + i, val);
    await SecureStore.setItemAsync(k, String(arr.length));
  },
};
export const supa = createClient(url || 'https://localhost.invalid', key || 'sin-configurar', {
  auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
export async function api(path: string, body?: any, method?: string) {
  const token = (await supa.auth.getSession()).data.session?.access_token;
  const r = await fetch(base + '/api/' + path, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await r.json();
  if (!r.ok) throw Error(json.error || 'No se pudo completar');
  return json;
}
export const call = (action: string, data: any = {}) => api('plataforma/' + action, data);
export async function push() {
  const projectId = Constants.easConfig?.projectId;
  if (!projectId || Constants.executionEnvironment === 'storeClient')
    throw Error('Necesitás un Development Build con EAS configurado');
  const n = await import('expo-notifications');
  if (Platform.OS === 'android')
    await n.setNotificationChannelAsync('promos', {
      name: 'Promos',
      importance: n.AndroidImportance.DEFAULT,
    });
  if (!(await n.requestPermissionsAsync()).granted) throw Error('Sin permiso para notificaciones');
  await call('push', { token: (await n.getExpoPushTokenAsync({ projectId })).data });
}
