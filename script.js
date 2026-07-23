/* ==========================================================================
   LIFELINK AI — APPLICATION LOGIC (Vanilla JS, no dependencies)
   Organized into modules: Storage, Theme, Navigation, Toasts/Modal, Dashboard,
   Assistant, SOS, Hospitals, Ambulance, Records, Profile, Settings, Init.
   ========================================================================== */
(function () {
  'use strict';

  // Node.js environment detection – if running under Node, load MySQL helper.
  // This allows the same script to work both in the browser (no DB) and in Node.js.
  let query = null;
  if (typeof module !== 'undefined' && module.exports) {
    ({ query } = require('./db.js'));
    // Example usage (uncomment after configuring db.js):
    // query('SELECT NOW()')
    //   .then(rows => console.log('Database time:', rows[0]['NOW()']))
    //   .catch(err => console.error('DB error:', err));
  }

  /* ------------------------------------------------------------------------*/

  /* ------------------------------------------------------------------------
     0. STORAGE HELPERS — thin wrapper around localStorage with JSON + defaults
  ------------------------------------------------------------------------ */
  const Store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full/unavailable */ }
    },
    remove(key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  const KEYS = {
    THEME: 'lifelink_theme',
    USER: 'lifelink_user',
    PROFILE: 'lifelink_profile',
    CONTACTS: 'lifelink_contacts',
    RECORDS: 'lifelink_records',
    SETTINGS: 'lifelink_settings',
    NOTIFS: 'lifelink_notifications'
  };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nowLabel = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const escapeHtml = (str) => String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ------------------------------------------------------------------------
     1. THEME — dark / light mode, persisted, synced across every toggle
  ------------------------------------------------------------------------ */
  const Theme = {
    init() {
      const saved = Store.get(KEYS.THEME, null);
      const preferred = saved || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
      this.apply(preferred);

      document.getElementById('themeToggleLanding').addEventListener('click', () => this.toggle());
      document.getElementById('themeToggleApp').addEventListener('click', () => this.toggle());

      document.querySelectorAll('#settingsThemeSegment [data-theme-choice]').forEach((btn) => {
        btn.addEventListener('click', () => this.apply(btn.dataset.themeChoice));
      });
    },
    apply(mode) {
      document.documentElement.setAttribute('data-theme', mode);
      Store.set(KEYS.THEME, mode);
      document.querySelectorAll('#settingsThemeSegment [data-theme-choice]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.themeChoice === mode);
      });
    },
    toggle() {
      const current = document.documentElement.getAttribute('data-theme');
      this.apply(current === 'dark' ? 'light' : 'dark');
    }
  };

  /* ------------------------------------------------------------------------
     2. TOASTS + MODAL + GLOBAL LOADER — reusable UI primitives
  ------------------------------------------------------------------------ */
  const ICONS = {
    success: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M20 6 9 17l-5-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    danger: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M12 8h.01M11 12h1v5h1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
  };

  const Toast = {
    show(type, title, body, timeout = 4200) {
      const stack = document.getElementById('toastStack');
      const el = document.createElement('div');
      el.className = `toast toast-${type}`;
      el.innerHTML = `<span class="toast-icon">${ICONS[type] || ICONS.info}</span><div><strong>${escapeHtml(title)}</strong><span>${escapeHtml(body)}</span></div>`;
      stack.appendChild(el);
      announce(`${title}. ${body}`);
      setTimeout(() => {
        el.classList.add('toast-out');
        setTimeout(() => el.remove(), 200);
      }, timeout);
    }
  };

  function announce(text) {
    const live = document.getElementById('ariaLive');
    live.textContent = '';
    requestAnimationFrame(() => { live.textContent = text; });
  }

  const Loader = {
    show(text = 'Working…') {
      document.getElementById('loaderText').textContent = text;
      document.getElementById('globalLoader').classList.remove('hidden');
    },
    hide() { document.getElementById('globalLoader').classList.add('hidden'); }
  };

  const Modal = {
    open(title, bodyHtml, onMount) {
      document.getElementById('modalTitle').textContent = title;
      document.getElementById('modalBody').innerHTML = bodyHtml;
      document.getElementById('modalBackdrop').classList.remove('hidden');
      if (typeof onMount === 'function') onMount(document.getElementById('modalBody'));
      document.body.style.overflow = 'hidden';
    },
    close() {
      document.getElementById('modalBackdrop').classList.add('hidden');
      document.body.style.overflow = '';
    }
  };

  document.getElementById('modalCloseBtn').addEventListener('click', () => Modal.close());
  document.getElementById('modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') Modal.close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') Modal.close();
  });

  /* ------------------------------------------------------------------------
     3. NOTIFICATIONS PANEL
  ------------------------------------------------------------------------ */
  const Notifs = {
    add(title, body) {
      const list = Store.get(KEYS.NOTIFS, []);
      list.unshift({ id: uid(), title, body, time: nowLabel(), read: false });
      Store.set(KEYS.NOTIFS, list.slice(0, 30));
      this.render();
    },
    render() {
      const list = Store.get(KEYS.NOTIFS, []);
      const ul = document.getElementById('notifList');
      const dot = document.getElementById('notifDot');
      dot.classList.toggle('hidden', !list.some((n) => !n.read));
      ul.innerHTML = list.length
        ? list.map((n) => `<li><strong>${escapeHtml(n.title)}</strong>${escapeHtml(n.body)}<span> · ${n.time}</span></li>`).join('')
        : '<li class="notif-empty">You\'re all caught up.</li>';
    },
    markAllRead() {
      const list = Store.get(KEYS.NOTIFS, []).map((n) => ({ ...n, read: true }));
      Store.set(KEYS.NOTIFS, list);
      document.getElementById('notifDot').classList.add('hidden');
    },
    clear() { Store.set(KEYS.NOTIFS, []); this.render(); }
  };

  document.getElementById('notifBtn').addEventListener('click', () => {
    const panel = document.getElementById('notifPanel');
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) Notifs.markAllRead();
  });
  document.addEventListener('click', (e) => {
    const panel = document.getElementById('notifPanel');
    if (!panel.contains(e.target) && e.target.id !== 'notifBtn' && !panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
    }
  });
  document.getElementById('clearNotifsBtn').addEventListener('click', () => Notifs.clear());

  /* ------------------------------------------------------------------------
     4. NAVIGATION — Landing / Login / App shell + in-app pages
  ------------------------------------------------------------------------ */
  const Nav = {
    current: 'landing',
    init() {
      document.querySelectorAll('[data-goto]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.dataset.signup) this.showAuthTab('signup');
          if (btn.dataset.demoSos) { this.showAuthTab('login'); }
          this.go(btn.dataset.goto);
        });
      });

      document.querySelectorAll('.side-link[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => this.goApp(btn.dataset.page));
      });
      document.querySelectorAll('[data-page]:not(.side-link)').forEach((btn) => {
        btn.addEventListener('click', () => this.goApp(btn.dataset.page));
      });

      // Mobile landing menu
      const mobileBtn = document.getElementById('mobileMenuBtn');
      const mobileMenu = document.getElementById('mobileMenu');
      mobileBtn.addEventListener('click', () => {
        const open = mobileMenu.classList.toggle('open');
        mobileBtn.setAttribute('aria-expanded', String(open));
      });
      mobileMenu.querySelectorAll('a, button').forEach((el) => el.addEventListener('click', () => mobileMenu.classList.remove('open')));

      // Sidebar (mobile) toggle
      const hamburger = document.getElementById('hamburgerBtn');
      const sidebar = document.getElementById('sidebar');
      const scrim = document.getElementById('sidebarScrim');
      hamburger.addEventListener('click', () => { sidebar.classList.add('open'); scrim.classList.add('show'); });
      scrim.addEventListener('click', () => { sidebar.classList.remove('open'); scrim.classList.remove('show'); });

      // Auth tabs
      document.querySelectorAll('.auth-tab').forEach((tab) => {
        tab.addEventListener('click', () => this.showAuthTab(tab.dataset.authTab));
      });
    },
    showAuthTab(tab) {
      document.querySelectorAll('.auth-tab').forEach((t) => {
        t.classList.toggle('active', t.dataset.authTab === tab);
        t.setAttribute('aria-selected', String(t.dataset.authTab === tab));
      });
      document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
      document.getElementById('signupForm').classList.toggle('hidden', tab !== 'signup');
    },
    go(screen) {
      document.getElementById('screen-landing').classList.toggle('hidden', screen !== 'landing');
      document.getElementById('screen-login').classList.toggle('hidden', screen !== 'login');
      document.getElementById('appShell').classList.toggle('hidden', true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    goApp(page) {
      document.getElementById('screen-landing').classList.add('hidden');
      document.getElementById('screen-login').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');

      document.querySelectorAll('.page').forEach((p) => p.classList.add('hidden'));
      const target = document.getElementById(`page-${page}`);
      if (target) target.classList.remove('hidden');
      this.current = page;

      document.querySelectorAll('.side-link[data-page]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.page === page);
      });
      const titles = {
        dashboard: 'Dashboard', assistant: 'AI Health Assistant', sos: 'Emergency SOS',
        hospitals: 'Hospital Finder', ambulance: 'Ambulance Tracker', records: 'Medical Records',
        profile: 'Profile', settings: 'Settings'
      };
      document.getElementById('pageHeading').textContent = titles[page] || 'LifeLink AI';

      // close mobile sidebar after navigating
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebarScrim').classList.remove('show');
      document.querySelector('.page-outlet').scrollTo?.({ top: 0 });
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Lazy render per-page data
      if (page === 'dashboard') Dashboard.render();
      if (page === 'hospitals') Hospitals.render();
      if (page === 'sos') SOS.renderContacts();
      if (page === 'records') Records.render();
      if (page === 'profile') Profile.render();
      if (page === 'settings') Settings.render();
    }
  };

  /* ------------------------------------------------------------------------
     5. AUTH — simple client-side login / signup / guest (demo only)
  ------------------------------------------------------------------------ */
  function fieldError(inputId, message) {
    const small = document.querySelector(`[data-error-for="${inputId}"]`);
    const input = document.getElementById(inputId);
    if (small) small.textContent = message || '';
    if (input) input.classList.toggle('invalid', Boolean(message));
  }

  document.getElementById('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail');
    const pass = document.getElementById('loginPassword');
    let ok = true;
    if (!/^\S+@\S+\.\S+$/.test(email.value)) { fieldError('loginEmail', 'Enter a valid email address.'); ok = false; } else fieldError('loginEmail', '');
    if (pass.value.length < 4) { fieldError('loginPassword', 'Password must be at least 4 characters.'); ok = false; } else fieldError('loginPassword', '');
    if (!ok) return;

    Loader.show('Signing you in…');
    setTimeout(() => {
      Loader.hide();
      const existing = Store.get(KEYS.USER, null);
      Store.set(KEYS.USER, { name: existing?.name || email.value.split('@')[0], email: email.value });
      Toast.show('success', 'Welcome back', 'Logged in successfully.');
      Nav.goApp('dashboard');
      Profile.syncTopbar();
    }, 900);
  });

  document.getElementById('signupForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('signupName');
    const email = document.getElementById('signupEmail');
    const pass = document.getElementById('signupPassword');
    let ok = true;
    if (name.value.trim().length < 2) { fieldError('signupName', 'Please enter your full name.'); ok = false; } else fieldError('signupName', '');
    if (!/^\S+@\S+\.\S+$/.test(email.value)) { fieldError('signupEmail', 'Enter a valid email address.'); ok = false; } else fieldError('signupEmail', '');
    if (pass.value.length < 6) { fieldError('signupPassword', 'Use at least 6 characters.'); ok = false; } else fieldError('signupPassword', '');
    if (!ok) return;

    Loader.show('Creating your account…');
    setTimeout(() => {
      Loader.hide();
      Store.set(KEYS.USER, { name: name.value, email: email.value });
      Store.set(KEYS.PROFILE, { name: name.value, email: email.value, phone: '', dob: '', blood: document.getElementById('signupBlood').value, allergies: '', address: '' });
      Toast.show('success', 'Account created', `Welcome to LifeLink AI, ${name.value.split(' ')[0]}.`);
      Nav.goApp('dashboard');
      Profile.syncTopbar();
    }, 900);
  });

  document.querySelector('[data-guest-login]').addEventListener('click', () => {
    Store.set(KEYS.USER, { name: 'Guest User', email: 'guest@lifelink.ai' });
    Toast.show('info', 'Guest session started', 'Your data will stay on this device only.');
    Nav.goApp('dashboard');
    Profile.syncTopbar();
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    Store.remove(KEYS.USER);
    Toast.show('info', 'Logged out', 'See you soon — stay safe.');
    Nav.go('landing');
  });

  /* ------------------------------------------------------------------------
     6. DASHBOARD
  ------------------------------------------------------------------------ */
  const Dashboard = {
    render() {
      const user = Store.get(KEYS.USER, { name: 'there' });
      document.getElementById('dashGreeting').textContent = `Good day, ${user.name.split(' ')[0]} 👋`;

      const stats = [
        { label: 'Heart rate', value: '76 bpm', color: 'var(--c-teal)', trend: '+2%', up: true, icon: 'heart' },
        { label: 'Blood pressure', value: '118/76', color: 'var(--c-amber)', trend: 'Normal', up: true, icon: 'pulse' },
        { label: 'SpO₂', value: '98%', color: 'var(--c-teal)', trend: 'Stable', up: true, icon: 'drop' },
        { label: 'Records saved', value: String(Store.get(KEYS.RECORDS, []).length), color: 'var(--c-red)', trend: 'Updated', up: true, icon: 'file' }
      ];
      document.getElementById('statGrid').innerHTML = stats.map((s) => `
        <div class="stat-card">
          <div class="stat-card-top">
            <span class="stat-icon" style="--sc:${s.color}">${statIcon(s.icon)}</span>
            <span class="stat-trend ${s.up ? 'trend-up' : 'trend-down'}">${escapeHtml(s.trend)}</span>
          </div>
          <span class="stat-value">${escapeHtml(s.value)}</span>
          <span class="stat-label">${escapeHtml(s.label)}</span>
        </div>`).join('');

      const actions = [
        { label: 'Start AI check-in', desc: 'Describe symptoms', page: 'assistant', color: 'var(--c-teal)', icon: 'chat' },
        { label: 'Trigger SOS', desc: 'Alert contacts now', page: 'sos', color: 'var(--c-red)', icon: 'sos' },
        { label: 'Find a hospital', desc: 'Search nearby care', page: 'hospitals', color: 'var(--c-amber)', icon: 'hospital' },
        { label: 'Add a record', desc: 'Save medical info', page: 'records', color: 'var(--c-teal)', icon: 'file' }
      ];
      document.getElementById('quickActions').innerHTML = actions.map((a) => `
        <button class="quick-action" data-page="${a.page}" style="--qc:${a.color}">
          ${statIcon(a.icon)}
          <div><strong>${escapeHtml(a.label)}</strong><br><span>${escapeHtml(a.desc)}</span></div>
        </button>`).join('');
      document.querySelectorAll('#quickActions .quick-action').forEach((btn) => btn.addEventListener('click', () => Nav.goApp(btn.dataset.page)));

      const activity = [
        { title: 'Profile information updated', time: '2h ago' },
        { title: 'Hospital Finder search: Cardiology', time: 'Yesterday' },
        { title: 'AI Assistant check-in completed', time: '2 days ago' },
        { title: 'Emergency contact added', time: '4 days ago' }
      ];
      document.getElementById('activityTimeline').innerHTML = activity.map((a) => `
        <li><span class="timeline-dot"></span><div class="timeline-body"><strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.time)}</span></div></li>`).join('');

      document.getElementById('vitalsList').innerHTML = `
        <li><span>Temperature</span><strong class="vital-ok">98.4°F</strong></li>
        <li><span>Respiration</span><strong class="vital-ok">16 / min</strong></li>
        <li><span>Glucose</span><strong class="vital-warn">108 mg/dL</strong></li>
        <li><span>Sleep last night</span><strong class="vital-ok">7h 20m</strong></li>`;

      Notifs.render();
    }
  };

  function statIcon(name) {
    const icons = {
      heart: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 21s-7-4.5-9-9C1.5 8 3 5 6.5 5c2 0 3.5 1.1 4.5 2.6C12 6.1 13.5 5 15.5 5 19 5 20.5 8 21 12c-2 4.5-9 9-9 9Z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
      pulse: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M3 12h4l2 6 4-14 2 8h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      drop: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3s6 7 6 11a6 6 0 1 1-12 0c0-4 6-11 6-11Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
      file: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 3h8l4 4v14H5V3h2Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
      chat: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 5h16v10H8l-4 4V5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
      sos: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
      hospital: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 21s-7-4.35-9-9.3C1.6 7.7 4 4 7.5 4c1.9 0 3.4 1 4.5 2.5C13.1 5 14.6 4 16.5 4 20 4 22.4 7.7 21 11.7 19 16.65 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
    };
    return icons[name] || '';
  }

  /* ------------------------------------------------------------------------
     7. AI HEALTH ASSISTANT — predefined symptom-pattern responses (simulation)
  ------------------------------------------------------------------------ */
  const Assistant = {
    rules: [
      { pattern: /chest pain|tight(ness)? in (my )?chest|can'?t breathe|difficulty breathing/i, urgency: 'high',
        reply: "Chest pain or breathing difficulty can signal something serious, including a possible cardiac event. Please treat this as an emergency: use the SOS button now or call your local emergency number immediately." },
      { pattern: /severe bleeding|won'?t stop bleeding|heavy bleeding/i, urgency: 'high',
        reply: "Severe or uncontrolled bleeding needs immediate attention. Apply firm, direct pressure with a clean cloth and use SOS to alert your contacts and get emergency help right away." },
      { pattern: /unconscious|not breathing|no pulse/i, urgency: 'high',
        reply: "This describes a life-threatening emergency. Call your local emergency number immediately and begin CPR if you're trained. I'm opening SOS so you can alert your contacts." },
      { pattern: /fever|temperature|hot and cold/i, urgency: 'mid',
        reply: "A fever is your body fighting something off. Stay hydrated, rest, and monitor your temperature. If it goes above 103°F (39.4°C), lasts more than 3 days, or comes with a rash or stiff neck, seek medical care soon." },
      { pattern: /headache|migraine/i, urgency: 'low',
        reply: "Occasional headaches are usually manageable with rest, water, and a break from screens. If this is the 'worst headache of your life', sudden, or paired with vision changes or confusion, treat it as urgent and seek care immediately." },
      { pattern: /cough|cold|sore throat|congestion/i, urgency: 'low',
        reply: "Sounds like common cold symptoms. Rest, fluids, and warm tea with honey can help. See a doctor if it lasts more than 10 days or you develop a high fever or trouble breathing." },
      { pattern: /stomach ache|nausea|vomit|diarrh/i, urgency: 'mid',
        reply: "For stomach upset, sip clear fluids and rest your stomach with bland food (rice, toast, bananas). If you see blood, can't keep fluids down for 24 hours, or have severe pain, please see a doctor soon." },
      { pattern: /allerg|rash|hives|itch/i, urgency: 'mid',
        reply: "This sounds like it could be an allergic reaction. An antihistamine may help mild symptoms. If you notice swelling of the face/throat or trouble breathing, this becomes an emergency — use SOS immediately." },
      { pattern: /anxious|anxiety|panic|stress/i, urgency: 'low',
        reply: "That sounds stressful. Try slow breathing — in for 4 counts, hold for 4, out for 6 — and ground yourself with something you can see, hear, and touch. If this becomes overwhelming, please reach out to a mental health professional or trusted person." },
      { pattern: /broken|fracture|sprain|twisted (my )?ankle/i, urgency: 'mid',
        reply: "For a suspected fracture or sprain: rest, ice, compression, and elevation (R.I.C.E). Avoid putting weight on it and get an X-ray soon, especially if there's visible deformity or you can't move it." },
      { pattern: /diabet|blood sugar|glucose/i, urgency: 'mid',
        reply: "Keep monitoring your blood glucose. If you feel shaky, confused, or your reading is far outside your normal range, treat it right away per your care plan and consider contacting your doctor." },
      { pattern: /cut|wound|bleeding/i, urgency: 'low',
        reply: "Clean the wound with water, apply gentle pressure with a clean cloth to stop bleeding, and cover it. If it's deep, won't stop bleeding, or looks infected, please see a doctor." }
    ],
    greeted: false,

    init() {
      document.getElementById('chatForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('chatInput');
        const text = input.value.trim();
        if (!text) return;
        this.pushMessage('user', text);
        input.value = '';
        this.respond(text);
      });
      document.getElementById('clearChatBtn').addEventListener('click', () => this.reset());

      const suggestions = ['I have a headache', 'Chest pain and shortness of breath', 'Mild fever since morning', 'Twisted my ankle'];
      document.getElementById('chatSuggestions').innerHTML = suggestions.map((s) => `<button type="button" class="chat-chip">${escapeHtml(s)}</button>`).join('');
      document.querySelectorAll('.chat-chip').forEach((chip) => chip.addEventListener('click', () => {
        document.getElementById('chatInput').value = chip.textContent;
        document.getElementById('chatForm').dispatchEvent(new Event('submit', { cancelable: true }));
      }));

      this.reset();
    },

    reset() {
      document.getElementById('chatWindow').innerHTML = '';
      this.pushMessage('bot', "Hi, I'm your LifeLink AI Assistant. Tell me what symptoms you're experiencing and I'll help you understand next steps. This isn't a medical diagnosis — for real emergencies, use SOS or call your local emergency number.");
    },

    pushMessage(role, text, urgent) {
      const win = document.getElementById('chatWindow');
      const div = document.createElement('div');
      div.className = `msg msg-${role}${urgent ? ' msg-urgent' : ''}`;
      div.textContent = text;
      win.appendChild(div);
      win.scrollTop = win.scrollHeight;
    },

    respond(userText) {
      const win = document.getElementById('chatWindow');
      const typing = document.createElement('div');
      typing.className = 'msg-typing';
      typing.innerHTML = '<span></span><span></span><span></span>';
      win.appendChild(typing);
      win.scrollTop = win.scrollHeight;

      setTimeout(() => {
        typing.remove();
        const match = this.rules.find((r) => r.pattern.test(userText));
        if (match) {
          this.pushMessage('bot', match.reply, match.urgency === 'high');
          if (match.urgency === 'high') {
            Notifs.add('Assistant flagged high urgency', 'Consider using SOS immediately.');
          }
        } else {
          this.pushMessage('bot', "Thanks for sharing that. I don't have a specific pattern matched for this, but here's general guidance: monitor your symptoms, stay hydrated and rested, and see a doctor if things worsen or don't improve in a couple of days. If this feels like an emergency at any point, please use the SOS button.");
        }
      }, 900 + Math.random() * 500);
    }
  };

  /* ------------------------------------------------------------------------
     8. EMERGENCY SOS — press & hold, geolocation, simulated alert dispatch
  ------------------------------------------------------------------------ */
  const SOS = {
    holdTimer: null,
    holdStart: 0,
    holdDuration: 1500,
    triggered: false,

    init() {
      const btn = document.getElementById('sosButton');
      const start = () => this.beginHold();
      const cancel = () => this.cancelHold();
      btn.addEventListener('mousedown', start);
      btn.addEventListener('touchstart', start, { passive: true });
      ['mouseup', 'mouseleave', 'touchend', 'touchcancel'].forEach((ev) => btn.addEventListener(ev, cancel));

      document.getElementById('cancelSosBtn').addEventListener('click', () => this.deactivate());
      this.renderContacts();
    },

    beginHold() {
      if (this.triggered) return;
      const btn = document.getElementById('sosButton');
      btn.classList.add('charging');
      this.holdStart = performance.now();
      const tick = (t) => {
        const elapsed = t - this.holdStart;
        const pct = Math.min(100, (elapsed / this.holdDuration) * 100);
        btn.style.setProperty('--p', pct + '%');
        if (elapsed >= this.holdDuration) {
          this.trigger();
        } else {
          this.holdTimer = requestAnimationFrame(tick);
        }
      };
      this.holdTimer = requestAnimationFrame(tick);
    },

    cancelHold() {
      if (this.triggered) return;
      cancelAnimationFrame(this.holdTimer);
      document.getElementById('sosButton').classList.remove('charging');
      document.getElementById('sosButton').style.setProperty('--p', '0%');
    },

    trigger() {
      this.triggered = true;
      cancelAnimationFrame(this.holdTimer);
      const btn = document.getElementById('sosButton');
      btn.classList.remove('charging');
      btn.classList.add('sent');
      document.getElementById('sosHint').textContent = 'Alert active — contacts notified';

      if (!navigator.geolocation) {
        this.showResult(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => this.showResult(pos.coords),
        () => this.showResult(null),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    },

    showResult(coords) {
      document.getElementById('sosResult').classList.remove('hidden');
      document.getElementById('sosTimestamp').textContent = 'Triggered at ' + nowLabel();
      document.getElementById('sosLat').textContent = coords ? coords.latitude.toFixed(5) : 'Unavailable';
      document.getElementById('sosLng').textContent = coords ? coords.longitude.toFixed(5) : 'Unavailable';
      document.getElementById('sosAcc').textContent = coords ? `±${Math.round(coords.accuracy)} m` : '—';

      const contacts = Store.get(KEYS.CONTACTS, []);
      const log = document.getElementById('sosAlertLog');
      log.innerHTML = '';
      const names = contacts.length ? contacts.map((c) => c.name) : ['Primary contact (add one in Profile)'];
      names.forEach((name, i) => {
        setTimeout(() => {
          const li = document.createElement('li');
          li.innerHTML = `<span>${escapeHtml(name)}</span><span class="alert-status">Notified ✓</span>`;
          log.appendChild(li);
        }, i * 450);
      });

      Toast.show('danger', 'SOS alert sent', coords ? 'Your live location was shared.' : 'Alert sent — location unavailable.');
      Notifs.add('SOS alert triggered', 'Emergency contacts have been notified.');
      document.getElementById('emergencyStatusBadge').textContent = 'Alert active';
      document.getElementById('emergencyStatusBadge').className = 'status-badge status-danger';
    },

    deactivate() {
      this.triggered = false;
      const btn = document.getElementById('sosButton');
      btn.classList.remove('sent');
      btn.style.setProperty('--p', '0%');
      document.getElementById('sosResult').classList.add('hidden');
      document.getElementById('sosHint').textContent = 'Press and hold for 1.5 seconds';
      document.getElementById('emergencyStatusBadge').textContent = 'All clear';
      document.getElementById('emergencyStatusBadge').className = 'status-badge status-safe';
      Toast.show('info', 'Alert cancelled', 'Your emergency status is back to normal.');
    },

    renderContacts() {
      const contacts = Store.get(KEYS.CONTACTS, []);
      const ul = document.getElementById('sosContactList');
      ul.innerHTML = contacts.length
        ? contacts.map((c) => `
          <li class="contact-item">
            <span class="contact-avatar">${initials(c.name)}</span>
            <div class="contact-info"><strong>${escapeHtml(c.name)}</strong><span>${escapeHtml(c.relation || 'Contact')} · ${escapeHtml(c.phone || 'No phone')}</span></div>
          </li>`).join('')
        : '<li class="hint-text">No emergency contacts yet — add some from your Profile.</li>';
    }
  };

  function initials(name) {
    return String(name).trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('');
  }

  /* ------------------------------------------------------------------------
     9. HOSPITAL FINDER — searchable cards + filter chips + map placeholder
  ------------------------------------------------------------------------ */
  const Hospitals = {
    data: [
      { name: 'St. Alphonsa General Hospital', specialty: 'Multi-specialty', distance: 1.2, beds: 'available', rating: 4.6, tags: ['24/7 ER', 'Trauma Center'] },
      { name: 'Madurai Heart Institute', specialty: 'Cardiology', distance: 2.4, beds: 'limited', rating: 4.8, tags: ['Cardiac ICU', 'Cath Lab'] },
      { name: 'City Women & Children Hospital', specialty: 'Pediatrics', distance: 3.1, beds: 'available', rating: 4.5, tags: ['NICU', 'Maternity'] },
      { name: 'Sunrise Ortho & Trauma Center', specialty: 'Orthopedics', distance: 4.0, beds: 'full', rating: 4.3, tags: ['Trauma Center'] },
      { name: 'Meenakshi Multi-Speciality', specialty: 'Multi-specialty', distance: 1.8, beds: 'available', rating: 4.7, tags: ['24/7 ER', 'Diagnostics'] },
      { name: 'Vandiyur Neuro Care', specialty: 'Neurology', distance: 5.2, beds: 'limited', rating: 4.4, tags: ['Stroke Unit'] }
    ],
    activeFilter: 'All',

    init() {
      const specialties = ['All', ...new Set(this.data.map((h) => h.specialty))];
      document.getElementById('hospitalFilters').innerHTML = specialties.map((s) => `<button class="filter-chip${s === 'All' ? ' active' : ''}" data-filter="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('');
      document.querySelectorAll('#hospitalFilters .filter-chip').forEach((chip) => chip.addEventListener('click', () => {
        document.querySelectorAll('#hospitalFilters .filter-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        this.activeFilter = chip.dataset.filter;
        this.render();
      }));
      document.getElementById('hospitalSearch').addEventListener('input', () => this.render());
      this.render();
    },

    render() {
      const q = document.getElementById('hospitalSearch').value.trim().toLowerCase();
      const filtered = this.data.filter((h) => {
        const matchesFilter = this.activeFilter === 'All' || h.specialty === this.activeFilter;
        const matchesQuery = !q || h.name.toLowerCase().includes(q) || h.specialty.toLowerCase().includes(q);
        return matchesFilter && matchesQuery;
      }).sort((a, b) => a.distance - b.distance);

      const bedsLabel = { available: ['Beds available', 'beds-available'], limited: ['Limited beds', 'beds-limited'], full: ['Currently full', 'beds-full'] };

      document.getElementById('hospitalCards').innerHTML = filtered.length ? filtered.map((h) => `
        <div class="hospital-card">
          <div class="hospital-card-top">
            <div>
              <h4>${escapeHtml(h.name)}</h4>
              <div class="hospital-meta">
                <span>📍 ${h.distance.toFixed(1)} km away</span>
                <span>⭐ ${h.rating}</span>
                <span class="${bedsLabel[h.beds][1]}">${bedsLabel[h.beds][0]}</span>
              </div>
            </div>
          </div>
          <div class="hospital-tags">${h.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}<span class="tag">${escapeHtml(h.specialty)}</span></div>
          <div class="hospital-card-actions">
            <button class="btn btn-outline btn-sm" data-directions="${escapeHtml(h.name)}">Get directions</button>
            <button class="btn btn-primary btn-sm" data-call="${escapeHtml(h.name)}">Call hospital</button>
          </div>
        </div>`).join('') : '<div class="empty-state"><p>No hospitals match your search or filter.</p></div>';

      document.querySelectorAll('[data-directions]').forEach((b) => b.addEventListener('click', () => Toast.show('info', 'Directions ready', `Routing to ${b.dataset.directions} (simulated).`)));
      document.querySelectorAll('[data-call]').forEach((b) => b.addEventListener('click', () => Toast.show('success', 'Calling…', `Connecting to ${b.dataset.call} (simulated).`)));

      const pinsWrap = document.getElementById('mapPins');
      pinsWrap.innerHTML = filtered.slice(0, 6).map((h, i) => {
        const top = 15 + ((i * 37 + 11) % 70);
        const left = 10 + ((i * 53 + 20) % 80);
        return `<div class="map-pin" style="top:${top}%;left:${left}%" title="${escapeHtml(h.name)}"><span class="pin-dot"></span><span class="pin-label">${escapeHtml(h.name.split(' ')[0])}</span></div>`;
      }).join('');
    }
  };

  /* ------------------------------------------------------------------------
     10. AMBULANCE TRACKER — simulated live tracking with ETA countdown
  ------------------------------------------------------------------------ */
  const Ambulance = {
    interval: null,
    progress: 0,
    stages: ['Dispatched', 'En route', 'Nearby', 'Arrived'],

    init() {
      document.getElementById('startTrackingBtn').addEventListener('click', () => this.start());
      document.getElementById('resetTrackingBtn').addEventListener('click', () => this.reset());
      this.reset();
    },

    log(msg) {
      const ul = document.getElementById('trackerLog');
      const li = document.createElement('li');
      li.innerHTML = `<time>${nowLabel()}</time><span>${escapeHtml(msg)}</span>`;
      ul.prepend(li);
    },

    start() {
      if (this.interval) return;
      document.getElementById('startTrackingBtn').disabled = true;
      document.getElementById('startTrackingBtn').textContent = 'Tracking…';
      this.log('Ambulance dispatched from City Central Station.');
      Notifs.add('Ambulance dispatched', 'Unit MH-14-AMB-092 is on its way.');
      Toast.show('info', 'Tracking started', 'Your ambulance is on the way.');

      let elapsed = 0;
      const totalSeconds = 42; // simulated total transit time
      this.interval = setInterval(() => {
        elapsed += 1;
        this.progress = Math.min(100, (elapsed / totalSeconds) * 100);
        document.getElementById('progressFill').style.width = this.progress + '%';
        document.getElementById('progressIcon').style.left = this.progress + '%';

        const remaining = Math.max(0, Math.round(totalSeconds - elapsed));
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        document.getElementById('etaValue').textContent = remaining > 0 ? `${mins}m ${secs}s` : 'Arriving';

        const distanceLeft = Math.max(0, (4.2 * (1 - this.progress / 100))).toFixed(1);
        document.getElementById('ambDistance').textContent = `${distanceLeft} km`;
        document.getElementById('ambSpeed').textContent = `${38 + Math.round(Math.sin(elapsed) * 8)} km/h`;

        const stageIdx = Math.min(3, Math.floor(this.progress / 26));
        const badge = document.getElementById('ambStatusBadge');
        badge.textContent = this.stages[stageIdx];
        badge.className = 'status-badge ' + (stageIdx === 3 ? 'status-safe' : stageIdx === 0 ? 'status-warn' : 'status-warn');

        if ([25, 50, 75].includes(Math.round(this.progress)) ) {
          this.log(`Status update: ${this.stages[stageIdx]}.`);
        }

        if (this.progress >= 100) {
          clearInterval(this.interval);
          this.interval = null;
          document.getElementById('ambStatusBadge').textContent = 'Arrived';
          document.getElementById('ambStatusBadge').className = 'status-badge status-safe';
          document.getElementById('ambSpeed').textContent = '0 km/h';
          this.log('Ambulance has arrived at your location.');
          Notifs.add('Ambulance arrived', 'Unit MH-14-AMB-092 has reached your location.');
          Toast.show('success', 'Ambulance arrived', 'Help has reached your location.');
          document.getElementById('startTrackingBtn').textContent = 'Tracking complete';
        }
      }, 350); // accelerated for demo purposes
    },

    reset() {
      clearInterval(this.interval);
      this.interval = null;
      this.progress = 0;
      document.getElementById('progressFill').style.width = '0%';
      document.getElementById('progressIcon').style.left = '0%';
      document.getElementById('etaValue').textContent = '—';
      document.getElementById('ambDistance').textContent = '4.2 km';
      document.getElementById('ambSpeed').textContent = '— km/h';
      document.getElementById('ambStatusBadge').textContent = 'Idle';
      document.getElementById('ambStatusBadge').className = 'status-badge status-warn';
      document.getElementById('trackerLog').innerHTML = '';
      document.getElementById('startTrackingBtn').disabled = false;
      document.getElementById('startTrackingBtn').textContent = 'Start tracking';
    }
  };

  /* ------------------------------------------------------------------------
     11. MEDICAL RECORDS — full CRUD via Local Storage
  ------------------------------------------------------------------------ */
  const Records = {
    activeFilter: 'All',
    types: ['Condition', 'Medication', 'Allergy', 'Vaccination', 'Lab report', 'Surgery'],

    init() {
      document.getElementById('recordFilters').innerHTML = ['All', ...this.types].map((t) => `<button class="filter-chip${t === 'All' ? ' active' : ''}" data-filter="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('');
      document.querySelectorAll('#recordFilters .filter-chip').forEach((chip) => chip.addEventListener('click', () => {
        document.querySelectorAll('#recordFilters .filter-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        this.activeFilter = chip.dataset.filter;
        this.render();
      }));
      document.getElementById('recordSearch').addEventListener('input', () => this.render());
      document.getElementById('addRecordBtn').addEventListener('click', () => this.openForm());
      this.render();
    },

    getAll() { return Store.get(KEYS.RECORDS, []); },

    render() {
      const q = document.getElementById('recordSearch').value.trim().toLowerCase();
      const records = this.getAll().filter((r) => {
        const matchesFilter = this.activeFilter === 'All' || r.type === this.activeFilter;
        const matchesQuery = !q || r.title.toLowerCase().includes(q) || r.type.toLowerCase().includes(q) || (r.notes || '').toLowerCase().includes(q);
        return matchesFilter && matchesQuery;
      }).sort((a, b) => new Date(b.date) - new Date(a.date));

      const grid = document.getElementById('recordsGrid');
      const empty = document.getElementById('recordsEmpty');
      empty.classList.toggle('hidden', this.getAll().length !== 0);
      grid.innerHTML = records.map((r) => `
        <div class="record-card">
          <div class="record-card-top">
            <h4>${escapeHtml(r.title)}</h4>
            <span class="record-type-badge">${escapeHtml(r.type)}</span>
          </div>
          <p>${escapeHtml(r.notes || 'No additional notes.')}</p>
          <span class="record-date">${r.date ? new Date(r.date).toLocaleDateString() : ''}</span>
          <div class="record-actions">
            <button data-edit="${r.id}">Edit</button>
            <button class="del-btn" data-del="${r.id}">Delete</button>
          </div>
        </div>`).join('');

      if (!records.length && this.getAll().length) {
        grid.innerHTML = '<div class="empty-state"><p>No records match your search or filter.</p></div>';
      }

      document.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => this.openForm(b.dataset.edit)));
      document.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => this.confirmDelete(b.dataset.del)));

      // keep dashboard record count fresh if visible later
    },

    openForm(id) {
      const record = id ? this.getAll().find((r) => r.id === id) : null;
      Modal.open(record ? 'Edit record' : 'Add medical record', `
        <form id="recordForm" class="auth-form">
          <label class="field"><span>Title</span><input type="text" id="rTitle" required placeholder="e.g. Penicillin allergy" value="${escapeHtml(record?.title || '')}" /></label>
          <label class="field"><span>Type</span>
            <select id="rType">${this.types.map((t) => `<option ${record?.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          </label>
          <label class="field"><span>Notes</span><input type="text" id="rNotes" placeholder="Additional details" value="${escapeHtml(record?.notes || '')}" /></label>
          <button type="submit" class="btn btn-primary btn-block">${record ? 'Save changes' : 'Add record'}</button>
        </form>`, () => {
        document.getElementById('recordForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = document.getElementById('rTitle').value.trim();
          if (!title) return;
          const type = document.getElementById('rType').value;
          const notes = document.getElementById('rNotes').value.trim();
          const all = this.getAll();
          if (record) {
            const idx = all.findIndex((r) => r.id === record.id);
            all[idx] = { ...all[idx], title, type, notes };
            Toast.show('success', 'Record updated', title);
          } else {
            all.unshift({ id: uid(), title, type, notes, date: new Date().toISOString() });
            Toast.show('success', 'Record added', title);
            Notifs.add('New medical record saved', title);
          }
          Store.set(KEYS.RECORDS, all);
          Modal.close();
          this.render();
        });
      });
    },

    confirmDelete(id) {
      const record = this.getAll().find((r) => r.id === id);
      Modal.open('Delete record?', `
        <p>This will permanently remove <strong>${escapeHtml(record?.title || 'this record')}</strong> from your device.</p>
        <div style="display:flex; gap:.7rem;">
          <button class="btn btn-ghost btn-block" id="cancelDelBtn">Cancel</button>
          <button class="btn btn-danger btn-block" id="confirmDelBtn">Delete</button>
        </div>`, () => {
        document.getElementById('cancelDelBtn').addEventListener('click', () => Modal.close());
        document.getElementById('confirmDelBtn').addEventListener('click', () => {
          Store.set(KEYS.RECORDS, this.getAll().filter((r) => r.id !== id));
          Modal.close();
          Toast.show('info', 'Record deleted', record?.title || '');
          this.render();
        });
      });
    }
  };

  /* ------------------------------------------------------------------------
     12. PROFILE — personal info + emergency contacts (Local Storage)
  ------------------------------------------------------------------------ */
  const Profile = {
    init() {
      document.getElementById('profileForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const profile = {
          name: document.getElementById('profName').value.trim(),
          email: document.getElementById('profEmail').value.trim(),
          phone: document.getElementById('profPhone').value.trim(),
          dob: document.getElementById('profDob').value,
          blood: document.getElementById('profBlood').value,
          allergies: document.getElementById('profAllergies').value.trim(),
          address: document.getElementById('profAddress').value.trim()
        };
        Store.set(KEYS.PROFILE, profile);
        Store.set(KEYS.USER, { name: profile.name || 'Guest User', email: profile.email });
        Toast.show('success', 'Profile saved', 'Your information has been updated.');
        this.syncTopbar();
      });

      document.getElementById('addContactBtn').addEventListener('click', () => this.openContactForm());
      this.render();
    },

    getContacts() { return Store.get(KEYS.CONTACTS, []); },

    render() {
      const profile = Store.get(KEYS.PROFILE, {});
      document.getElementById('profName').value = profile.name || '';
      document.getElementById('profEmail').value = profile.email || '';
      document.getElementById('profPhone').value = profile.phone || '';
      document.getElementById('profDob').value = profile.dob || '';
      document.getElementById('profBlood').value = profile.blood || '';
      document.getElementById('profAllergies').value = profile.allergies || '';
      document.getElementById('profAddress').value = profile.address || '';

      const contacts = this.getContacts();
      const ul = document.getElementById('contactList');
      document.getElementById('contactsEmpty').classList.toggle('hidden', contacts.length !== 0);
      ul.innerHTML = contacts.map((c) => `
        <li class="contact-item">
          <span class="contact-avatar">${initials(c.name)}</span>
          <div class="contact-info"><strong>${escapeHtml(c.name)}</strong><span>${escapeHtml(c.relation || 'Contact')} · ${escapeHtml(c.phone || 'No phone')}</span></div>
          <div class="contact-actions">
            <button data-edit-contact="${c.id}" aria-label="Edit contact"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg></button>
            <button data-del-contact="${c.id}" aria-label="Delete contact"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg></button>
          </div>
        </li>`).join('');

      document.querySelectorAll('[data-edit-contact]').forEach((b) => b.addEventListener('click', () => this.openContactForm(b.dataset.editContact)));
      document.querySelectorAll('[data-del-contact]').forEach((b) => b.addEventListener('click', () => {
        Store.set(KEYS.CONTACTS, this.getContacts().filter((c) => c.id !== b.dataset.delContact));
        this.render();
        SOS.renderContacts();
        Toast.show('info', 'Contact removed', '');
      }));

      this.syncTopbar();
    },

    openContactForm(id) {
      const contact = id ? this.getContacts().find((c) => c.id === id) : null;
      Modal.open(contact ? 'Edit contact' : 'Add emergency contact', `
        <form id="contactForm" class="auth-form">
          <label class="field"><span>Full name</span><input type="text" id="cName" required value="${escapeHtml(contact?.name || '')}" /></label>
          <label class="field"><span>Relationship</span><input type="text" id="cRelation" placeholder="e.g. Spouse, Parent, Friend" value="${escapeHtml(contact?.relation || '')}" /></label>
          <label class="field"><span>Phone number</span><input type="tel" id="cPhone" placeholder="+91 98765 43210" value="${escapeHtml(contact?.phone || '')}" /></label>
          <button type="submit" class="btn btn-primary btn-block">${contact ? 'Save changes' : 'Add contact'}</button>
        </form>`, () => {
        document.getElementById('contactForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const name = document.getElementById('cName').value.trim();
          if (!name) return;
          const relation = document.getElementById('cRelation').value.trim();
          const phone = document.getElementById('cPhone').value.trim();
          const all = this.getContacts();
          if (contact) {
            const idx = all.findIndex((c) => c.id === contact.id);
            all[idx] = { ...all[idx], name, relation, phone };
          } else {
            all.push({ id: uid(), name, relation, phone });
          }
          Store.set(KEYS.CONTACTS, all);
          Modal.close();
          this.render();
          SOS.renderContacts();
          Toast.show('success', contact ? 'Contact updated' : 'Contact added', name);
        });
      });
    },

    syncTopbar() {
      const user = Store.get(KEYS.USER, { name: 'Guest User' });
      document.getElementById('topbarAvatar').textContent = initials(user.name) || 'GU';
    }
  };

  /* ------------------------------------------------------------------------
     13. SETTINGS
  ------------------------------------------------------------------------ */
  const Settings = {
    init() {
      document.getElementById('notifToggle').addEventListener('change', (e) => this.update({ notifications: e.target.checked }));
      document.getElementById('locationToggle').addEventListener('change', (e) => this.update({ location: e.target.checked }));
      document.getElementById('motionToggle').addEventListener('change', (e) => {
        this.update({ reducedMotion: e.target.checked });
        document.body.classList.toggle('reduced-motion', e.target.checked);
      });
      document.querySelectorAll('#settingsUnitSegment [data-unit-choice]').forEach((btn) => {
        btn.addEventListener('click', () => this.update({ units: btn.dataset.unitChoice }));
      });
      document.getElementById('clearDataBtn').addEventListener('click', () => this.confirmClear());

      const saved = Store.get(KEYS.SETTINGS, { notifications: true, location: true, reducedMotion: false, units: 'km' });
      document.body.classList.toggle('reduced-motion', saved.reducedMotion);
      this.render();
    },

    update(partial) {
      const current = Store.get(KEYS.SETTINGS, {});
      Store.set(KEYS.SETTINGS, { ...current, ...partial });
      this.render();
    },

    render() {
      const s = Store.get(KEYS.SETTINGS, { notifications: true, location: true, reducedMotion: false, units: 'km' });
      document.getElementById('notifToggle').checked = s.notifications !== false;
      document.getElementById('locationToggle').checked = s.location !== false;
      document.getElementById('motionToggle').checked = Boolean(s.reducedMotion);
      document.querySelectorAll('#settingsUnitSegment [data-unit-choice]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.unitChoice === (s.units || 'km'));
      });
    },

    confirmClear() {
      Modal.open('Clear all local data?', `
        <p>This removes your profile, emergency contacts, medical records and notification history from this browser. This can't be undone.</p>
        <div style="display:flex; gap:.7rem;">
          <button class="btn btn-ghost btn-block" id="cancelClearBtn">Cancel</button>
          <button class="btn btn-danger btn-block" id="confirmClearBtn">Clear data</button>
        </div>`, () => {
        document.getElementById('cancelClearBtn').addEventListener('click', () => Modal.close());
        document.getElementById('confirmClearBtn').addEventListener('click', () => {
          [KEYS.PROFILE, KEYS.CONTACTS, KEYS.RECORDS, KEYS.NOTIFS].forEach((k) => Store.remove(k));
          Modal.close();
          Toast.show('info', 'Local data cleared', 'Profile, contacts, records and notifications were removed.');
          Profile.render();
          Records.render();
          SOS.renderContacts();
          Notifs.render();
        });
      });
    }
  };

  /* ------------------------------------------------------------------------
     14. INIT
  ------------------------------------------------------------------------ */
  function init() {
    Theme.init();
    Nav.init();
    Assistant.init();
    SOS.init();
    Hospitals.init();
    Ambulance.init();
    Records.init();
    Profile.init();
    Settings.init();
    Notifs.render();

    // Resume session if a user is already "logged in" (demo persistence)
    const user = Store.get(KEYS.USER, null);
    if (user) {
      Nav.goApp('dashboard');
      Profile.syncTopbar();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
