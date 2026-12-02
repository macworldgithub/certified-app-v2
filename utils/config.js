// Set at build time for staging/production; native builds require HTTPS.
const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || "https://certified-backend.omnisuiteai.com").replace(/\/$/, "");
export default API_BASE_URL;
