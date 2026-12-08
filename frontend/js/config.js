// Production Render backend URL for hosted frontend (Vercel / Render Static / Netlify)
window.NABHA_CONFIG = {
  API_ORIGIN:
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? 'http://localhost:5000'
      : 'https://nabha-gxjw.onrender.com',
};
