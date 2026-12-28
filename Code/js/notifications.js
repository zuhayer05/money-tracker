import { VAPID_PUBLIC_KEY } from './config.js';
import { appState } from './state.js';
import { supabaseClient } from './supabase.js';
import { $ } from './utils.js';

function urlBase64ToUint8Array(base64String) {
  const normalized = String(base64String || '')
    .trim()
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+$/.test(normalized)) {
    throw new Error('The VAPID public key contains invalid characters.');
  }
  const padding = '='.repeat((4 - (normalized.length % 4)) % 4);
  const raw = atob(normalized + padding);
  const bytes = Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
  // A valid uncompressed P-256 VAPID public key is exactly 65 bytes and starts with 0x04.
  if (bytes.length !== 65 || bytes[0] !== 4) {
    throw new Error(
      'The VAPID public key is invalid. Check that the complete Public Key was copied correctly.'
    );
  }
  return bytes;
}

function sameBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export async function enablePushNotifications() {
  const status = $('notificationStatus');
  const btn = $('enableNotifications');
  try {
    if (!appState.activeUserId || !appState.cloudReady) {
      throw new Error('Please log in to your account first.');
    }
    if (
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      throw new Error('Push notifications are not supported by this browser.');
    }
    if (!VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.includes('PASTE_')) {
      throw new Error(
        'Add your public VAPID key to the VAPID_PUBLIC_KEY setting in js/config.js.'
      );
    }
    btn.disabled = true;
    status.textContent = 'Enabling notifications…';
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('Notification permission was not granted.');
    }
    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    let subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      const currentKey = subscription.options && subscription.options.applicationServerKey;
      if (!sameBytes(currentKey, applicationServerKey)) {
        await subscription.unsubscribe();
        subscription = null;
      }
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    }
    const json = subscription.toJSON();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const { error } = await supabaseClient.from('push_subscriptions').upsert(
      {
        user_id: appState.activeUserId,
        endpoint: json.endpoint,
        p256dh: json.keys && json.keys.p256dh,
        auth: json.keys && json.keys.auth,
        timezone,
      },
      { onConflict: 'endpoint' }
    );
    if (error) throw error;
    status.textContent = `✅ Notifications enabled. Time zone: ${timezone}`;
  } catch (err) {
    console.error('Push notification setup failed:', err);
    status.textContent = `Error: ${err.message || String(err)}`;
    alert(`Notification setup: ${err.message || String(err)}`);
  } finally {
    btn.disabled = false;
  }
}

export function initNotifications() {
  $('enableNotifications').addEventListener('click', enablePushNotifications);
}
