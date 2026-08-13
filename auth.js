import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword
} from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js';
import { firebaseConfig, firebaseConfigured } from './firebase-config.js';

const warning = document.querySelector('#firebase-warning');
const loginForm = document.querySelector('#login-form');

function showError(elementId, message) {
  const element = document.querySelector(elementId);
  element.textContent = message;
  element.classList.remove('hidden');
}

function clearError(elementId) {
  const element = document.querySelector(elementId);
  element.textContent = '';
  element.classList.add('hidden');
}

function readableAuthError(error) {
  const messages = {
    'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
    'auth/invalid-email': 'Escribe un correo válido.',
    'auth/user-disabled': 'Este acceso fue deshabilitado. Contacta al administrador.',
    'auth/too-many-requests': 'Se han realizado muchos intentos. Intenta más tarde.'
  };
  return messages[error.code] || 'No fue posible completar la operación. Verifica la configuración de Firebase.';
}

function setLoading(button, isLoading, label) {
  button.disabled = isLoading;
  button.classList.toggle('opacity-60', isLoading);
  button.classList.toggle('cursor-not-allowed', isLoading);
  button.textContent = isLoading ? 'Procesando…' : label;
}

if (!firebaseConfigured) {
  warning.classList.remove('hidden');
  loginForm.querySelectorAll('input, button').forEach((element) => { element.disabled = true; });
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);

  // Los accesos se crean únicamente desde Firebase Console (Authentication > Add user).
  // No hay registro público: si ya hay una sesión activa, se salta directo al panel.
  onAuthStateChanged(auth, (user) => {
    if (user) window.location.replace('panel.html');
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError('#login-error');
    const email = document.querySelector('#login-email').value.trim();
    const password = document.querySelector('#login-password').value;
    const button = document.querySelector('#login-submit');
    setLoading(button, true, 'Ingresar al centro técnico');

    try {
      await signInWithEmailAndPassword(auth, email, password);
      window.location.replace('panel.html');
    } catch (error) {
      showError('#login-error', readableAuthError(error));
    } finally {
      setLoading(button, false, 'Ingresar al centro técnico');
    }
  });
}
