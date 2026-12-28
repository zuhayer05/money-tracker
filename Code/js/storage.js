import { appState, normalizeState } from './state.js';
import { supabaseClient } from './supabase.js';
import { $ } from './utils.js';
import { tr } from './i18n.js';

let syncDebtsFn = async () => {};

export function setSyncDebtsFn(fn) {
  syncDebtsFn = fn;
}

export function loadLocalState() {
  try {
    const d = JSON.parse(localStorage.getItem(appState.KEY)) || {};
    d.settings = d.settings || { income: 0, rate: 20, goal: 0 };
    d.settings.incomeCurrency = d.settings.incomeCurrency || 'RMB';
    d.transactions = d.transactions || [];
    d.monthRates = d.monthRates || {};
    return normalizeState(d);
  } catch (_) {
    return {
      settings: { income: 0, rate: 20, goal: 0, incomeCurrency: 'RMB' },
      monthRates: {},
      transactions: [],
      profile: { nickname: '', avatar: '', mainCur: 'RMB', secondCur: 'BDT' },
    };
  }
}

export async function saveCloudState() {
  if (!appState.cloudReady) return;
  const userId = appState.activeUserId;
  const snapshot = JSON.parse(JSON.stringify(appState.state));
  if (!userId) return;
  $('cloudStatus').textContent = tr('Saving…');
  clearTimeout(appState.cloudSaveTimer);
  appState.cloudSaveTimer = setTimeout(async () => {
    if (!appState.cloudReady || appState.activeUserId !== userId) return;
    try {
      const { error } = await supabaseClient
        .from('tracker_user_state')
        .upsert(
          { user_id: userId, data: snapshot, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' }
        );
      if (error) throw error;
      if (appState.cloudReady && appState.activeUserId === userId) {
        $('cloudStatus').textContent = tr('Cloud synced');
      }
    } catch (error) {
      if (appState.cloudReady && appState.activeUserId === userId) {
        $('cloudStatus').textContent = tr('Cloud sync error');
        console.error(error);
        alert(tr('Cloud-এ সেভ হয়নি:') + ' ' + error.message);
      }
    }
  }, 250);
}

export function persist() {
  localStorage.setItem(appState.KEY, JSON.stringify(appState.state));
  if (appState.cloudReady) {
    saveCloudState();
    syncDebtsFn().catch((err) => {
      console.error('Debt sync failed:', err);
      $('cloudStatus').textContent = 'Debt sync error';
    });
  }
}
