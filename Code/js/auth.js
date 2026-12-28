import { appState, normalizeState, triggerRender } from './state.js';
import { loadLocalState, saveCloudState, persist } from './storage.js';
import { supabaseClient } from './supabase.js';
import { $ } from './utils.js';
import { tr } from './i18n.js';
import { applyTheme } from './theme.js';
import { syncUserDebts } from './debts.js';
import { maybeRefreshDailyRate } from './currency.js';
import { resetAiChatState } from './ai-chat.js';

export function setAuthMessage(msg, isError = false) {
  const box = $('authMessage');
  box.textContent = msg;
  box.style.color = isError ? '#dc5353' : '#718096';
}

export function isDuplicateSignup(data, error) {
  if (error) {
    const code = String(error.code || '').toLowerCase();
    const msg = String(error.message || '');
    return (
      code === 'user_already_exists' ||
      code === 'email_exists' ||
      /already\s*(been\s*)?registered|already\s*exists/i.test(msg)
    );
  }
  return Boolean(
    data &&
      !data.session &&
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
  );
}

export function showDuplicateSignupMessage() {
  const box = $('authMessage');
  box.style.color = '#dc5353';

  const text = document.createElement('span');
  text.textContent = 'Account may already exist. Please log in or reset your password.';

  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.style.marginTop = '8px';

  const loginBtn = document.createElement('button');
  loginBtn.type = 'button';
  loginBtn.className = 'secondary small';
  loginBtn.textContent = 'Log In';
  loginBtn.addEventListener('click', () => {
    const regEmail = $('regEmail') ? $('regEmail').value.trim() : '';
    if (regEmail && !$('authEmail').value.trim()) $('authEmail').value = regEmail;
    showAuthView('login');
    setAuthMessage('');
    if ($('authEmail').value.trim()) $('authPassword').focus();
    else $('authEmail').focus();
  });

  const forgotBtn = document.createElement('button');
  forgotBtn.type = 'button';
  forgotBtn.className = 'secondary small';
  forgotBtn.textContent = 'Forgot Password';
  forgotBtn.addEventListener('click', () => {
    const regEmail = $('regEmail') ? $('regEmail').value.trim() : '';
    $('forgotEmail').value = regEmail || $('authEmail').value.trim();
    showAuthView('forgot');
    setAuthMessage('');
    $('forgotEmail').focus();
  });

  actions.append(loginBtn, forgotBtn);
  box.replaceChildren(text, actions);
}

export function showAuthView(view) {
  const isLogin = view === 'login';
  if ($('authSubtitle')) $('authSubtitle').style.display = isLogin ? '' : 'none';
  $('authForm').style.display = isLogin ? '' : 'none';
  $('forgotLink').parentElement.style.display = isLogin ? 'flex' : 'none';
  $('googleWrap').style.display = isLogin ? '' : 'none';
  if ($('registerPrompt')) $('registerPrompt').style.display = isLogin ? '' : 'none';
  if ($('registerForm')) $('registerForm').style.display = view === 'register' ? 'block' : 'none';
  $('forgotForm').style.display = view === 'forgot' ? 'block' : 'none';
  $('resetForm').style.display = view === 'reset' ? 'block' : 'none';
}

export function showResetForm() {
  appState.recoveryMode = true;
  showAuthView('reset');
  $('appWrap').style.display = 'none';
  $('authGate').style.display = 'flex';
  setAuthMessage('Enter your new password.');
}

export function seedDefaultNickname(state, user) {
  const metaName = String((user && user.user_metadata && user.user_metadata.full_name) || '')
    .trim()
    .slice(0, 20);
  const existingNick = String((state && state.profile && state.profile.nickname) || '').trim();
  if (!existingNick && metaName) {
    state.profile = Object.assign({}, state.profile, { nickname: metaName });
    return true;
  }
  return false;
}

