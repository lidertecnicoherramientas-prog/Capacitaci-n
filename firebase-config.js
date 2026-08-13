// Pega aquÃ­ la configuraciÃ³n de la aplicaciÃ³n web que entrega Firebase Console.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-analytics.js";

// Esta configuraciÃ³n identifica el proyecto, pero NO sustituye las reglas de seguridad.
export const firebaseConfig = {
  apiKey: 'AIzaSyBH6yxGfGEh5IO6sEaQ0mxl-h_I2mkhhcA',
  authDomain: 'base-de-datos-6616c.firebaseapp.com',
  projectId: 'base-de-datos-6616c',
  storageBucket: 'base-de-datos-6616c.firebasestorage.app',
  messagingSenderId: '887540032813',
  appId: '1:887540032813:web:bc4a8973e328f48b499fa4',
  measurementId: "G-M5LXT9G42N"
};
// Initialize Firebase
  const app = initializeApp(firebaseConfig);
  const analytics = getAnalytics(app);

export const firebaseConfigured = !Object.values(firebaseConfig).some((value) => String(value).startsWith('REEMPLAZA_'));

