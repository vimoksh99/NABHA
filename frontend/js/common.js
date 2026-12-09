const API_ORIGIN =
  (window.NABHA_CONFIG && window.NABHA_CONFIG.API_ORIGIN) ||
  (window.location.port === '5000' ? '' : 'http://localhost:5000');
const API_BASE = `${API_ORIGIN}/api/v1`;

const I18N = {
  EN: {
    brand: 'Nabha Vidya',
    tagline: 'Digital Learning for Rural Schools • Classes 6–12',
    heroTitle: 'Quality Learning for Every Classroom in Nabha',
    selectRole: 'Choose Your Portal — Protected with 6-digit OTP verification, JWT authentication & Role-Based Access Control.',
    student: 'Student',
    teacher: 'Teacher',
    admin: 'Administrator',
    signIn: 'Sign In',
    register: 'Register',
    logout: 'Sign Out',
    overview: 'Progress & Charts',
    courses: 'Courses & Library',
    exams: 'Online Examinations',
    assignments: 'Assignments',
    communication: 'Doubts & Announcements',
    ai: 'Google Gemini AI Tutor',
  },
  PA: {
    brand: 'ਨਾਭਾ ਵਿਦਿਆ',
    tagline: 'ਪੇਂਡੂ ਸਕੂਲਾਂ ਲਈ ਡਿਜੀਟਲ ਸਿੱਖਿਆ • ਜਮਾਤ 6–12',
    heroTitle: 'ਨਾਭਾ ਦੇ ਹਰ ਕਲਾਸਰੂਮ ਲਈ ਮਿਆਰੀ ਸਿੱਖਿਆ',
    selectRole: 'ਆਪਣਾ ਪੋਰਟਲ ਚੁਣੋ — 6-ਅੰਕਾਂ ਦੇ OTP, JWT ਅਤੇ ਰੋਲ-ਅਧਾਰਤ ਸੁਰੱਖਿਆ ਨਾਲ।',
    student: 'ਵਿਦਿਆਰਥੀ',
    teacher: 'ਅਧਿਆਪਕ',
    admin: 'ਪ੍ਰਸ਼ਾਸਕ',
    signIn: 'ਲੌਗਇਨ ਕਰੋ',
    register: 'ਖਾਤਾ ਬਣਾਓ',
    logout: 'ਬਾਹਰ ਜਾਓ',
    overview: 'ਪ੍ਰਗਤੀ ਅਤੇ ਚਾਰਟ',
    courses: 'ਕੋਰਸ ਅਤੇ ਲਾਇਬ੍ਰੇਰੀ',
    exams: 'ਆਨਲਾਈਨ ਪ੍ਰੀਖਿਆਵਾਂ',
    assignments: 'ਅਸਾਈਨਮੈਂਟ',
    communication: 'ਸ਼ੱਕ ਅਤੇ ਐਲਾਨ',
    ai: 'AI ਅਧਿਆਪਕ',
  },
  HI: {
    brand: 'नाभा विद्या',
    tagline: 'ग्रामीण विद्यालयों के लिए डिजिटल शिक्षा • कक्षा 6–12',
    heroTitle: 'नाभा के हर कक्षा-कक्ष के लिए गुणवत्तापूर्ण शिक्षा',
    selectRole: 'अपना पोर्टल चुनें — 6-अंकीय OTP, JWT और भूमिका-आधारित सुरक्षा के साथ।',
    student: 'छात्र',
    teacher: 'शिक्षक',
    admin: 'प्रशासक',
    signIn: 'लॉगिन करें',
    register: 'खाता बनाएं',
    logout: 'लॉगआउट',
    overview: 'प्रगति और चार्ट',
    courses: 'पाठ्यक्रम और सामग्री',
    exams: 'ऑनलाइन परीक्षाएं',
    assignments: 'असाइनमेंट',
    communication: 'शंकाएं और घोषणाएं',
    ai: 'AI शिक्षक',
  },
};

function getLang() {
  return localStorage.getItem('nabha_lang') || 'EN';
}

function setLang(lang) {
  localStorage.setItem('nabha_lang', lang);
  window.location.reload();
}

function t(key) {
  const lang = getLang();
  return (I18N[lang] && I18N[lang][key]) || I18N.EN[key] || key;
}

function getToken() {
  const tok = localStorage.getItem('nabha_token');
  if (!tok || tok === 'undefined' || tok === 'null') return null;
  return tok;
}

function getUser() {
  try {
    const raw = localStorage.getItem('nabha_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveAuth(token, user) {
  localStorage.setItem('nabha_token', token);
  localStorage.setItem('nabha_user', JSON.stringify(user));
}

function logout() {
  localStorage.removeItem('nabha_token');
  localStorage.removeItem('nabha_user');
  window.location.href = '/';
}

async function apiRequest(path, options = {}) {
  const headers = options.headers ? { ...options.headers } : {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && window.location.pathname.includes('dashboard')) {
    logout();
    throw new Error(data.message || 'Session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLangButtons(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const current = getLang();
  const opts = [
    { code: 'EN', label: 'English' },
    { code: 'PA', label: 'ਪੰਜਾਬੀ' },
    { code: 'HI', label: 'हिन्दी' },
  ];
  el.innerHTML = opts
    .map(
      (o) => `<button type="button" onclick="setLang('${o.code}')" class="rounded-lg px-2.5 py-1 text-xs font-bold transition ${
        current === o.code ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
      }">${o.label}</button>`
    )
    .join('');
}
