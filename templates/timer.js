// La alarma no depende de un temporizador de JavaScript, que el móvil congela al
// bloquear la pantalla. Se genera un audio con la duración de la infusión
//   aviso de inicio · silencio · aviso del mínimo · silencio · alarma del máximo
// y se reproduce: el sistema lo trata como música y sigue sonando.
const RATE = 8000;
const ALARM_SECONDS = 60;
// Solo Android y con la página a la vista: el iPhone no permite vibrar a las webs.
// 24 repeticiones (48 s): Chrome no admite patrones de más de 99 valores
const ALARM_VIBRATION = Array(24).fill([400, 200, 400, 1000]).flat();
const WATER = "#dfeaea";
const INK = "#17292c";

const $ = (id) => document.getElementById(id);
const arc = (name) => document.querySelector(`#dial .${name}`);
const audio = new Audio();
audio.preload = "auto";
const choices = [...document.querySelectorAll("#options input")];
const testSeconds = Number(new URLSearchParams(location.search).get("segundos")); // ?segundos=20 para probar
const iPhone = /iPhone|iPad/.test(navigator.userAgent);

// idle      sin empezar
// steeping  antes del mínimo
// ready     entre el mínimo y el máximo
// over      máximo superado, sonando la alarma
// finished  retirado, todo parado
let state = "idle";
let steep = null; // { min, max, text }, en segundos
let startedAt = 0;
let ticker = 0;
let wakeLock = null;
let hiddenAt = 0; // cuándo se bloqueó el móvil o se cambió de app
let worstLag = 0; // mayor retraso del audio desde entonces

const running = () => ["steeping", "ready", "over"].includes(state);
const elapsed = () => (Date.now() - startedAt) / 1000;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function selected() {
  const chosen = TEA.steeps[Math.max(0, choices.findIndex((c) => c.checked))];
  if (!(testSeconds > 0)) return chosen;
  return { ...chosen, min: testSeconds * chosen.min / chosen.max, max: testSeconds };
}

// --- Sonido ---------------------------------------------------------------

function bell(samples, at, frequency, volume, length) {
  const start = Math.round(at * RATE);
  const count = Math.min(Math.round(length * RATE), samples.length - start);
  for (let i = 0; i < count; i++) {
    const t = i / RATE;
    const envelope = Math.min(1, t / 0.005) * Math.exp(-5 * t / length);
    const wave = Math.sin(2 * Math.PI * frequency * t) + 0.35 * Math.sin(2 * Math.PI * frequency * 2.01 * t);
    const value = samples[start + i] + 32767 * volume * envelope * wave / 1.35;
    samples[start + i] = Math.max(-32767, Math.min(32767, value));
  }
}

