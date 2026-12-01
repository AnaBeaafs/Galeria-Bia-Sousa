/* ============================================
   FIREBASE CONFIG — Auth + Firestore + Storage
   Substitua o firebaseConfig pelos dados do
   SEU projeto (Console Firebase → ⚙️ → Seus apps)
   ============================================ */

const firebaseConfig = {
  apiKey: "AIzaSyAKLnQM3JDXHO2YtqXc5WLcCU9yjrrXcmc",
  authDomain: "galeria-virtual-v2.firebaseapp.com",
  projectId: "galeria-virtual-v2",
  storageBucket: "galeria-virtual-v2.firebasestorage.app",
  messagingSenderId: "1095049105344",
  appId: "1:1095049105344:web:d1f710c50b8ebccb030225"
};

const COL_GALERIAS = "galerias";
const COL_CLIENTES = "clientes";

let auth = null;
let db = null;
let storage = null;

if (typeof firebase === "undefined") {
  console.error("[Galeria] SDK Firebase não carregou.");
} else {
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    auth = firebase.auth();
    db = firebase.firestore();
    storage = firebase.storage();
    console.log("Firebase OK (Auth + Firestore + Storage)");
  } catch (e) {
    console.error("Erro Firebase:", e);
  }
}
