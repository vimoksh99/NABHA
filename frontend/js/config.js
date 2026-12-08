// Set your deployed Render backend URL here for production frontend hosting (e.g. Vercel / Render Static)
window.NABHA_CONFIG = {
  API_ORIGIN:
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? 'http://localhost:5000'
      : 'https://YOUR-RENDER-BACKEND.onrender.com',
};
