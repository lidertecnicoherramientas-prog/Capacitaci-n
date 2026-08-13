import { getApp, getApps, initializeApp } from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js';
import { arrayUnion, doc, getDoc, getFirestore, serverTimestamp, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js';
import { firebaseConfig, firebaseConfigured } from './firebase-config.js';

// Complete estas 15 preguntas. answer: 0 = opción uno, 1 = opción dos, etc.
const FINAL_EXAM = Array.from({ length: 15 }, () => ({ question: '', options: ['', '', '', ''], answer: -1 }));
const PASSING_SCORE = 12;
const TRAINING_DAYS = 5;
const modules = window.driveContent;
let db, profileRef, profile, ready = false;

const trainingArea = document.querySelector('main > div.mx-auto');
const videoContainer = document.querySelector('#video-container');
const videoList = document.querySelector('#video-list');
const documentsSection = document.querySelector('#documents-list').closest('section');
const isAdmin = () => profile?.role === 'admin';
const currentCategory = () => document.querySelector('.category-btn.bg-brand-50')?.dataset.category || Object.keys(modules)[0];
const currentVideoIndex = () => Number(videoList.querySelector('[data-video-index].bg-brand-50')?.dataset.videoIndex || 0);
const watched = () => new Set(profile?.completedVideos || []);
const videoKey = (category, video) => `${encodeURIComponent(category)}::${video.id}`;
const html = (value = '') => String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;' }[char]));

function allVideos() {
  return Object.entries(modules).flatMap(([category, item]) => (item.videos || [])
    .filter((video) => String(video.id || '').trim())
    .map((video, index) => ({ category, video, index })));
}

function progress() {
  const videos = allVideos();
  const completed = videos.filter(({ category, video }) => watched().has(videoKey(category, video))).length;
  return { total: videos.length, completed, percent: videos.length ? Math.round(completed * 100 / videos.length) : 0 };
}

function deadline() {
  const started = profile?.startedAt?.toMillis?.();
  return started && !isAdmin() ? started + Number(profile.durationDays || TRAINING_DAYS) * 86400000 : null;
}

function isExpired() { return Boolean(deadline() && Date.now() > deadline()); }

function examConfigured() {
  return FINAL_EXAM.every((item) => item.question.trim() && item.options.length === 4 && item.options.every((option) => option.trim()) && Number.isInteger(item.answer) && item.answer >= 0 && item.answer < 4);
}

function injectInterface() {
  trainingArea.insertAdjacentHTML('afterbegin', `
    <section id="training-progress" class="mb-8 rounded-xl border border-slate-200 bg-white p-5 shadow-panel sm:p-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><p class="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Tu ruta de capacitación</p><h2 class="mt-1 text-lg font-semibold tracking-tight text-graphite">Progreso de lecciones</h2></div>
        <div class="text-left sm:text-right"><p id="deadline-status" class="text-sm font-semibold text-slate-700"></p><p id="deadline-detail" class="mt-1 text-xs text-slate-400"></p></div>
      </div>
      <div class="mt-5"><div class="mb-2 flex justify-between text-sm"><span id="progress-copy" class="font-medium text-slate-700"></span><span id="progress-percent" class="font-semibold text-brand-600"></span></div><div class="h-2 overflow-hidden rounded-full bg-slate-100"><div id="progress-fill" class="h-full rounded-full bg-emerald-500 transition-all" style="width:0%"></div></div></div>
      <div id="admin-note" class="mt-4 hidden rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Modo administrador: acceso completo sin plazo ni evaluación obligatoria.</div>
      <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p class="text-xs leading-5 text-slate-400">Los videos siguen disponibles. Reiniciar borra avance y resultado, pero no amplía la fecha límite.</p><button id="reset-progress" type="button" class="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Reiniciar avance</button></div>
    </section>`);
  videoContainer.insertAdjacentHTML('afterend', `<div class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3"><p id="video-status" class="text-xs text-slate-500"></p><button id="mark-viewed" type="button" class="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">Marcar como visto</button></div>`);
  documentsSection.insertAdjacentHTML('afterend', `<section id="final-assessment" class="mt-10 border-t border-slate-200 pt-8"><p class="text-xs font-semibold uppercase tracking-[.14em] text-brand-600">Evaluación final</p><h2 class="mt-2 text-xl font-semibold tracking-tight text-graphite">Evaluación general de capacitación</h2><p class="mt-2 text-sm leading-6 text-slate-500">15 preguntas de opción múltiple. Se aprueba con mínimo ${PASSING_SCORE} respuestas correctas.</p><div id="assessment-content" class="mt-5"></div></section>`);
  document.querySelector('#mark-viewed').addEventListener('click', markViewed);
  document.querySelector('#reset-progress').addEventListener('click', resetProgress);
}

function renderProgress() {
  const data = progress();
  document.querySelector('#progress-copy').textContent = `${data.completed} de ${data.total} videos vistos`;
  document.querySelector('#progress-percent').textContent = `${data.percent}%`;
  document.querySelector('#progress-fill').style.width = `${data.percent}%`;
  document.querySelector('#admin-note').classList.toggle('hidden', !isAdmin());
  document.querySelector('#reset-progress').classList.toggle('hidden', isAdmin());
  const status = document.querySelector('#deadline-status'), detail = document.querySelector('#deadline-detail');
  if (isAdmin()) { status.textContent = 'Acceso de administrador'; detail.textContent = 'Sin límite de tiempo.'; return; }
  const end = deadline(), remaining = end - Date.now();
  if (remaining <= 0) { status.textContent = 'Plazo de capacitación vencido'; detail.textContent = 'Puedes consultar videos, pero no registrar avance ni presentar la evaluación.'; return; }
  status.textContent = `${Math.floor(remaining / 86400000)} d ${Math.floor(remaining % 86400000 / 3600000)} h ${Math.floor(remaining % 3600000 / 60000)} min restantes`;
  detail.textContent = `Fecha límite: ${new Date(end).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}`;
}

function renderVideoState() {
  const category = currentCategory();
  const videos = (modules[category]?.videos || []).filter((video) => String(video.id || '').trim());
  const seen = watched();
  [...videoList.querySelectorAll('[data-video-index]')].forEach((row, index) => {
    const video = videos[index];
    if (!video || !seen.has(videoKey(category, video))) return;
    const badge = row.querySelector('span:first-child'), end = row.lastElementChild;
    badge.className = 'grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-600 text-[11px] font-bold text-white'; badge.textContent = '✓';
    end.className = 'text-xs font-semibold text-emerald-600'; end.textContent = 'Visto';
  });
  const video = videos[currentVideoIndex()], seenNow = video && seen.has(videoKey(category, video));
  const button = document.querySelector('#mark-viewed');
  button.disabled = !video || seenNow || (isExpired() && !isAdmin());
  button.textContent = seenNow ? '✓ Video registrado' : 'Marcar como visto';
  document.querySelector('#video-status').textContent = isExpired() && !isAdmin() ? 'El plazo venció; no se pueden registrar más videos.' : seenNow ? 'Esta lección ya está registrada como vista.' : 'Al terminar la lección, marca el video como visto para guardar tu avance.';
}

async function saveLocation() {
  if (!ready || isAdmin()) return;
  await updateDoc(profileRef, { lastCategory: currentCategory(), lastVideoIndex: currentVideoIndex(), updatedAt: serverTimestamp() });
}

async function markViewed() {
  if (isAdmin() || isExpired()) return;
  const category = currentCategory();
  const video = (modules[category]?.videos || []).filter((item) => String(item.id || '').trim())[currentVideoIndex()];
  if (!video) return;
  const key = videoKey(category, video);
  if (!watched().has(key)) {
    profile.completedVideos = [...(profile.completedVideos || []), key];
    await updateDoc(profileRef, { completedVideos: arrayUnion(key), lastCategory: category, lastVideoIndex: currentVideoIndex(), updatedAt: serverTimestamp() });
  }
  render();
}

function notice(title, body) { return `<div class="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-panel"><h3 class="text-base font-semibold text-slate-700">${html(title)}</h3><p class="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">${html(body)}</p></div>`; }

function examForm() {
  const questions = FINAL_EXAM.map((item, i) => `<fieldset class="rounded-lg border border-slate-200 bg-white p-5"><legend class="px-1 text-sm font-semibold text-slate-800">${i + 1}. ${html(item.question)}</legend><div class="mt-4 grid gap-2">${item.options.map((option, x) => `<label class="flex cursor-pointer items-center gap-3 rounded-md border border-slate-200 px-3 py-2.5 text-sm text-slate-600 hover:border-brand-200 hover:bg-brand-50"><input required type="radio" name="q${i}" value="${x}" class="h-4 w-4 text-brand-600 focus:ring-brand-500"><span>${html(option)}</span></label>`).join('')}</div></fieldset>`).join('');
  return `<form id="final-exam-form" class="rounded-xl border border-slate-200 bg-white p-5 shadow-panel sm:p-6"><div class="grid gap-4 sm:grid-cols-3"><label class="text-sm font-medium text-slate-700">Nombre completo<input id="candidate-name" required type="text" class="mt-2 block w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"></label><label class="text-sm font-medium text-slate-700">Cargo<input id="candidate-position" required type="text" class="mt-2 block w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"></label><label class="text-sm font-medium text-slate-700">Ubicación<input id="candidate-location" required type="text" class="mt-2 block w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"></label></div><div class="mt-5 grid gap-4">${questions}</div><p id="exam-error" class="mt-4 hidden rounded-md border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700"></p><button type="submit" class="mt-6 rounded-md bg-graphite px-5 py-3 text-sm font-semibold text-white hover:bg-black">Enviar evaluación final</button></form>`;
}

function resultCard(result) {
  const person = result.candidate || {};
  return `<div class="rounded-xl border ${result.passed ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'} p-6"><p class="text-xs font-semibold uppercase tracking-[.14em] ${result.passed ? 'text-emerald-700' : 'text-amber-700'}">Evaluación registrada</p><h3 class="mt-2 text-xl font-semibold tracking-tight text-graphite">${result.passed ? 'Capacitación aprobada' : 'Resultado pendiente de aprobación'}</h3><p class="mt-2 text-sm leading-6 text-slate-600">${html(person.fullName || 'Técnico')}, obtuviste <strong>${result.score} de ${result.total}</strong> respuestas correctas.</p><div class="mt-5 flex gap-3">${result.passed ? '<button id="certificate" type="button" class="rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Generar certificado</button>' : ''}<button id="reset-result" type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Reiniciar avance</button></div></div>`;
}

function renderAssessment() {
  const box = document.querySelector('#assessment-content'), data = progress();
  if (isAdmin()) { box.innerHTML = notice('Modo administrador activo', 'Tu perfil tiene acceso completo y no requiere presentar la evaluación general.'); return; }
  if (profile.finalEvaluation) { box.innerHTML = resultCard(profile.finalEvaluation); document.querySelector('#certificate')?.addEventListener('click', printCertificate); document.querySelector('#reset-result')?.addEventListener('click', resetProgress); return; }
  if (isExpired()) { box.innerHTML = notice('Plazo vencido', 'Solicita al administrador una extensión para presentar la evaluación.'); return; }
  if (!data.total || data.completed < data.total) { box.innerHTML = notice('Evaluación bloqueada', `Registra todos los videos como vistos. Llevas ${data.completed} de ${data.total}.`); return; }
  if (!examConfigured()) { box.innerHTML = notice('Evaluación en preparación', 'El administrador debe cargar las 15 preguntas y respuestas correctas en training.js.'); return; }
  box.innerHTML = examForm(); document.querySelector('#final-exam-form').addEventListener('submit', submitExam);
}

async function submitExam(event) {
  event.preventDefault();
  const form = event.currentTarget, candidate = { fullName: form.querySelector('#candidate-name').value.trim(), position: form.querySelector('#candidate-position').value.trim(), location: form.querySelector('#candidate-location').value.trim() };
  const answers = FINAL_EXAM.map((_, index) => form.querySelector(`input[name="q${index}"]:checked`));
  if (!candidate.fullName || !candidate.position || !candidate.location || answers.some((answer) => !answer)) { const error = form.querySelector('#exam-error'); error.textContent = 'Completa los datos y responde las 15 preguntas.'; error.classList.remove('hidden'); return; }
  const score = answers.reduce((sum, answer, index) => sum + (Number(answer.value) === FINAL_EXAM[index].answer ? 1 : 0), 0);
  const result = { score, total: 15, passed: score >= PASSING_SCORE, candidate, submittedAt: new Date().toISOString() };
  await updateDoc(profileRef, { finalEvaluation: result, updatedAt: serverTimestamp() }); profile.finalEvaluation = result; renderAssessment();
}

function printCertificate() {
  const result = profile.finalEvaluation, person = result.candidate, popup = window.open('', '_blank');
  if (!popup) { alert('Permite ventanas emergentes para generar el certificado.'); return; }
  popup.document.write(`<!doctype html><html lang="es"><head><meta charset="UTF-8"><title>Certificado</title><style>body{margin:0;font-family:Arial;color:#20252b}.sheet{box-sizing:border-box;width:297mm;min-height:210mm;margin:auto;padding:25mm;text-align:center;border:14px solid #eab308}.brand{letter-spacing:4px;font-weight:bold;color:#a16207}.title{margin:28px 0 15px;font:42px Georgia}.name{margin:28px 0 12px;font:34px Georgia}.copy{font-size:17px;line-height:1.7}.meta{display:flex;justify-content:space-between;margin-top:35px;padding-top:15px;border-top:1px solid #cbd5e1;text-align:left;font-size:13px}</style></head><body><main class="sheet"><p class="brand">FURIUS · ELITE</p><h1 class="title">Certificado de capacitación</h1><p class="copy">Se certifica que</p><h2 class="name">${html(person.fullName)}</h2><p class="copy">ha aprobado la evaluación general del<br><strong>Centro de Capacitación Técnica FURIUS + ELITE</strong>.</p><p class="copy"><strong>Resultado: ${result.score} de 15 respuestas correctas</strong></p><div class="meta"><span><strong>Cargo</strong><br>${html(person.position)}</span><span><strong>Ubicación</strong><br>${html(person.location)}</span><span><strong>Fecha</strong><br>${new Date().toLocaleDateString('es-CO')}</span></div></main></body></html>`); popup.document.close(); popup.focus(); setTimeout(() => popup.print(), 400);
}

async function resetProgress() {
  if (isAdmin() || !window.confirm('¿Reiniciar avance y resultado? La fecha límite no cambiará.')) return;
  await updateDoc(profileRef, { completedVideos: [], finalEvaluation: null, lastCategory: Object.keys(modules)[0], lastVideoIndex: 0, updatedAt: serverTimestamp() });
  profile.completedVideos = []; profile.finalEvaluation = null; document.querySelector('.category-btn')?.click(); render();
}

function render() { renderProgress(); renderVideoState(); renderAssessment(); }

async function getProfile(user) {
  const reference = doc(db, 'users', user.uid); let snapshot = await getDoc(reference);
  if (!snapshot.exists()) { await setDoc(reference, { email: user.email || '', role: 'tecnico', createdAt: serverTimestamp(), startedAt: serverTimestamp(), durationDays: TRAINING_DAYS, completedVideos: [], lastCategory: Object.keys(modules)[0], lastVideoIndex: 0, finalEvaluation: null, updatedAt: serverTimestamp() }); snapshot = await getDoc(reference); }
  return { reference, data: snapshot.data() };
}

if (firebaseConfigured && modules) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig); db = getFirestore(app);
  onAuthStateChanged(getAuth(app), async (user) => {
    if (!user) return;
    try {
      const record = await getProfile(user); profileRef = record.reference; profile = record.data; ready = true; injectInterface();
      document.querySelectorAll('.category-btn').forEach((button) => button.addEventListener('click', () => setTimeout(async () => { await saveLocation(); render(); }, 0)));
      videoList.addEventListener('click', () => setTimeout(async () => { await saveLocation(); render(); }, 0), true);
      const saved = modules[profile.lastCategory] ? profile.lastCategory : Object.keys(modules)[0]; document.querySelector(`[data-category="${saved}"]`)?.click(); render(); setInterval(render, 30000);
    } catch (error) { console.error(error); alert('No fue posible cargar tu progreso. Revisa Firestore y sus reglas.'); }
  });
}
