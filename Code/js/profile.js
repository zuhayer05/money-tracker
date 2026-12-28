import { AVATARS } from './config.js';
import { appState } from './state.js';
import { persist } from './storage.js';
import { $ } from './utils.js';
import { applyLang } from './i18n.js';
import { applyCurrencyLabels } from './currency.js';

export function profileInitials() {
  const p = appState.state.profile || {};
  const src = (p.nickname || '').trim() || appState.activeEmail.split('@')[0] || '';
  const letters = Array.from(src.replace(/[^\p{L}\p{N}]/gu, ''))
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return letters || 'ZS';
}

export function paintAvatar(el, avatar, initials, darkVariant = false) {
  const index = avatar !== '' && avatar !== null && avatar !== undefined ? Number(avatar) : -1;
  const a = Number.isInteger(index) && index >= 0 && index < AVATARS.length ? AVATARS[index] : null;
  if (a) {
    const img = document.createElement('img');
    img.src = darkVariant ? a.dark : a.light;
    img.alt = '';
    img.draggable = false;
    el.replaceChildren(img);
    el.style.background = 'transparent';
    el.classList.add('has-emoji');
  } else {
    el.textContent = initials;
    el.style.background = '';
    el.classList.remove('has-emoji');
  }
}

export function renderProfile() {
  const p = appState.state.profile || { nickname: '', avatar: '' };
  paintAvatar(
    $('avatarBadge'),
    p.avatar,
    profileInitials(),
    document.body.classList.contains('dark-mode')
  );
  $('profileName').textContent = (p.nickname || '').trim() || 'Money Tracker';
  $('profileEmail').textContent = appState.activeEmail;
  applyCurrencyLabels();
}

function pmPaint() {
  const nick = $('pmNick').value.trim();
  const src = nick || appState.activeEmail.split('@')[0] || '';
  const ini =
    Array.from(src.replace(/[^\p{L}\p{N}]/gu, ''))
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'ZS';
  paintAvatar($('pmPreview'), appState.pmAvatar, ini);
  $('pmAvatars')
    .querySelectorAll('.pm-av')
    .forEach((b) => b.classList.toggle('sel', b.dataset.av === appState.pmAvatar));
  const first = $('pmAvatars').querySelector('[data-av=""]');
  if (first) first.textContent = ini;
}

export function openProfileModal() {
  const p = appState.state.profile || {};
  $('pmNick').value = p.nickname || '';
  appState.pmAvatar = p.avatar || '';
  $('pmAvatars').innerHTML =
    '<button type="button" class="pm-av" data-av="" aria-label="Initials"></button>' +
    AVATARS.map(
      (a, i) =>
        `<button type="button" class="pm-av" data-av="${i}" aria-label="Avatar ${i + 1}"><img src="${a.light}" alt="" draggable="false"></button>`
    ).join('');
  $('pmAvatars')
    .querySelectorAll('.pm-av')
    .forEach((b) => {
      b.onclick = () => {
        appState.pmAvatar = b.dataset.av;
        pmPaint();
      };
    });
  pmPaint();
  $('profileModal').hidden = false;
  applyLang();
  setTimeout(() => {
    try {
      $('pmNick').focus();
    } catch (_) {}
  }, 30);
}

export function closeProfileModal() {
  $('profileModal').hidden = true;
}

export function initProfile() {
  $('editProfileBtn').addEventListener('click', () => {
    const m = document.querySelector('.profile-menu');
    if (m) m.open = false;
    openProfileModal();
  });
  $('pmNick').addEventListener('input', pmPaint);
  $('pmCancel').onclick = closeProfileModal;
  $('profileModal').addEventListener('click', (e) => {
    if (e.target === $('profileModal')) closeProfileModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('profileModal').hidden) closeProfileModal();
  });
  $('pmNick').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('pmSave').click();
    }
  });
  $('pmSave').onclick = () => {
    appState.state.profile = Object.assign({}, appState.state.profile, {
      nickname: $('pmNick').value.trim().slice(0, 20),
      avatar: appState.pmAvatar,
    });
    persist();
    renderProfile();
    closeProfileModal();
  };
}