export async function startTracker(session) {
  if (appState.cloudBooting || appState.cloudReady) return;
  appState.cloudBooting = true;
  resetAiChatState();
  appState.activeUserId = session.user.id;
  appState.activeEmail = session.user.email || '';
  appState.KEY = `joha_money_tracker_v1_${appState.activeUserId}`;
  appState.themeKey = `zuhayer_theme_${appState.activeUserId}`;
  appState.state = loadLocalState();
  applyTheme(localStorage.getItem(appState.themeKey) || 'light');
  $('authGate').style.display = 'none';
  $('appWrap').style.display = 'block';
  $('cloudStatus').textContent = tr('Loading cloud…');

  const { data, error } = await supabaseClient
    .from('tracker_user_state')
    .select('data')
    .eq('user_id', appState.activeUserId)
    .maybeSingle();

  if (error) {
    $('cloudStatus').textContent = tr('Database setup needed');
    $('appWrap').style.display = 'none';
    $('authGate').style.display = 'flex';
    setAuthMessage(
      `User-specific database setup is not done. Run the SQL setup and log in again. ${error.message}`,
      true
    );
    appState.cloudBooting = false;
    return;
  }

  if (data && data.data) {
    appState.state = normalizeState(data.data);
    const seeded = seedDefaultNickname(appState.state, session.user);
    localStorage.setItem(appState.KEY, JSON.stringify(appState.state));
    if (seeded) {
      appState.cloudReady = true;
      await saveCloudState();
    }
  } else {
    seedDefaultNickname(appState.state, session.user);
    localStorage.setItem(appState.KEY, JSON.stringify(appState.state));
    appState.cloudReady = true;
    await saveCloudState();
  }

  appState.cloudReady = true;
  syncUserDebts().catch((err) => console.error('Initial debt sync failed:', err));
  maybeRefreshDailyRate({ force: false, persistFn: persist }).catch((err) =>
    console.error('Daily exchange rate refresh failed:', err)
  );
  try {
    triggerRender();
  } catch (err) {
    console.error('render error', err);
    $('cloudStatus').textContent = tr('Render error: ') + err.message;
  }

  if (appState.cloudChannel) await supabaseClient.removeChannel(appState.cloudChannel);
  appState.cloudChannel = supabaseClient
    .channel(`tracker-state-sync-${appState.activeUserId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'tracker_user_state',
        filter: `user_id=eq.${appState.activeUserId}`,
      },
      (payload) => {
        if (payload.new && payload.new.data) {
          appState.state = normalizeState(payload.new.data);
          localStorage.setItem(appState.KEY, JSON.stringify(appState.state));
          triggerRender();
          $('cloudStatus').textContent = tr('Synced from another device');
        }
      }
    )
    .subscribe();

  appState.cloudBooting = false;
}

export async function initAuth() {
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' || appState.recoveryMode) {
      if (session || event === 'PASSWORD_RECOVERY') queueMicrotask(showResetForm);
      return;
    }
    if (session) {
      queueMicrotask(() => startTracker(session));
    } else if (event === 'SIGNED_OUT') {
      resetAiChatState();
      appState.cloudReady = false;
      appState.cloudBooting = false;
      clearTimeout(appState.cloudSaveTimer);
      appState.cloudSaveTimer = null;
      appState.activeUserId = null;
      appState.KEY = 'joha_money_tracker_v1';
      appState.state = loadLocalState();
      if (appState.cloudChannel) {
        supabaseClient.removeChannel(appState.cloudChannel);
        appState.cloudChannel = null;
      }
      $('appWrap').style.display = 'none';
      $('authGate').style.display = 'flex';
    }
  });

  // Remember only the email address; never store the password.
  try {
    const savedEmail = localStorage.getItem('moneyTrackerRememberedEmail') || '';
    if (savedEmail) {
      $('authEmail').value = savedEmail;
      $('rememberMe').checked = true;
    }
  } catch (_) {}

  $('rememberMe').addEventListener('change', () => {
    if (!$('rememberMe').checked) {
      try {
        localStorage.removeItem('moneyTrackerRememberedEmail');
      } catch (_) {}
    }
  });

  $('togglePasswordBtn').addEventListener('click', () => {
    const field = $('authPassword');
    const btn = $('togglePasswordBtn');
    const show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    btn.innerHTML = show
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8"></path><path d="M9.9 5.2A10.8 10.8 0 0112 5c6.4 0 10 7 10 7a16 16 0 01-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10 10 0 004-.8"></path></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.setAttribute('aria-pressed', String(show));
  });

  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      if ($('rememberMe').checked) {
        localStorage.setItem('moneyTrackerRememberedEmail', $('authEmail').value.trim());
      } else {
        localStorage.removeItem('moneyTrackerRememberedEmail');
      }
    } catch (_) {}
    setAuthMessage('Logging in…');
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: $('authEmail').value.trim(),
      password: $('authPassword').value,
    });
    if (error) setAuthMessage(error.message, true);
  });

  $('signUpBtn').onclick = () => {
    $('regEmail').value = $('authEmail').value.trim();
    showAuthView('register');
    setAuthMessage('');
    $('regName').focus();
  };

  $('regBackBtn').onclick = () => {
    showAuthView('login');
    setAuthMessage('');
  };

  $('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = $('regName').value.trim();
    const email = $('regEmail').value.trim();
    const password = $('regPassword').value;
    const confirmPassword = $('regPasswordConfirm').value;

    if (!fullName) {
      return setAuthMessage('Please enter your full name.', true);
    }
    if (!email || password.length < 6) {
      return setAuthMessage('Enter an email and a password of at least 6 characters.', true);
    }
    if (password !== confirmPassword) {
      return setAuthMessage('The two passwords do not match.', true);
    }

    const btn = $('regSubmitBtn');
    btn.disabled = true;
    setAuthMessage('Creating account…');
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (isDuplicateSignup(data, error)) {
        showDuplicateSignupMessage();
      } else if (error) {
        setAuthMessage(error.message, true);
      } else if (data && data.session) {
        setAuthMessage('Account created. Logging in…');
      } else {
        $('authEmail').value = email;
        $('authPassword').value = '';
        showAuthView('login');
        setAuthMessage('Confirmation email sent. Verify your email before logging in.');
        $('authPassword').focus();
      }
    } finally {
      btn.disabled = false;
    }
  });

  $('forgotLink').onclick = (e) => {
    e.preventDefault();
    $('forgotEmail').value = $('authEmail').value.trim();
    showAuthView('forgot');
    setAuthMessage('');
    $('forgotEmail').focus();
  };

  $('googleBtn').onclick = async () => {
    setAuthMessage('Redirecting to Google…');
    const redirectTo = location.href.split('#')[0].split('?')[0];
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) setAuthMessage(error.message, true);
  };

  $('forgotBackBtn').onclick = () => {
    showAuthView('login');
    setAuthMessage('');
  };

  $('forgotForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('forgotEmail').value.trim();
    if (!email) return setAuthMessage('Please enter your email.', true);
    const btn = $('forgotSendBtn');
    btn.disabled = true;
    setAuthMessage('Sending reset link…');
    const redirectTo = location.href.split('#')[0].split('?')[0];
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
    btn.disabled = false;
    if (error) setAuthMessage(error.message, true);
    else {
      setAuthMessage(
        'If this email has an account, a password reset link has been sent. Check your inbox (and spam folder), then click the link to set a new password.'
      );
    }
  });

  $('resetForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const p1 = $('newPassword').value;
    const p2 = $('newPassword2').value;
    if (p1.length < 6) return setAuthMessage('Password must be at least 6 characters.', true);
    if (p1 !== p2) return setAuthMessage('The two passwords do not match.', true);
    setAuthMessage('Saving…');
    const { error } = await supabaseClient.auth.updateUser({ password: p1 });
    if (error) return setAuthMessage(error.message, true);
    history.replaceState(null, '', location.pathname);
    appState.recoveryMode = false;
    showAuthView('login');
    $('newPassword').value = '';
    $('newPassword2').value = '';
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (session) {
      setAuthMessage('Password updated. Logging in…');
      startTracker(session);
    } else {
      setAuthMessage('Password updated. Please log in with your new password.');
    }
  });

  $('logoutBtn').onclick = async () => {
    await supabaseClient.auth.signOut();
  };

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  if (appState.recoveryMode && session) {
    showResetForm();
    return;
  }
  if (appState.recoveryExpired) {
    $('authGate').style.display = 'flex';
    $('appWrap').style.display = 'none';
    setAuthMessage(
      'This reset link has expired. Enter your email and press "Forgot password?" again.',
      true
    );
    history.replaceState(null, '', location.pathname);
    return;
  }
  if (session) {
    await startTracker(session);
  } else {
    $('authGate').style.display = 'flex';
    $('appWrap').style.display = 'none';
    applyTheme('light');
  }
}