function buildTrack({ min, max }) {
  const buffer = new ArrayBuffer(44 + Math.round((max + ALARM_SECONDS) * RATE) * 2);
  const view = new DataView(buffer);
  const text = (offset, value) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, buffer.byteLength - 8, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, buffer.byteLength - 44, true);

  const samples = new Int16Array(buffer, 44);
  // Inaudible, pero no es silencio digital: evita que el sistema lo dé por parado
  for (let i = 0; i < samples.length; i++) samples[i] = i & 64 ? 1 : 0;

  bell(samples, 0, 880, 0.35, 0.8);
  if (min < max) { // mínimo: dos campanadas lentas, tres veces
    for (let t = 0; t < 6 && min + t < max - 1; t += 2) {
      bell(samples, min + t, 784, 0.6, 1);
      bell(samples, min + t + 0.5, 587.3, 0.6, 1.4);
    }
  }
  for (let t = 0; t < ALARM_SECONDS - 2; t += 2) { // máximo: tres notas rápidas, cada vez más fuerte
    const volume = Math.min(0.9, 0.5 + t * 0.05);
    bell(samples, max + t, 1046.5, volume, 0.35);
    bell(samples, max + t + 0.25, 1318.5, volume, 0.35);
    bell(samples, max + t + 0.5, 1568, volume, 0.9);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function stopAudio() {
  audio.pause();
  if (audio.src) URL.revokeObjectURL(audio.src);
  audio.removeAttribute("src");
  audio.load();
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
}

// Algunos navegadores de Android cortan el audio al bloquear. No hay forma de saberlo
// antes, así que se comprueba al volver y se recuerda para la próxima vez.
const MUTED_KEY = "te-sin-sonido-al-bloquear"; // "1" lo cortó, "0" siguió sonando
function lockAdvice() {
  let muted = null;
  try { muted = localStorage.getItem(MUTED_KEY); } catch { /* modo privado */ }
  if (muted === "1") return "No bloquees el móvil: la última vez este navegador cortó el sonido.";
  if (muted === "0" || iPhone) return "Puedes bloquear el móvil, la alarma sonará. No cierres esta página.";
  return "Deja esta página a la vista: en algunos móviles la alarma no suena con la pantalla bloqueada.";
}
function checkBackgroundAudio() {
  if (!hiddenAt || !audio.src || elapsed() >= steep.max + ALARM_SECONDS) return;
  const away = (Date.now() - hiddenAt) / 1000;
  hiddenAt = 0;
  if (away < 4) return;
  const cut = worstLag > 2 || audio.paused;
  log(`vuelve tras ${away.toFixed(0)} s: audio ${cut ? "CORTADO" : "bien"} (retraso ${worstLag.toFixed(1)} s)`);
  try { localStorage.setItem(MUTED_KEY, cut ? "1" : "0"); } catch { /* modo privado */ }
}

// Registro visible solo en modo prueba (?segundos=20)
function log(text) {
  if (!(testSeconds > 0)) return;
  $("log").hidden = false;
  $("log").textContent += `${startedAt ? elapsed().toFixed(1) : "0.0"} s  ${text}\n`;
}

// El reloj manda: si una llamada u otra app ha parado el audio, se reanuda donde toca
function syncAudio() {
  if (!audio.src || audio.readyState < 1) return;
  const position = elapsed();
  worstLag = Math.max(worstLag, position - audio.currentTime);
  if (document.visibilityState === "visible") checkBackgroundAudio(); // antes de corregir el retraso
  if (position >= steep.max + ALARM_SECONDS) return;
  if (Math.abs(audio.currentTime - position) > 1) audio.currentTime = position;
  if (audio.paused) audio.play().catch(showSoundProblem);
}

function showSoundProblem() {
  if (running()) $("note").textContent = "El móvil no deja reproducir el sonido. Deja esta pantalla a la vista.";
}

function setupLockScreen() {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: TEA.name, artist: `Infusión de ${steep.text} min` });
  const handlers = {
    play: syncAudio,
    // Antes del mínimo no hace nada; después equivale a "ya lo he retirado"
    pause: () => { if (running()) tick(); if (state === "ready" || state === "over") finish(); },
    seekto: null, seekbackward: null, seekforward: null,
  };
  for (const [action, handler] of Object.entries(handlers)) {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* no soportado */ }
  }
}

// --- Pantalla encendida ---------------------------------------------------

async function keepAwake() {
  if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (running()) wakeLock = lock; else lock.release();
  } catch { /* batería baja o no permitido */ }
}

function letSleep() {
  wakeLock?.release();
  wakeLock = null;
}

