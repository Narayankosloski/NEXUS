// Copie este arquivo para firebase.config.js apenas quando tiver um projeto Firebase real.
// Não preencha com valores inventados e nunca versione credenciais privadas.
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(Boolean);
