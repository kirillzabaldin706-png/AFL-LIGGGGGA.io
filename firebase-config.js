// FIREBASE — веб-ключ публичный по дизайну Google. Защита = Rules + HTTP referrer.
// Не оборачиваем в IIFE, чтобы db/auth были глобальными для app.js / admin.js
window.AFL_DEBUG = window.AFL_DEBUG === true;

const firebaseConfig = {
  apiKey: "AIzaSyDwkGuJuGvIbWgbaaDBgrSXOP6psvazWnY",
  authDomain: "afl-liga.firebaseapp.com",
  databaseURL: "https://afl-liga-default-rtdb.firebaseio.com",
  projectId: "afl-liga",
  storageBucket: "afl-liga.firebasestorage.app",
  messagingSenderId: "900382458173",
  appId: "1:900382458173:web:901c6573a400c1623c4554",
  measurementId: "G-KJEGKKP6KJ"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const db = firebase.database();
const auth = firebase.auth();
window.db = db;
window.auth = auth;

const ADMIN_EMAILS = [
  "AFL-LIGA@mail.ru",
  "afl-liga@mail.ru",
  "admin@afl-league.ru",
  "admin@afl.ru"
];
window.ADMIN_EMAILS = ADMIN_EMAILS;

function isAdminUser(user) {
  if (!user) return false;
  const email = String(user.email || "").trim().toLowerCase();
  if (!email) return false;
  const list = ADMIN_EMAILS.map(e => String(e).toLowerCase());
  if (list.includes(email)) return true;
  // запасные совпадения (если заводили аккаунт с похожим email)
  if (email.indexOf("afl-liga@") === 0) return true;
  if (email === "afl-liga@mail.ru") return true;
  return false;
}
window.isAdminUser = isAdminUser;

const IMGBB_API_KEY = "7211b469b211fbe8eddf7285042eb17d";
window.IMGBB_API_KEY = IMGBB_API_KEY;

async function uploadToImgbb(file) {
  if (!file) return null;
  if (typeof validateImageFile === "function") {
    const check = validateImageFile(file);
    if (!check.ok) {
      if (typeof showToast === "function") showToast(check.error || "Файл отклонён", true);
      return null;
    }
  }
  const formData = new FormData();
  formData.append("image", file);
  try {
    const res = await fetch("https://api.imgbb.com/1/upload?key=" + IMGBB_API_KEY, {
      method: "POST",
      body: formData
    });
    const data = await res.json();
    if (data.success) return data.data.url;
    throw new Error((data.error && data.error.message) || "Upload failed");
  } catch (err) {
    console.error("ImgBB upload error:", err);
    if (typeof showToast === "function") showToast("Ошибка загрузки изображения", true);
    return null;
  }
}
window.uploadToImgbb = uploadToImgbb;

function showToast(msg, isError) {
  isError = !!isError;
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  setTimeout(function () { toast.classList.remove("show"); }, 4000);
}
window.showToast = showToast;

function getPlayerPhoto(player) {
  const placeholder = "https://via.placeholder.com/120x120?text=?";
  if (!player) return { url: placeholder, blurred: true };
  const url = player.photo || placeholder;
  const blurred = !player.consent;
  return { url: url, blurred: blurred };
}
window.getPlayerPhoto = getPlayerPhoto;