// --- Taza y anillo --------------------------------------------------------

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (color) => color
  .map((c) => c / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

function setArc(name, from, to) {
  const length = Math.max(0, to - from);
  arc(name).style.visibility = length ? "" : "hidden";
  arc(name).style.strokeDasharray = `${length} 2`;
  arc(name).style.strokeDashoffset = -from;
}

function paint(seconds) {
  const { min, max } = steep;
  const progress = Math.min(1, seconds / max);
  const limit = min / max;
  const gap = min < max ? 0.006 : 0; // separación visible entre los dos tramos
  setArc("track", 0, limit - gap);
  setArc("window", limit + gap, min < max ? 1 - gap : 0);
  setArc("steeping", 0, Math.min(progress, limit - gap));
  setArc("ready", limit + gap, min < max ? Math.min(progress, 1 - gap) : 0);

  const from = rgb(WATER), to = rgb(TEA.color);
  const color = from.map((c, i) => Math.round(c + (to[i] - c) * progress));
  const light = luminance(color);
  const inkContrast = (light + 0.05) / (luminance(rgb(INK)) + 0.05);
  const whiteContrast = 1.05 / (light + 0.05);
  $("cup").style.setProperty("--liquor", `rgb(${color})`);
  $("cup").style.setProperty("--on-liquor", inkContrast >= whiteContrast ? INK : "#fff");
}

// --- Estados --------------------------------------------------------------

function show(next, { button, quiet = false, note }) {
  state = next;
  $("button").textContent = button;
  $("button").className = quiet ? "quiet" : "";
  $("note").textContent = note;
  $("dial").classList.toggle("over", next === "over");
  $("dial").classList.toggle("idle", next === "idle");
  if ($("options")) $("options").style.visibility = next === "idle" ? "" : "hidden"; // sigue ocupando sitio: el botón no se mueve
}

function showIdle() {
  steep = selected();
  show("idle", {
    button: "Empezar",
    note: "Al empezar suena un aviso corto. Si no lo oyes, sube el volumen.",
  });
  $("time").innerHTML = `${steep.text}<small>min</small>`;
  $("under").textContent = TEA.water;
  document.title = TEA.name;
  paint(0);
}

function start() {
  steep = selected();
  hiddenAt = 0;
  audio.src = URL.createObjectURL(buildTrack(steep));
  startedAt = Date.now();
  log(`empieza · pantalla encendida: ${"wakeLock" in navigator ? "sí" : "no disponible sin https"}`);
  audio.play().then(() => { startedAt = Date.now() - audio.currentTime * 1000; }, showSoundProblem);
  show("steeping", {
    button: "Cancelar",
    quiet: true,
    note: lockAdvice(),
  });
  setupLockScreen();
  keepAwake();
  ticker = setInterval(tick, 250);
  tick();
}

function tick() {
  const now = elapsed();
  const { min, max } = steep;
  syncAudio();
  paint(now);

  if (now >= max) {
    if (state !== "over") {
      show("over", { button: "Parar alarma", note: TEA.remove });
      navigator.vibrate?.(ALARM_VIBRATION);
    }
    $("time").textContent = "Listo";
    $("under").textContent = `Hace ${clock(now - max)}`;
    document.title = `Listo · ${TEA.name}`;
    if (now >= max + ALARM_SECONDS && audio.src) { // nadie la ha parado: calla, pero sigue contando
      stopAudio();
      letSleep();
      $("button").textContent = "Ya lo he retirado";
    }
    return;
  }

  if (now >= min && state !== "ready") {
    show("ready", { button: "Ya lo he retirado", note: "Cuanto más lo dejes, más intenso. La alarma suena al llegar al máximo." });
    navigator.vibrate?.([300, 200, 300]);
  }
  const left = clock(Math.ceil((state === "ready" ? max : min) - now));
  $("time").textContent = left;
  $("under").textContent = state === "ready" ? "Ya está en su punto" : min < max ? "para el mínimo" : "Infusionando";
  document.title = `${left} · ${TEA.name}`;
}

function finish() {
  const total = elapsed();
  clearInterval(ticker);
  stopAudio();
  navigator.vibrate?.(0);
  show("finished", { button: "Preparar otra", note: "" });
  $("time").textContent = "Listo";
  $("under").textContent = `Infusión de ${clock(total)}`;
  document.title = TEA.name;
  letSleep();
}

function reset() {
  if (state === "finished" && choices.length) { // la siguiente infusión de las mismas hojas
    (choices[choices.findIndex((c) => c.checked) + 1] ?? choices[0]).checked = true;
  }
  clearInterval(ticker);
  state = "idle";
  stopAudio();
  letSleep();
  showIdle();
}

$("button").addEventListener("click", () => {
  if (state === "idle") start();
  else if (state === "ready" || state === "over") finish();
  else reset();
});
try { $("back").href = "../" + (sessionStorage.getItem("carta") ?? ""); } catch { /* modo privado */ } // conserva el filtro
$("back").addEventListener("click", (event) => {
  if (!running()) return;
  if (confirm("Si vuelves a la carta se cancela el temporizador. ¿Quieres salir?")) reset();
  else event.preventDefault();
});
choices.forEach((choice) => choice.addEventListener("change", showIdle));
for (const event of ["playing", "pause", "error"]) audio.addEventListener(event, () => log(`audio: ${event} en ${audio.currentTime.toFixed(1)} s`));
for (const event of ["freeze", "resume"]) document.addEventListener(event, () => log(`página: ${event}`));
document.addEventListener("visibilitychange", () => {
  if (running()) log(document.visibilityState === "visible" ? "pantalla visible" : "pantalla oculta");
  if (running() && document.visibilityState === "hidden") { hiddenAt = Date.now(); worstLag = 0; }
  if (!running() || document.visibilityState !== "visible") return;
  tick();
  if (audio.src) keepAwake();
});
showIdle();
