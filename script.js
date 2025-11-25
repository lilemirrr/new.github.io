/* script.js
   Hem kullanıcı (index.html) hem de admin (adminpanel.html) için ortak logic içerir.
   Sayfaya göre initApp() veya initAdmin() çağrılır.
*/

(function(){
  // ########################### SABİTLER ###########################
  const USERS_KEY = 'bio_users_v9';
  const LOGGED_IN_KEY = 'bio_logged_in_user_v9';
  const ADMIN_LOGGED_IN_KEY = 'bio_admin_logged_in_v9';
  const ADMIN_PASSWORD = '123456E';
  const PRICE = 0.10;
  const COOLDOWN_MS = 1500;
  const DEFAULT_MIN_WITHDRAWAL = 60.00;
  const DEFAULT_DAILY_CLICK_LIMIT = 100;
  const DEFAULT_DAILY_EARNINGS_LIMIT = 20.00;
  const SETTINGS_KEY = 'bio_settings_v9';

  // ########################### GENEL YARDIMCILAR ###########################
  function getUsers() {
    try {
      const stored = localStorage.getItem(USERS_KEY);
      const obj = stored ? JSON.parse(stored) : {};
      Object.keys(obj).forEach(k => {
        const u = obj[k] || {};
        if (typeof u.role !== 'string') u.role = 'user';
        if (!Array.isArray(u.withdrawalRequests)) u.withdrawalRequests = [];
        u.balance = typeof u.balance === 'number' ? u.balance : (u.balance ? parseFloat(String(u.balance).replace(/[^\d.-]/g,'')) || 0 : 0);
        u.clicks = typeof u.clicks === 'number' ? u.clicks : (u.clicks ? parseInt(u.clicks,10) || 0 : 0);
        u.dailyClicks = typeof u.dailyClicks === 'number' ? u.dailyClicks : (u.dailyClicks ? parseInt(u.dailyClicks,10) || 0 : 0);
        u.dailyEarnings = typeof u.dailyEarnings === 'number' ? u.dailyEarnings : (u.dailyEarnings ? parseFloat(u.dailyEarnings) || 0 : 0);
        if (!u.dailyDate) u.dailyDate = todayDateKey();
        if (typeof u.premium !== 'boolean') u.premium = !!u.premium;
        if (typeof u.isBanned !== 'boolean') u.isBanned = !!u.isBanned;
        if (typeof u.appliedCoupon !== 'string') u.appliedCoupon = u.appliedCoupon ? String(u.appliedCoupon) : '';
        if (!u.activeCoupon) u.activeCoupon = null;
        obj[k] = u;
      });
      return obj;
    } catch (e) {
      console.error("Kullanıcı verisi yüklenirken hata oluştu:", e);
      return {};
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (e) {
      console.error("Kullanıcı verisi kaydedilirken hata oluştu:", e);
    }
  }

  function getLoggedInUser() {
    const username = localStorage.getItem(LOGGED_IN_KEY);
    if (!username) return null;
    const users = getUsers();
    return users[username] || null;
  }

  function setLoggedInUser(user) {
      localStorage.setItem(LOGGED_IN_KEY, user ? user.username : '');
  }

  function getSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed) {
        const defaults = {
          dailyClickLimit: DEFAULT_DAILY_CLICK_LIMIT,
          dailyEarningsLimit: DEFAULT_DAILY_EARNINGS_LIMIT,
          minWithdrawalAmount: DEFAULT_MIN_WITHDRAWAL,
          coupons: [],
          maintenance: { enabled: false, reason: '', since: null },
          announcements: []
        };
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(defaults));
        return defaults;
      }
      if (typeof parsed.dailyClickLimit !== 'number') parsed.dailyClickLimit = DEFAULT_DAILY_CLICK_LIMIT;
      if (typeof parsed.dailyEarningsLimit !== 'number') parsed.dailyEarningsLimit = DEFAULT_DAILY_EARNINGS_LIMIT;
      if (typeof parsed.minWithdrawalAmount !== 'number') parsed.minWithdrawalAmount = DEFAULT_MIN_WITHDRAWAL;
      if (!Array.isArray(parsed.coupons)) parsed.coupons = [];
      if (!parsed.maintenance) parsed.maintenance = { enabled: false, reason: '', since: null };
      if (!Array.isArray(parsed.announcements)) parsed.announcements = [];
      return parsed;
    } catch (e) {
      console.error("Ayarlar yüklenirken hata:", e);
      return {
        dailyClickLimit: DEFAULT_DAILY_CLICK_LIMIT,
        dailyEarningsLimit: DEFAULT_DAILY_EARNINGS_LIMIT,
        minWithdrawalAmount: DEFAULT_MIN_WITHDRAWAL,
        coupons: [],
        maintenance: { enabled: false, reason: '', since: null },
        announcements: []
      };
    }
  }

  function saveSettings(s) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { console.error("Ayarlar kaydedilirken hata:", e); }
  }

  function getMinWithdrawalAmount() { const s = getSettings(); return typeof s.minWithdrawalAmount === 'number' ? s.minWithdrawalAmount : DEFAULT_MIN_WITHDRAWAL; }
  function getDefaultDailyClickLimit(){ return getSettings().dailyClickLimit || DEFAULT_DAILY_CLICK_LIMIT; }
  function getDefaultDailyEarningsLimit(){ return getSettings().dailyEarningsLimit || DEFAULT_DAILY_EARNINGS_LIMIT; }
  function isMaintenanceActive(){ const s = getSettings(); return !!(s.maintenance && s.maintenance.enabled); }
  function getMaintenanceInfo(){ const s = getSettings(); return s.maintenance || { enabled:false, reason:'', since:null }; }

  function formatMoney(n){ return '$' + Number(n || 0).toFixed(2); }
  function pulse(el){ if (!el || !el.animate) return; el.animate([{ transform:'scale(1)' },{ transform:'scale(1.07)', opacity:0.95 },{ transform:'scale(1)' }],{ duration:260, easing:'cubic-bezier(.2,.8,.2,1)' }); }

  function todayDateKey(){ return new Date().toISOString().slice(0,10); }

  // IBAN helpers (shared)
  const IBAN_REGEX = /^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/i;
  const TR_IBAN_REGEX = /^TR\d{24}$/i;
  function normalizeIban(raw){ return raw ? raw.replace(/\s+/g, '').toUpperCase() : ''; }
  function prettyIban(raw){
    const s = normalizeIban(raw);
    if (s.length === 0) return '';
    let formatted = s.match(/.{1,4}/g).join(' ');
    return formatted.trim();
  }
  function ibanMod97(iban) {
    const rearranged = iban.slice(4) + iban.slice(0,4);
    let expanded = '';
    for (let i=0;i<rearranged.length;i++){
      const ch = rearranged[i];
      if (ch >= 'A' && ch <= 'Z') {
        expanded += (ch.charCodeAt(0) - 55).toString();
      } else {
        expanded += ch;
      }
    }
    let remainder = 0;
    let str = expanded;
    while (str.length) {
      const piece = (remainder.toString() + str.slice(0, 9));
      remainder = parseInt(piece, 10) % 97;
      str = str.slice(9);
    }
    return remainder === 1;
  }
  function validateIban(raw){
    const n = normalizeIban(raw);
    if (!n) return false;
    if (n.startsWith('TR')) {
        if (!TR_IBAN_REGEX.test(n)) return false;
        if (n.length !== 26) return false;
        try { return ibanMod97(n); } catch(e) { return false; }
    }
    if (!IBAN_REGEX.test(n) || n.length < 15 || n.length > 34) return false;
    try { return ibanMod97(n); } catch(e) { return false; }
  }

  // announcements
  function getAnnouncements(){ const s = getSettings(); return Array.isArray(s.announcements) ? s.announcements : []; }
  function saveAnnouncements(arr){ const s = getSettings(); s.announcements = arr; saveSettings(s); }
  function generateId(prefix=''){ return prefix + Date.now().toString(36) + Math.random().toString(36).substring(2,8); }
  function localUserKey() {
    const u = getLoggedInUser();
    if (u && u.username) return u.username;
    let deviceId = localStorage.getItem('bio_device_id_v1');
    if (!deviceId) { deviceId = 'dev_' + generateId(); localStorage.setItem('bio_device_id_v1', deviceId); }
    return deviceId;
  }

  // coupon helpers
  function findCoupon(code){
    if (!code) return null;
    const s = getSettings();
    return s.coupons.find(c => c.code.toUpperCase() === code.toUpperCase()) || null;
  }
  function isCouponValid(coupon){
    if (!coupon) return false;
    if (coupon.uses !== null && typeof coupon.uses === 'number' && coupon.uses <= 0) return false;
    return true;
  }

  // ########################### TOAST Utility ###########################
  function showToast(message, isSuccess = true, timeout = 3800) {
    const toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) return;
    const t = document.createElement('div');
    t.className = 'toast ' + (isSuccess ? 'success' : 'error');
    t.innerHTML = `<div style="font-size:1.2rem">${isSuccess ? '✅' : '⚠️'}</div><div style="flex:1">${message}</div>`;
    toastContainer.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity .25s, transform .25s';
      t.style.opacity = '0';
      t.style.transform = 'translateY(10px)';
      setTimeout(() => t.remove(), 300);
    }, timeout);
  }

  // ########################### SHARED USER HELPERS ###########################
  function ensureUserFields(user) {
    if (!user) return;
    if (typeof user.role !== 'string') user.role = 'user';
    if (typeof user.appliedCoupon !== 'string') user.appliedCoupon = '';
    if (!user.withdrawalRequests) user.withdrawalRequests = [];
    if (typeof user.activeCoupon === 'undefined') user.activeCoupon = null;
  }
  function ensureDailyFields(user) {
    if (!user) return;
    if (!user.dailyDate) user.dailyDate = todayDateKey();
    if (typeof user.dailyClicks !== 'number') user.dailyClicks = 0;
    if (typeof user.dailyEarnings !== 'number') user.dailyEarnings = 0;
    if (typeof user.premium !== 'boolean') user.premium = false;
  }
  function resetDailyIfNeeded(user) {
    if (!user) return;
    const users = getUsers();
    ensureDailyFields(user);
    const today = todayDateKey();
    if (user.dailyDate !== today) {
      user.dailyDate = today;
      user.dailyClicks = 0;
      user.dailyEarnings = 0;
      users[user.username] = user;
      saveUsers(users);
    }
  }
  function calculateMoney(user){ return Number(user.balance || 0); }
  function getUserLimits(user){
    if (user && user.premium) return { clickLimit: Infinity, earnLimit: Infinity, isUnlimited: true };
    return { clickLimit: getDefaultDailyClickLimit(), earnLimit: getDefaultDailyEarningsLimit(), isUnlimited: false };
  }

  function clearExpiredUserCoupon(user) {
    if (!user || !user.activeCoupon) return;
    if (user.activeCoupon.expiresAt && user.activeCoupon.expiresAt <= Date.now()) {
      saveUserSpecificData('activeCoupon', null);
    }
  }

  function saveUserSpecificData(key, value) {
      const user = getLoggedInUser();
      if (!user) return;
      let users = getUsers();
      if (!users[user.username]) return;
      users[user.username][key] = value;
      saveUsers(users);
      setLoggedInUser(users[user.username]);
  }

  // ########################### APP (index.html) INIT ###########################
  function initApp(){
    // Query elements used by app
    const appView = document.getElementById('appView');
    const mainContent = document.getElementById('mainContent');
    const authView = document.getElementById('authView');

    const clickCountEl = document.getElementById('clickCount');
    const moneyEl = document.getElementById('moneyEarned');
    const clickBtn = document.getElementById('clickBtn');
    const cooldownText = document.getElementById('cooldownText');
    const displayName = document.getElementById('displayName');
    const avatar = document.getElementById('avatar');
    const statusDesc = document.getElementById('statusDesc');
    const logoutBtn = document.getElementById('logoutBtn');
    const logoutUsername = document.getElementById('logoutUsername');
    const clickFill = document.getElementById('clickFill');
    const earnFill = document.getElementById('earnFill');
    const clickRemainText = document.getElementById('clickRemainText');
    const earnRemainText = document.getElementById('earnRemainText');
    const limitBadge = document.getElementById('limitBadge');
    const profilePremiumBadge = document.getElementById('profilePremiumBadge');
    const activeCouponArea = document.getElementById('activeCouponArea');

    const authTitle = document.getElementById('authTitle');
    const authForm = document.getElementById('authForm');
    const authUsernameInput = document.getElementById('authUsername');
    const authPasswordInput = document.getElementById('authPassword');
    const authSubmitBtn = document.getElementById('authSubmitBtn');
    const authMessage = document.getElementById('authMessage');
    const switchText = document.getElementById('switchText');

    const firstNameInput = document.getElementById('firstname');
    const lastNameInput = document.getElementById('lastname');
    const bankSelect = document.getElementById('bankSelect');
    const ibanInput = document.getElementById('ibanInput');
    const ibanInvalid = document.getElementById('ibanInvalid');
    const clearIbanBtn = document.getElementById('clearIban');
    const withdrawBtn = document.getElementById('withdrawBtn');
    const couponInput = document.getElementById('couponInput');
    const applyCouponBtn = document.getElementById('applyCouponBtn');
    const couponInfo = document.getElementById('couponInfo');
    const minWithdrawalText = document.getElementById('minWithdrawalText');
    const successOverlay = document.getElementById('successOverlay');
    const successDetails = document.getElementById('successDetails');
    const toastContainer = document.getElementById('toastContainer');
    const maintenanceBanner = document.getElementById('maintenanceBanner');
    const maintenanceReasonText = document.getElementById('maintenanceReasonText');
    const maintenanceSinceText = document.getElementById('maintenanceSinceText');
    const closeMaintBannerBtn = document.getElementById('closeMaintBannerBtn');
    const announcementBanner = document.getElementById('announcementBanner');
    const announcementTitleText = document.getElementById('announcementTitleText');
    const announcementMsgText = document.getElementById('announcementMsgText');
    const closeAnnouncementBtn = document.getElementById('closeAnnouncementBtn');

    // coupon list render area (shared, shown in admin but also need renderCouponsList to avoid errors)
    const couponList = document.getElementById('couponList');

    let authMode = 'login';
    let isCooldown = false;
    let maintBannerHidden = false;

    function showMessage(el, text, isSuccess) {
      if (!el) return;
      el.textContent = text;
      el.style.display = text ? 'block' : 'none';
      el.className = 'message ' + (isSuccess ? 'success' : 'error');
      if (el.id === 'authMessage') {
          el.style.background = isSuccess ? 'rgba(0, 255, 140, 0.06)' : 'rgba(255, 64, 128, 0.06)';
          el.style.color = isSuccess ? 'var(--accent-success)' : 'var(--accent-danger)';
          el.style.padding = '12px';
          el.style.borderRadius = '8px';
          el.style.fontWeight = '600';
      }
    }

    // render maintenance & announcements helpers
    function renderMaintenanceBanner() {
      const info = getMaintenanceInfo();
      if (info.enabled && !maintBannerHidden) {
        maintenanceReasonText.textContent = info.reason || 'Planlı bakım';
        maintenanceSinceText.textContent = info.since ? `Başladı: ${new Date(info.since).toLocaleString()}` : '';
        if (maintenanceBanner) maintenanceBanner.style.display = 'flex';
      } else {
        if (maintenanceBanner) maintenanceBanner.style.display = 'none';
      }
    }

    function renderAnnouncementsInApp() {
      const anns = getAnnouncements();
      if (!announcementBanner) return;
      if (!anns || anns.length === 0) {
        announcementBanner.style.display = 'none';
        return;
      }
      const now = Date.now();
      const visible = anns.filter(a => a.visible && (!a.expiresAt || a.expiresAt > now)).sort((a,b) => {
        if (a.sticky === b.sticky) return new Date(b.createdAt) - new Date(a.createdAt);
        return a.sticky ? -1 : 1;
      });
      if (!visible || visible.length === 0) {
        announcementBanner.style.display = 'none';
        return;
      }
      const ann = visible[0];
      const hideKey = `announcement_hidden_${ann.id}_${localUserKey()}`;
      if (localStorage.getItem(hideKey) === 'true') {
        announcementBanner.style.display = 'none';
        return;
      }
      announcementTitleText.textContent = ann.title;
      announcementMsgText.textContent = ann.message;
      announcementBanner.style.display = 'flex';
    }

    if (closeMaintBannerBtn) closeMaintBannerBtn.addEventListener('click', () => { maintBannerHidden = true; if (maintenanceBanner) maintenanceBanner.style.display = 'none'; });
    if (closeAnnouncementBtn) closeAnnouncementBtn.addEventListener('click', () => {
      const anns = getAnnouncements();
      if (!anns || anns.length === 0) { if (announcementBanner) announcementBanner.style.display = 'none'; return; }
      const now = Date.now();
      const visible = anns.filter(a => a.visible && (!a.expiresAt || a.expiresAt > now)).sort((a,b) => {
        if (a.sticky === b.sticky) return new Date(b.createdAt) - new Date(a.createdAt);
        return a.sticky ? -1 : 1;
      });
      if (!visible || visible.length === 0) { if (announcementBanner) announcementBanner.style.display = 'none'; return; }
      const ann = visible[0];
      const hideKey = `announcement_hidden_${ann.id}_${localUserKey()}`;
      localStorage.setItem(hideKey, 'true');
      announcementBanner.style.display = 'none';
    });

    // AUTH / REGISTER
    async function hashPassword(password) {
      if (!password) return '';
      const enc = new TextEncoder();
      const data = enc.encode(password);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    window.switchAuthMode = () => {
      authMode = authMode === 'login' ? 'register' : 'login';
      if (authTitle) authTitle.textContent = authMode === 'login' ? 'Kullanıcı Girişi' : 'Yeni Hesap Oluştur';
      if (authSubmitBtn) authSubmitBtn.textContent = authMode === 'login' ? 'Giriş Yap' : 'Kayıt Ol';
      if (switchText) switchText.innerHTML = authMode === 'login'
        ? 'Hesabınız yok mu? <button type="button" onclick="window.switchAuthMode()">Kayıt Ol</button>'
        : 'Zaten hesabınız var mı? <button type="button" onclick="window.switchAuthMode()">Giriş Yap</button>';
      if (authMessage) showMessage(authMessage, '', false);
    };

    if (authForm) {
      authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = (authUsernameInput ? authUsernameInput.value.trim() : '');
        const password = (authPasswordInput ? authPasswordInput.value.trim() : '');

        if (username.length < 3 || password.length < 6) {
          if (authMessage) showMessage(authMessage, 'Kullanıcı adı (min 3) ve şifre (min 6) karakter olmalıdır.', false);
          return;
        }

        if (authMode === 'register') {
          await registerUser(username, password);
        } else {
          await loginUser(username, password);
        }
      });
    }

    async function registerUser(username, password) {
      let users = getUsers();
      if (users[username]) {
        if (authMessage) showMessage(authMessage, 'Bu kullanıcı adı zaten alınmış.', false);
        return;
      }
      const pwdHash = await hashPassword(password);
      users[username] = {
        username: username,
        passwordHash: pwdHash,
        balance: 0.00,
        clicks: 0,
        isBanned: false,
        firstname: '', lastname: '', bank: '', iban: '',
        withdrawalRequests: [],
        dailyDate: todayDateKey(),
        dailyClicks: 0,
        dailyEarnings: 0,
        premium: false,
        premiumSince: null,
        role: 'user',
        appliedCoupon: '',
        activeCoupon: null
      };
      saveUsers(users);
      if (authMessage) showMessage(authMessage, 'Kayıt başarılı! Şimdi giriş yapabilirsiniz.', true);
      switchAuthMode();
    }

    async function loginUser(username, password) {
      const users = getUsers();
      const user = users[username];

      if (!user) {
        if (authMessage) showMessage(authMessage, 'Kullanıcı adı veya şifre yanlış.', false);
        return;
      }
      if (user.isBanned) {
        if (authMessage) showMessage(authMessage, 'Hesabınız yasaklanmıştır. Erişim engellendi.', false);
        return;
      }
      if (user.passwordHash) {
        const providedHash = await hashPassword(password);
        if (providedHash !== user.passwordHash) {
          if (authMessage) showMessage(authMessage, 'Kullanıcı adı veya şifre yanlış.', false);
          return;
        }
      } else if (user.password) {
        if (user.password !== password) {
          if (authMessage) showMessage(authMessage, 'Kullanıcı adı veya şifre yanlış.', false);
          return;
        }
        user.passwordHash = await hashPassword(password);
        delete user.password;
        users[username] = user;
        saveUsers(users);
      } else {
        if (authMessage) showMessage(authMessage, 'Hatalı giriş bilgileri.', false);
        return;
      }

      ensureDailyFields(user);
      ensureUserFields(user);
      saveUsers(users);

      setLoggedInUser(user);
      showToast('Giriş başarılı', true);
      navigate();
    }

    function navigate() {
      const user = getLoggedInUser();
      if (user) {
        ensureDailyFields(user);
        ensureUserFields(user);
        resetDailyIfNeeded(user);
        if (mainContent) mainContent.style.display = 'grid';
        if (authView) authView.style.display = 'none';
        // fill form data
        if (firstNameInput) firstNameInput.value = user.firstname || '';
        if (lastNameInput) lastNameInput.value = user.lastname || '';
        if (bankSelect) bankSelect.value = user.bank || '';
        if (ibanInput) ibanInput.value = prettyIban(user.iban || '');
        if (couponInput) couponInput.value = user.appliedCoupon || '';
        renderApp(user);
        render();
      } else {
        if (mainContent) mainContent.style.display = 'none';
        if (authView) authView.style.display = 'block';
      }
    }

    function renderApp(user) {
      if (!user) return;
      if (displayName) displayName.textContent = user.username;
      if (logoutUsername) logoutUsername.textContent = user.username;
      const initials = user.username.substring(0, 2).toUpperCase() || 'US';
      if (avatar) avatar.textContent = initials;

      if (user.firstname || user.lastname) {
        if (displayName) displayName.textContent = user.firstname + (user.firstname && user.lastname ? ' ' : '') + user.lastname;
        const initial1 = user.firstname ? user.firstname[0].toUpperCase() : '';
        const initial2 = user.lastname ? user.lastname[0].toUpperCase() : '';
        if (avatar) avatar.textContent = (initial1 + initial2) || initials;
      }

      if (user.isBanned) {
        if (statusDesc) statusDesc.innerHTML = `<strong style="color: var(--accent-danger);">Yasaklı Hesap.</strong> Tıklama ve çekim işlemleri kapalıdır.`;
        if (clickBtn) { clickBtn.setAttribute('data-banned', 'true'); clickBtn.disabled = true; }
        if (withdrawBtn) withdrawBtn.disabled = true;
      } else {
        if (statusDesc) statusDesc.innerHTML = 'Giriş Başarılı. Yeni bir tıklama yapmaya hazırsınız.';
        if (clickBtn) { clickBtn.setAttribute('data-banned', 'false'); }
      }

      const limits = getUserLimits(user);
      if (limitBadge) {
        if (limits.isUnlimited) limitBadge.textContent = `Günlük Limit: SINIRSIZ (PREMIUM)`;
        else limitBadge.textContent = `Günlük Limit: ${limits.clickLimit} tıklama / ${formatMoney(limits.earnLimit)}`;
      }

      if (user.premium) profilePremiumBadge && (profilePremiumBadge.style.display = 'inline-block');
      else profilePremiumBadge && (profilePremiumBadge.style.display = 'none');

      if (user.appliedCoupon) {
        const coupon = findCoupon(user.appliedCoupon);
        if (couponInfo) couponInfo.textContent = coupon ? `Uygulanan kupon: ${coupon.code} (+${coupon.percent}%)` : 'Uygulanan kupon geçersiz.';
      } else {
        if (couponInfo) couponInfo.textContent = '';
      }

      // active coupon
      if (activeCouponArea) {
        let html = '';
        const now = Date.now();
        if (user.activeCoupon && user.activeCoupon.expiresAt && user.activeCoupon.expiresAt > now) {
          const remainingMs = user.activeCoupon.expiresAt - now;
          const secs = Math.ceil(remainingMs/1000);
          html = `<div class="coupon-active-badge">Aktif Kupon: ${user.activeCoupon.code} — ${user.activeCoupon.multiplier}x (${secs}s kaldı)</div>`;
        } else html = '';
        activeCouponArea.innerHTML = html;
      }

      if (minWithdrawalText) minWithdrawalText.textContent = formatMoney(getMinWithdrawalAmount());
      renderMaintenanceBanner();
    }

    function render(){
      const user = getLoggedInUser();
      if (!user) return;

      const currentMoney = calculateMoney(user);
      if (clickCountEl) clickCountEl.textContent = user.clicks;
      if (moneyEl) moneyEl.textContent = formatMoney(currentMoney);

      updateWithdrawalButton(user);

      const dailyClicks = user.dailyClicks || 0;
      const dailyEarn = user.dailyEarnings || 0;
      const limits = getUserLimits(user);

      if (!clickFill || !earnFill || !clickRemainText || !earnRemainText) return;

      if (limits.isUnlimited) {
        clickFill.style.width = '100%';
        earnFill.style.width = '100%';
        clickRemainText.textContent = 'Sınırsız';
        earnRemainText.textContent = 'Sınırsız';
        clickFill.style.background = 'linear-gradient(90deg, #FFD400, #FF9A00)';
        earnFill.style.background = 'linear-gradient(90deg, #FFD400, #FF9A00)';
      } else {
        const clickPct = Math.min(100, Math.round((dailyClicks / limits.clickLimit) * 100));
        const earnPct = Math.min(100, Math.round((dailyEarn / limits.earnLimit) * 100));
        clickFill.style.width = clickPct + '%';
        earnFill.style.width = earnPct + '%';
        clickFill.style.background = '';
        earnFill.style.background = '';
        clickRemainText.textContent = `${dailyClicks}/${limits.clickLimit}`;
        earnRemainText.textContent = `${formatMoney(dailyEarn)} / ${formatMoney(limits.earnLimit)}`;
      }

      if (!user.isBanned) {
        const maintenance = isMaintenanceActive();
        clearExpiredUserCoupon(user);
        if (clickBtn) clickBtn.disabled = isCooldown || maintenance || ( !limits.isUnlimited && (user.dailyClicks >= limits.clickLimit || user.dailyEarnings >= limits.earnLimit) );
        if (clickBtn) {
          if (maintenance) { clickBtn.setAttribute('aria-disabled','true'); clickBtn.setAttribute('data-maintenance','true'); }
          else { clickBtn.removeAttribute('data-maintenance'); if (!limits.isUnlimited && (user.dailyClicks >= limits.clickLimit || user.dailyEarnings >= limits.earnLimit)) clickBtn.setAttribute('aria-disabled','true'); else clickBtn.removeAttribute('aria-disabled'); }
        }
      }
      renderApp(user);
    }

    function updateWithdrawalButton(user){
      if (!withdrawBtn) return;
      const currentMoney = calculateMoney(user);
      const reasons = [];
      const settings = getSettings();
      const maintenance = !!(settings.maintenance && settings.maintenance.enabled);

      if (maintenance) reasons.push('Sunucu bakımdadır.');
      if (user.isBanned) reasons.push('Hesabınız yasaklı.');
      if (!user.bank || String(user.bank).trim() === '') reasons.push('Banka seçimi yapılmamış.');
      if (!user.iban || !validateIban(user.iban)) reasons.push('Geçerli bir IBAN girilmemiş.');
      if (currentMoney < getMinWithdrawalAmount()) reasons.push(`Minimum çekim tutarına ulaşılamadı (${formatMoney(getMinWithdrawalAmount())}).`);

      const eligible = reasons.length === 0;
      if (eligible) {
        withdrawBtn.textContent = formatMoney(currentMoney) + ' Çekim Talep Et';
        withdrawBtn.disabled = false;
        withdrawBtn.title = 'Çekim yap';
      } else {
        let reasonText = maintenance ? 'Bakım: Çekim Kapalı' : (reasons[0] || 'Çekim şartları sağlanmadı');
        withdrawBtn.textContent = reasonText;
        withdrawBtn.disabled = true;
        withdrawBtn.title = reasons.join(' • ');
      }
      withdrawBtn.style.background = eligible ? 'var(--accent-success)' : 'var(--bg-card)';
      withdrawBtn.style.color = eligible ? 'var(--bg-deep)' : 'var(--text-muted)';
      withdrawBtn.style.border = eligible ? 'none' : '1px solid var(--border-soft)';
      withdrawBtn.style.boxShadow = eligible ? '0 6px 20px rgba(0, 255, 140, 0.25)' : 'none';
    }

    // CLICK action
    if (clickBtn) {
      clickBtn.addEventListener('click', () => {
        const user = getLoggedInUser();
        if (!user || user.isBanned || isCooldown) return;
        if (isMaintenanceActive()) { showToast('Sunucu bakımdadır. Tıklama işlemleri geçici olarak kapalı.', false, 3500); return; }
        ensureDailyFields(user);
        resetDailyIfNeeded(user);
        const limits = getUserLimits(user);
        clearExpiredUserCoupon(user);
        const active = user.activeCoupon;
        const multiplier = (active && active.multiplier && active.expiresAt && active.expiresAt > Date.now()) ? Number(active.multiplier) : 1;
        if (!limits.isUnlimited && (user.dailyClicks || 0) >= limits.clickLimit) { showToast('Günlük tıklama limitinize ulaştınız.', false, 3500); render(); return; }
        if (!limits.isUnlimited && (((user.dailyEarnings || 0) + (PRICE * multiplier)) > limits.earnLimit)) { showToast('Günlük kazanç limitinize ulaşmak üzeresiniz. Bu tıklama eklenemez.', false, 3500); render(); return; }

        let users = getUsers();
        const addClicks = Math.max(1, Math.floor(multiplier));
        const addMoney = PRICE * multiplier;
        users[user.username].clicks += addClicks;
        users[user.username].balance += addMoney;
        users[user.username].dailyClicks = (users[user.username].dailyClicks || 0) + addClicks;
        users[user.username].dailyEarnings = (users[user.username].dailyEarnings || 0) + addMoney;
        saveUsers(users);
        setLoggedInUser(users[user.username]);
        render();
        pulse(clickCountEl);
        pulse(moneyEl);

        isCooldown = true;
        clickBtn.disabled = true;
        clickBtn.setAttribute('aria-pressed', 'true');
        const clickBtnText = document.getElementById('clickBtnText');
        if (clickBtnText) clickBtnText.textContent = 'İŞLENİYOR...';
        if (cooldownText) cooldownText.style.display = 'inline';

        let timer = COOLDOWN_MS;
        const interval = setInterval(() => {
          timer -= 100;
          if (cooldownText) cooldownText.textContent = `(${Math.ceil(timer/1000)}s)`;
          if (timer <= 0) {
            clearInterval(interval);
            isCooldown = false;
            if (!user.isBanned) clickBtn.disabled = false;
            clickBtn.setAttribute('aria-pressed', 'false');
            if (clickBtnText) clickBtnText.textContent = 'TIKLA VE KAZAN';
            if (cooldownText) cooldownText.style.display = 'none';
          }
        }, 100);
      });
    }

    // WITHDRAW action
    if (withdrawBtn) {
      withdrawBtn.addEventListener('click', () => {
        const user = getLoggedInUser();
        if (!user) return;
        const res = checkWithdrawalEligibility(user);
        if (!res.eligible) {
          const msg = (res.reasons && res.reasons.length) ? res.reasons.join(' • ') : (res.maintenance ? 'Sunucu bakımdadır.' : 'Çekim yapılamıyor.');
          showToast(msg, false, 5000); return;
        }

        let users = getUsers();
        const storedIban = prettyIban(user.iban || '');
        const selectedBank = user.bank || '';
        const originalBalance = Number(users[user.username].balance) || 0;
        let amt = originalBalance;
        let appliedCouponCode = user.appliedCoupon || '';
        let appliedCoupon = appliedCouponCode ? findCoupon(appliedCouponCode) : null;
        let bonus = 0;

        if (appliedCoupon && isCouponValid(appliedCoupon)) {
          bonus = appliedCoupon.percent || 0;
          if (typeof appliedCoupon.uses === 'number' && appliedCoupon.uses > 0) {
            appliedCoupon.uses = appliedCoupon.uses - 1;
            const s = getSettings();
            const idx = s.coupons.findIndex(c => c.code === appliedCoupon.code);
            if (idx >= 0) { s.coupons[idx] = appliedCoupon; saveSettings(s); }
          }
          amt = parseFloat((originalBalance * (1 + (bonus/100))).toFixed(2));
        } else {
          appliedCouponCode = '';
        }

        const req = {
          id: generateId('wr_'),
          username: user.username,
          amount: amt,
          bank: selectedBank,
          iban: normalizeIban(user.iban || ''),
          createdAt: new Date().toISOString(),
          status: 'pending',
          originalBalance: originalBalance,
          couponApplied: appliedCouponCode,
          couponBonusPercent: bonus
        };

        if (!users[user.username].withdrawalRequests) users[user.username].withdrawalRequests = [];
        users[user.username].withdrawalRequests.push(req);
        users[user.username].balance = 0.00;
        users[user.username].appliedCoupon = '';
        saveUsers(users);
        setLoggedInUser(users[user.username]);
        render();

        if (successDetails) {
          successDetails.innerHTML = `
              <p style="margin-bottom: 10px;">Çekim Tutarı: <strong style="color: var(--accent-success);">${formatMoney(amt)}</strong></p>
              ${bonus ? `<p style="margin-bottom: 10px; color:var(--text-muted)">Kupon Bonus: <strong>+${bonus}%</strong></p>` : ''}
              <p style="margin-bottom: 10px;">Banka: <strong>${selectedBank}</strong></p>
              <p style="margin-bottom: 20px;">IBAN: <strong>${storedIban}</strong></p>
              <p style="margin-bottom: 6px; color:var(--text-muted); font-size:0.9rem;">Talep ID: <strong>${req.id}</strong></p>
          `;
        }
        if (successOverlay) successOverlay.style.display = 'flex';
        showToast('Çekim talebi oluşturuldu. Admin onayı bekleniyor.', true, 3500);
        // admin page will pick this up via localStorage
      });
    }

    window.closeSuccessOverlay = () => { const s = document.getElementById('successOverlay'); if (s) s.style.display = 'none'; };

    // withdrawal eligibility
    function checkWithdrawalEligibility(user) {
      const currentMoney = calculateMoney(user);
      const reasons = [];
      const settings = getSettings();
      const maintenance = !!(settings.maintenance && settings.maintenance.enabled);

      if (maintenance) reasons.push('Sunucu bakımdadır.');
      if (user.isBanned) reasons.push('Hesabınız yasaklı.');
      if (!user.bank || String(user.bank).trim() === '') reasons.push('Banka seçimi yapılmamış.');
      if (!user.iban || !validateIban(user.iban)) reasons.push('Geçerli bir IBAN girilmemiş.');
      if (currentMoney < getMinWithdrawalAmount()) reasons.push(`Minimum çekim tutarına ulaşılamadı (${formatMoney(getMinWithdrawalAmount())}).`);

      const eligible = reasons.length === 0;
      return { eligible, currentMoney, reasons, maintenance };
    }

    // IBAN input handling
    if (ibanInput) {
      ibanInput.addEventListener('input', (e) => {
        const before = e.target.value;
        const formatted = prettyIban(before);
        e.target.value = formatted;
        const raw = normalizeIban(formatted);
        saveUserSpecificData('iban', raw);
        if(raw.length === 0) {
          if (ibanInvalid) { ibanInvalid.style.display = 'none'; ibanInvalid.textContent = ''; }
        } else {
          if(raw.startsWith('TR') && raw.length < 26) {
               if (ibanInvalid) { ibanInvalid.style.display = 'block'; ibanInvalid.textContent = 'TR IBAN için 26 karakter bekleniyor.'; }
          } else if (raw.length > 34) {
               if (ibanInvalid) { ibanInvalid.style.display = 'block'; ibanInvalid.textContent = 'IBAN çok uzun görünüyor.'; }
          } else if(validateIban(raw)) {
            if (ibanInvalid) { ibanInvalid.style.display = 'none'; ibanInvalid.textContent = ''; }
          } else {
            if (ibanInvalid) { ibanInvalid.style.display = 'block'; ibanInvalid.textContent = 'Geçersiz IBAN (checksum veya format hatası).'; }
          }
        }
        try { ibanInput.selectionStart = ibanInput.selectionEnd = ibanInput.value.length; } catch(err){}
      });
    }
    if (clearIbanBtn) clearIbanBtn.addEventListener('click', () => { if (ibanInput) ibanInput.value=''; saveUserSpecificData('iban',''); if (ibanInvalid) { ibanInvalid.style.display='none'; ibanInvalid.textContent=''; } if (ibanInput) ibanInput.focus(); });

    // APPLY COUPON (user)
    if (applyCouponBtn) applyCouponBtn.addEventListener('click', () => {
      const user = getLoggedInUser();
      if (!user) return;
      const code = couponInput ? couponInput.value.trim() : '';
      if (!code) { showToast('Kupon kodu girin.', false); return; }
      const coupon = findCoupon(code);
      if (!coupon) { showToast('Geçersiz kupon.', false); return; }
      if (!isCouponValid(coupon)) { showToast('Kupon artık geçerli değil (kullanım sayısı dolmuş).', false); return; }

      if (coupon.type === 'click_bonus') {
        const durationSec = Number(coupon.durationSeconds) || 60;
        const multiplier = Number(coupon.multiplier) || 2;
        const expiresAt = Date.now() + durationSec * 1000;
        if (typeof coupon.uses === 'number' && coupon.uses > 0) {
          coupon.uses = coupon.uses - 1;
          const s = getSettings();
          const idx = s.coupons.findIndex(c => c.code === coupon.code);
          if (idx >= 0) { s.coupons[idx] = coupon; saveSettings(s); }
        }
        saveUserSpecificData('activeCoupon', { code: coupon.code, type: coupon.type, multiplier: multiplier, expiresAt: expiresAt });
        renderApp(getLoggedInUser());
        showToast(`Kupon uygulandı: ${coupon.code} — ${multiplier}x tıklama ${durationSec}s boyunca.`, true);
        if (couponInput) couponInput.value = '';
        return;
      }

      saveUserSpecificData('appliedCoupon', coupon.code);
      showToast(`Kupon ${coupon.code} uygulandı. +${coupon.percent}% bonus (çekimde).`, true);
    });

    // user personal info save handlers
    if (firstNameInput) firstNameInput.addEventListener('input', (e) => { saveUserSpecificData('firstname', e.target.value.trim()); renderApp(getLoggedInUser()); });
    if (lastNameInput) lastNameInput.addEventListener('input', (e) => { saveUserSpecificData('lastname', e.target.value.trim()); renderApp(getLoggedInUser()); });
    if (bankSelect) bankSelect.addEventListener('change', (e) => { saveUserSpecificData('bank', e.target.value); });

    // logout
    if (logoutBtn) logoutBtn.addEventListener('click', () => { setLoggedInUser(null); if (firstNameInput) firstNameInput.value=''; if (lastNameInput) lastNameInput.value=''; if (bankSelect) bankSelect.value=''; if (ibanInput) ibanInput.value=''; if (couponInput) couponInput.value=''; navigate(); });

    // initial rendering functions used by both pages
    function renderCouponsList() {
      const couponListEl = document.getElementById('couponList');
      const s = getSettings();
      if (!couponListEl) return;
      if (!s.coupons || s.coupons.length === 0) {
        couponListEl.innerHTML = '<div style="color:var(--text-muted)">Kupon yok.</div>'; return;
      }
      let out = '<ul style="padding-left:18px; margin:0;">';
      s.coupons.forEach(c => {
        let info = c.type === 'balance' ? `+${c.percent}% (çekim)` : `${c.multiplier}x tıklama — ${c.durationSeconds || 0}s`;
        out += `<li style="margin-bottom:6px;">${c.code} — ${info} ${c.uses!==null?`— Kalan kullanım: ${c.uses}`:''} <button onclick="window.removeCoupon('${c.code}')" style="margin-left:8px; padding:6px; border-radius:6px; background:rgba(255,255,255,0.03); color:var(--text-muted); border:none;">Kaldır</button></li>`;
      });
      out += '</ul>';
      couponListEl.innerHTML = out;
    }

    window.removeCoupon = (code) => {
      const s = getSettings();
      s.coupons = s.coupons.filter(c => c.code.toUpperCase() !== code.toUpperCase());
      saveSettings(s);
      renderCouponsList();
      showToast(`${code} kuponu kaldırıldı.`, true);
    };

    // announcements render for app available to users
    function renderAnnouncementsInAppWrapper(){ renderAnnouncementsInApp(); }

    // Start-up: render coupons, maintenance, announcements, then navigate
    renderCouponsList();
    renderMaintenanceBanner();
    renderAnnouncementsInApp();
    navigate();

    // make banners responsive
    window.addEventListener('resize', () => { try { renderAnnouncementsInApp(); } catch(e){} });

    // Expose helpers for admin page usage (removeCoupon already exposed)
    window.renderCouponsList = renderCouponsList;
    window.renderAnnouncementsInApp = renderAnnouncementsInAppWrapper;
    window.getAnnouncements = getAnnouncements;
  } // end initApp

  // ########################### ADMIN (adminpanel.html) INIT ###########################
  function initAdmin(){
    // Query admin elements
    const adminUsernameInput = document.getElementById('adminUsername');
    const adminAmountInput = document.getElementById('adminAmount');
    const adminAddBtn = document.getElementById('adminAddBtn');
    const adminTakeBtn = document.getElementById('adminTakeBtn');
    const adminBanBtn = document.getElementById('adminBanBtn');
    const adminPremiumBtn = document.getElementById('adminPremiumBtn');
    const adminMakeModBtn = document.getElementById('adminMakeModBtn');
    const userListBody = document.getElementById('userListBody');
    const adminMessage = document.getElementById('adminMessage');
    const adminPasswordInput = document.getElementById('adminPasswordInput');
    const adminAuthMessage = document.getElementById('adminAuthMessage');
    const requestsBody = document.getElementById('requestsBody');

    const settingDailyClick = document.getElementById('settingDailyClick');
    const settingDailyEarn = document.getElementById('settingDailyEarn');
    const settingMinWithdraw = document.getElementById('settingMinWithdraw');
    const saveSettingsBtn = document.getElementById('saveSettingsBtn');

    const maintenanceReasonInput = document.getElementById('maintenanceReasonInput');
    const enableMaintenanceBtn = document.getElementById('enableMaintenanceBtn');
    const disableMaintenanceBtn = document.getElementById('disableMaintenanceBtn');
    const maintenanceStatusText = document.getElementById('maintenanceStatusText');

    const couponCodeInput = document.getElementById('couponCodeInput');
    const couponPercentInput = document.getElementById('couponPercentInput');
    const couponUsesInput = document.getElementById('couponUsesInput');
    const createCouponBtn = document.getElementById('createCouponBtn');
    const couponList = document.getElementById('couponList');

    const couponTypeInput = document.getElementById('couponTypeInput');
    const couponMultiplierInput = document.getElementById('couponMultiplierInput');
    const couponDurationInput = document.getElementById('couponDurationInput');

    const announceTitleInput = document.getElementById('announceTitleInput');
    const announceMsgInput = document.getElementById('announceMsgInput');
    const announceExpiresInput = document.getElementById('announceExpiresInput');
    const announceStickyInput = document.getElementById('announceStickyInput');
    const createAnnouncementBtn = document.getElementById('createAnnouncementBtn');
    const adminAnnouncementList = document.getElementById('adminAnnouncementList');

    const leaderboardList = document.getElementById('leaderboardList');
    const adminAuthView = document.getElementById('adminAuthView');
    const adminAuthSubmit = document.getElementById('adminAuthSubmit');
    const adminAuthClose = document.getElementById('adminAuthClose');

    const toastContainer = document.getElementById('toastContainer');

    // admin auth handlers
    if (adminAuthSubmit) adminAuthSubmit.addEventListener('click', () => {
      const password = adminPasswordInput ? adminPasswordInput.value.trim() : '';
      if (password === ADMIN_PASSWORD) {
        localStorage.setItem(ADMIN_LOGGED_IN_KEY, 'true');
        if (adminAuthView) adminAuthView.style.display = 'none';
        renderAdminPanel();
      } else {
        if (adminAuthMessage) { adminAuthMessage.style.display='block'; adminAuthMessage.textContent='Hatalı Yönetici Şifresi.'; }
      }
    });
    if (adminAuthClose) adminAuthClose.addEventListener('click', () => { if (adminAuthView) adminAuthView.style.display='none'; });

    window.logoutAdmin = () => {
      localStorage.removeItem(ADMIN_LOGGED_IN_KEY);
      // redirect to index (optional)
      window.location.href = 'index.html';
    };

    function renderAdminPanel(){
      const users = getUsers();
      let html = '';
      const userArray = Object.values(users);
      if (userArray.length === 0) {
        if (userListBody) userListBody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Kayıtlı kullanıcı bulunamadı.</td></tr>';
      } else {
        userArray.sort((a,b) => b.balance - a.balance);
        userArray.forEach(user => {
          const statusText = user.isBanned ? `<span style="color: var(--accent-danger); font-weight: 600;">Yasaklı</span>` : `<span style="color: var(--accent-success); font-weight: 600;">Aktif</span>`;
          const premiumText = user.premium ? `<span style="color:#08121a; background:#FFD400; padding:4px 8px; border-radius:6px; font-weight:700;">PREMIUM</span>` : `<span style="color:var(--text-muted);">-</span>`;
          const roleText = `<strong>${user.role || 'user'}</strong>`;
          html += `
            <tr>
              <td>${user.username}</td>
              <td><strong style="color: var(--accent-success);">${formatMoney(user.balance)}</strong></td>
              <td>${user.clicks}</td>
              <td>${statusText}</td>
              <td>${premiumText}</td>
              <td>${roleText}</td>
              <td class="action-cell">
                <button onclick="window.adminAction('${user.username}', 'add', 10.00)" class="add-btn" title="Bakiyeye $10.00 Ekle" style="background: var(--accent-success); color: var(--bg-deep);">+10</button>
                <button onclick="window.adminAction('${user.username}', 'take', 0)" class="take-btn" title="Bakiyeyi Sıfırla" style="background: var(--accent-primary); color: white;">Sıfırla</button>
                <button onclick="window.adminAction('${user.username}', 'banToggle', 0)" class="ban-btn" title="${user.isBanned ? 'Yasağı Kaldır' : 'Yasakla'}" style="background: var(--accent-danger); color: white;">${user.isBanned ? 'UNBAN' : 'BAN'}</button>
                <button onclick="window.adminAction('${user.username}', 'togglePremium', 0)" class="premium-btn" title="${user.premium ? 'Premium Kaldır' : 'Premium Ver'}" style="background:linear-gradient(90deg,#FFD400,#FF9A00); color:#08121a; margin-left:6px; border-radius:8px; padding:6px 8px;">${user.premium ? 'KALDIR' : 'VER'}</button>
                <button onclick="window.adminAction('${user.username}', 'toggleMod', 0)" class="mod-btn" title="Moderator Yap/Kaldır" style="background:#9a59ff; color:white; margin-left:6px; border-radius:8px; padding:6px 8px;">MOD</button>
              </td>
            </tr>
          `;
        });
        if (userListBody) userListBody.innerHTML = html;
      }

      renderRequestsTable();
      renderCouponsListAdmin();
      renderAdminAnnouncements();
      renderLeaderboard();
      const s = getSettings();
      if (settingDailyClick) settingDailyClick.value = s.dailyClickLimit;
      if (settingDailyEarn) settingDailyEarn.value = s.dailyEarningsLimit;
      if (settingMinWithdraw) settingMinWithdraw.value = s.minWithdrawalAmount;
      updateMaintenanceUI();
      if (adminMessage) { adminMessage.style.display='none'; adminMessage.textContent=''; }
    }

    // admin actions
    if (adminAddBtn) adminAddBtn.addEventListener('click', () => { window.adminAction(adminUsernameInput ? adminUsernameInput.value : '', 'addCustom', parseFloat(adminAmountInput ? adminAmountInput.value : 0) || 0); });
    if (adminTakeBtn) adminTakeBtn.addEventListener('click', () => { window.adminAction(adminUsernameInput ? adminUsernameInput.value : '', 'takeCustom', parseFloat(adminAmountInput ? adminAmountInput.value : 0) || 0); });
    if (adminBanBtn) adminBanBtn.addEventListener('click', () => { window.adminAction(adminUsernameInput ? adminUsernameInput.value : '', 'banToggle', 0); });
    if (adminPremiumBtn) adminPremiumBtn.addEventListener('click', () => { window.adminAction(adminUsernameInput ? adminUsernameInput.value : '', 'togglePremium', 0); });
    if (adminMakeModBtn) adminMakeModBtn.addEventListener('click', () => { window.adminAction(adminUsernameInput ? adminUsernameInput.value : '', 'toggleMod', 0); });

    window.adminAction = (username, actionType, amountOrId) => {
      const users = getUsers();
      const user = users[username];
      if (!user) {
        if (adminMessage) { adminMessage.style.display='block'; adminMessage.textContent = `Hata: ${username} adlı kullanıcı bulunamadı.`; }
        return;
      }
      amountOrId = parseFloat(amountOrId) || 0;
      let message = '';
      switch (actionType) {
        case 'add':
        case 'addCustom':
          user.balance += amountOrId;
          message = `${username} hesabına ${formatMoney(amountOrId)} başarıyla eklendi. Yeni bakiye: ${formatMoney(user.balance)}`;
          break;
        case 'take':
          user.balance = 0.00;
          message = `${username} hesabının bakiyesi başarıyla sıfırlandı.`;
          break;
        case 'takeCustom':
          user.balance = Math.max(0, user.balance - amountOrId);
          message = `${username} hesabından ${formatMoney(amountOrId)} başarıyla çekildi. Yeni bakiye: ${formatMoney(user.balance)}`;
          break;
        case 'banToggle':
          user.isBanned = !user.isBanned;
          message = user.isBanned ? `${username} başarıyla YASAKLANDI.` : `${username} yasağı başarıyla kaldırıldı.`;
          break;
        case 'togglePremium':
          user.premium = !user.premium;
          user.premiumSince = user.premium ? new Date().toISOString() : null;
          message = user.premium ? `${username} artık PREMIUM (Sınırsız).` : `${username} premium'dan çıkarıldı.`;
          break;
        case 'toggleMod':
          user.role = user.role === 'moderator' ? 'user' : 'moderator';
          message = `${username} rolü ${user.role} olarak ayarlandı.`;
          break;
        default: return;
      }
      saveUsers(users);
      renderAdminPanel();
      if (localStorage.getItem(LOGGED_IN_KEY) === username) {
        setLoggedInUser(user);
      }
      if (adminMessage) { adminMessage.style.display='block'; adminMessage.textContent = message; adminMessage.style.background = 'rgba(0, 255, 140, 0.06)'; adminMessage.style.color = 'var(--accent-success)'; adminMessage.style.padding='10px'; adminMessage.style.borderRadius='8px'; }
      showToast(message, true, 2500);
    };

    function updateMaintenanceUI() {
      const info = getMaintenanceInfo();
      if (maintenanceStatusText) maintenanceStatusText.textContent = info.enabled ? `Bakım etkinleştirildi. Sebep: ${info.reason || '(belirtilmemiş)'} — Başlangıç: ${info.since}` : 'Bakım kapalı.';
      if (maintenanceReasonInput) maintenanceReasonInput.value = info.reason || '';
    }

    // maintenance buttons
    if (enableMaintenanceBtn) enableMaintenanceBtn.addEventListener('click', () => {
      const reason = (maintenanceReasonInput ? maintenanceReasonInput.value.trim() : '');
      if (!reason) { showToast('Lütfen bakım nedeni girin.', false); return; }
      const s = getSettings();
      s.maintenance = { enabled: true, reason: reason, since: new Date().toISOString() };
      saveSettings(s);
      updateMaintenanceUI();
      showToast('Bakım etkinleştirildi. Kullanıcı işlemleri kapatıldı.', true);
    });
    if (disableMaintenanceBtn) disableMaintenanceBtn.addEventListener('click', () => {
      const s = getSettings();
      s.maintenance = { enabled: false, reason: '', since: null };
      saveSettings(s);
      updateMaintenanceUI();
      showToast('Bakım devre dışı bırakıldı. Kullanıcı işlemleri tekrar aktif.', true);
    });

    // settings save
    if (saveSettingsBtn) saveSettingsBtn.addEventListener('click', () => {
      const s = getSettings();
      s.dailyClickLimit = parseInt(settingDailyClick ? settingDailyClick.value : DEFAULT_DAILY_CLICK_LIMIT, 10) || DEFAULT_DAILY_CLICK_LIMIT;
      s.dailyEarningsLimit = parseFloat(settingDailyEarn ? settingDailyEarn.value : DEFAULT_DAILY_EARNINGS_LIMIT) || DEFAULT_DAILY_EARNINGS_LIMIT;
      s.minWithdrawalAmount = parseFloat(settingMinWithdraw ? settingMinWithdraw.value : DEFAULT_MIN_WITHDRAWAL) || DEFAULT_MIN_WITHDRAWAL;
      saveSettings(s);
      showToast('Ayarlar kaydedildi.', true);
      renderAdminPanel();
    });

    // coupon creation
    if (createCouponBtn) createCouponBtn.addEventListener('click', () => {
      const code = (couponCodeInput ? couponCodeInput.value : '').trim();
      const percent = parseFloat(couponPercentInput ? couponPercentInput.value : 0) || 0;
      const uses = couponUsesInput && couponUsesInput.value ? parseInt(couponUsesInput.value,10) : null;
      const type = (couponTypeInput ? couponTypeInput.value : 'balance');
      const multiplier = couponMultiplierInput && couponMultiplierInput.value ? parseFloat(couponMultiplierInput.value) : 1;
      const durationSeconds = couponDurationInput && couponDurationInput.value ? parseInt(couponDurationInput.value,10) : null;

      if (!code) { showToast('Kupon kodu girin.', false); return; }
      if (type === 'balance' && percent <= 0) { showToast('Bakiye bonusu için % değeri girin.', false); return; }
      if (type === 'click_bonus' && (!multiplier || multiplier <= 1 || !durationSeconds || durationSeconds <= 0)) { showToast('Tıklama bonusu için geçerli çarpan (>1) ve süre girin.', false); return; }

      const s = getSettings();
      if (s.coupons.find(c => c.code.toUpperCase() === code.toUpperCase())) { showToast('Aynı kod zaten mevcut.', false); return; }
      const cobj = {
        code: code.toUpperCase(),
        percent: percent,
        uses: uses === null ? null : uses,
        createdAt: new Date().toISOString(),
        type: type,
        multiplier: type === 'click_bonus' ? Number(multiplier) : 1,
        durationSeconds: type === 'click_bonus' ? Number(durationSeconds) : null
      };
      s.coupons.push(cobj);
      saveSettings(s);
      if (couponCodeInput) couponCodeInput.value=''; if (couponPercentInput) couponPercentInput.value=''; if (couponUsesInput) couponUsesInput.value=''; if (couponMultiplierInput) couponMultiplierInput.value='2'; if (couponDurationInput) couponDurationInput.value='60';
      renderCouponsListAdmin();
      showToast(`Kupon ${cobj.code} oluşturuldu.`, true);
    });

    function renderCouponsListAdmin(){
      const el = document.getElementById('couponList');
      const s = getSettings();
      if (!el) return;
      if (!s.coupons || s.coupons.length === 0) { el.innerHTML = '<div style="color:var(--text-muted)">Kupon yok.</div>'; return; }
      let out = '<ul style="padding-left:18px; margin:0;">';
      s.coupons.forEach((c, idx) => {
        let info = c.type === 'balance' ? `+${c.percent}% (çekim)` : `${c.multiplier}x tıklama — ${c.durationSeconds || 0}s`;
        out += `<li style="margin-bottom:6px;">${c.code} — ${info} ${c.uses!==null?`— Kalan kullanım: ${c.uses}`:''} <button onclick="window.removeCoupon('${c.code}')" style="margin-left:8px; padding:6px; border-radius:6px; background:rgba(255,255,255,0.03); color:var(--text-muted); border:none;">Kaldır</button></li>`;
      });
      out += '</ul>';
      el.innerHTML = out;
    }

    // announcements
    function createAnnouncement(title, message, durationSeconds, sticky) {
      if (!title || !message) return { ok:false, msg:'Başlık ve mesaj gerekli.' };
      const id = generateId('ann_');
      const createdAt = new Date().toISOString();
      const expiresAt = durationSeconds && durationSeconds > 0 ? Date.now() + durationSeconds*1000 : null;
      const ann = { id, title: title.trim(), message: message.trim(), createdAt, expiresAt, sticky: !!sticky, visible: true };
      const anns = getAnnouncements();
      anns.unshift(ann);
      saveAnnouncements(anns);
      return { ok:true, ann };
    }
    function removeAnnouncementById(id) {
      let anns = getAnnouncements();
      anns = anns.filter(a => a.id !== id);
      saveAnnouncements(anns);
    }
    function toggleAnnouncementVisibility(id) {
      const anns = getAnnouncements();
      const idx = anns.findIndex(a => a.id === id);
      if (idx === -1) return;
      anns[idx].visible = !anns[idx].visible;
      saveAnnouncements(anns);
    }
    function renderAdminAnnouncements() {
      const anns = getAnnouncements();
      if (!adminAnnouncementList) return;
      if (!anns || anns.length === 0) {
        adminAnnouncementList.innerHTML = '<div style="color:var(--text-muted)">Henüz duyuru yok.</div>'; return;
      }
      let out = '<ul style="padding-left:18px; margin:0;">';
      anns.forEach(a => {
        const expiresText = a.expiresAt ? ` — Son: ${new Date(a.expiresAt).toLocaleString()}` : '';
        out += `<li style="margin-bottom:8px;"><strong>${a.title}</strong> ${a.sticky?'<span style="background:var(--accent-primary); color:#021122; padding:2px 6px; border-radius:6px; margin-left:6px;">STICKY</span>':''}<br><span style="color:var(--text-muted); font-size:0.92rem;">${a.message}</span><br><small style="color:var(--text-muted)">${new Date(a.createdAt).toLocaleString()}${expiresText}</small><br><div style="margin-top:6px;"><button onclick="window.adminToggleAnnouncement('${a.id}')" style="padding:6px; border-radius:6px; background:${a.visible? 'var(--accent-danger)' : 'var(--accent-success)'}; color:#021122; border:none;">${a.visible? 'Gizle' : 'Yayımla'}</button> <button onclick="window.adminRemoveAnnouncement('${a.id}')" style="padding:6px; border-radius:6px; background:rgba(255,255,255,0.03); color:var(--text-muted); border:none; margin-left:6px;">Kaldır</button></div></li>`;
      });
      out += '</ul>';
      adminAnnouncementList.innerHTML = out;
    }

    window.adminRemoveAnnouncement = (id) => { removeAnnouncementById(id); renderAdminAnnouncements(); renderAnnouncementsInApp(); showToast('Duyuru kaldırıldı.', true); };
    window.adminToggleAnnouncement = (id) => { toggleAnnouncementVisibility(id); renderAdminAnnouncements(); renderAnnouncementsInApp(); showToast('Duyuru durumu güncellendi.', true); };

    if (createAnnouncementBtn) createAnnouncementBtn.addEventListener('click', () => {
      const title = announceTitleInput ? announceTitleInput.value.trim() : '';
      const msg = announceMsgInput ? announceMsgInput.value.trim() : '';
      const duration = announceExpiresInput && announceExpiresInput.value ? parseInt(announceExpiresInput.value,10) : null;
      const sticky = announceStickyInput ? announceStickyInput.checked : false;
      if (!title || !msg) { showToast('Başlık ve mesaj girin.', false); return; }
      const res = createAnnouncement(title, msg, duration, sticky);
      if (!res.ok) { showToast(res.msg || 'Hata', false); return; }
      if (announceTitleInput) announceTitleInput.value=''; if (announceMsgInput) announceMsgInput.value=''; if (announceExpiresInput) announceExpiresInput.value=''; if (announceStickyInput) announceStickyInput.checked=false;
      renderAdminAnnouncements(); renderAnnouncementsInApp(); showToast('Duyuru oluşturuldu.', true);
    });

    // requests table render and handlers
    function renderRequestsTable() {
      const users = getUsers();
      let rows = '';
      const allRequests = [];
      Object.values(users).forEach(u => {
        if (Array.isArray(u.withdrawalRequests)) u.withdrawalRequests.forEach(r => allRequests.push(r));
      });
      if (!requestsBody) return;
      if (allRequests.length === 0) { requestsBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text-muted)">Kayıtlı çekim talebi yok.</td></tr>'; return; }
      allRequests.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
      allRequests.forEach(r => {
        rows += `
          <tr>
            <td>${r.id}</td>
            <td>${r.username}</td>
            <td><strong style="color:var(--accent-success)">${formatMoney(r.amount)}</strong>${r.couponApplied ? ` <small style="color:var(--text-muted)">(${r.couponApplied} +${r.couponBonusPercent}%)</small>` : ''}</td>
            <td>${r.bank} / ${prettyIban(r.iban)}</td>
            <td>${new Date(r.createdAt).toLocaleString()}</td>
            <td>${r.status === 'pending' ? '<strong style="color:orange">Pending</strong>' : (r.status === 'approved' ? '<strong style="color:var(--accent-success)">Approved</strong>' : '<strong style="color:var(--accent-danger)">Rejected</strong>')}</td>
            <td>
              ${r.status === 'pending' ? `<button onclick="window.handleRequestAction('${r.id}', 'approve')" style="background:var(--accent-success); color:#021122; border-radius:8px; padding:6px 8px;">Onayla</button>
              <button onclick="window.handleRequestAction('${r.id}', 'reject')" style="background:var(--accent-danger); color:white; border-radius:8px; padding:6px 8px; margin-left:6px;">Reddet</button>` : `<button onclick="window.handleRequestAction('${r.id}', 'remove')" style="background:rgba(255,255,255,0.03); color:var(--text-muted); border-radius:8px; padding:6px 8px;">Kaldır</button>`}
            </td>
          </tr>
        `;
      });
      requestsBody.innerHTML = rows;
    }

    window.handleRequestAction = (reqId, action) => {
      const users = getUsers();
      let found = false;
      Object.keys(users).forEach(username => {
        const u = users[username];
        if (!Array.isArray(u.withdrawalRequests)) return;
        u.withdrawalRequests = u.withdrawalRequests.map(r => {
          if (r.id !== reqId) return r;
          found = true;
          if (action === 'approve') {
            r.status = 'approved';
          } else if (action === 'reject') {
            r.status = 'rejected';
            u.balance = (r.originalBalance || 0);
          } else if (action === 'remove') {
            r.status = 'removed';
          }
          return r;
        });
        u.withdrawalRequests = u.withdrawalRequests.filter(rr => rr.status !== 'removed');
        users[username] = u;
      });
      if (!found) { if (adminMessage) { adminMessage.style.display='block'; adminMessage.textContent='Talep bulunamadı: ' + reqId; } return; }
      saveUsers(users);
      renderAdminPanel();
      showToast(`Talep ${action} işlemi yapıldı.`, true, 2500);
    };

    // leaderboard
    function renderLeaderboard(limit = 10) {
      const users = Object.values(getUsers());
      if (!leaderboardList) return;
      if (!users.length) { leaderboardList.innerHTML = '<li style="color:var(--text-muted)">Kayıtlı kullanıcı yok.</li>'; return; }
      users.sort((a,b) => b.balance - a.balance);
      const top = users.slice(0, limit);
      leaderboardList.innerHTML = top.map(u => `<li style="margin-bottom:6px;"><strong>${u.username}</strong> — ${formatMoney(u.balance)} ${u.premium?'<span style="color:#FFD400; padding:2px 6px; border-radius:6px; margin-left:8px;">PREMIUM</span>':''}</li>`).join('');
    }

    // initial render
    renderAdminPanel();

    // expose some admin helpers
    window.renderAdminPanel = renderAdminPanel;
    window.renderCouponsListAdmin = renderCouponsListAdmin;
    window.renderAdminAnnouncements = renderAdminAnnouncements;
  } // end initAdmin

  // ########################### PAGE DETECTION & START ###########################
  document.addEventListener('DOMContentLoaded', () => {
    const isApp = !!document.getElementById('mainContent');
    const isAdmin = !!document.getElementById('adminPanelView');
    try {
      if (isAdmin) initAdmin();
      if (isApp) initApp();
    } catch (e) {
      console.error('Init error', e);
    }
  });

  // expose some small helpers globally for inline onclicks (removeCoupon, adminAction, etc.)
  window.getUsers = getUsers;
  window.saveUsers = saveUsers;
  window.getSettings = getSettings;
  window.saveSettings = saveSettings;
  window.generateId = generateId;
  window.renderAnnouncementsInApp = function(){ const el = document.getElementById('announcementBanner'); if (el) { /* noop, already handled in initApp when present */ } };

})();