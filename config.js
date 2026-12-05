/*
 * PM Hub — configuración central (solo se configura una vez).
 * Este archivo debe estar en la MISMA carpeta que index.html, app.js y styles.css.
 * Pega la URL pública exacta de tu Cloudflare Worker, sin barra final.
 */
window.PM_HUB_CONFIG = Object.freeze({
  workerUrl: 'https://pm-hub-proxy.micaelaars-il9.workers.dev/'
});
