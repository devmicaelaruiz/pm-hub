'use strict';
/* =====================================================================
   PM Hub — app.js
   Web estática (GitHub Pages) + proxy Cloudflare Worker (Zendesk, Slack, IA)
   ===================================================================== */

const VERSION = 'v6.10.0';
const DEFAULT_WORKER_URL = String((window.PM_HUB_CONFIG && window.PM_HUB_CONFIG.workerUrl) || '').trim().replace(/\/+$/, '');

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const HITOS = [['alcance', 'Documento de alcance'], ['implementacion', 'Implementación'], ['qaInterna', 'Pruebas QA'], ['cierre-proyecto', 'Cierre de proyecto']];
const HITOS_NAME = { produccion: 'Pase a producción', qaCliente: 'Pruebas QA cliente', qaGeneral: 'Pruebas QA general' };
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const trunc = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoLocal = d => `${isoDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
/* «2026-12-24T00:00:00Z» lo escribía el Gantt para decir «ese día»: leído como hora UTC, en Perú caía el día anterior. */
const dueFix = v => v ? String(v).replace(/^(\d{4}-\d\d-\d\d)T00:00:00(\.000)?Z$/, '$1') : v;
const dueSplit = v => { v = dueFix(v) || ''; if (v.length <= 10) return { date: v, time: '' }; const d = new Date(v); return isNaN(d) ? { date: v.slice(0, 10), time: '' } : { date: isoDay(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; };
const dueJoin = (d, t) => d ? (t ? `${d}T${t}` : d) : '';
const parseDue = v => { v = dueFix(v); return v ? new Date(v.length <= 10 ? v + 'T23:59:00' : v) : null; };
const fmtDue = v => {
  v = dueFix(v);
  if (!v) return '—';
  const d = new Date(v.length <= 10 ? v + 'T00:00:00' : v);
  return v.length <= 10 ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fmtTS = v => {
  const d = new Date(v); if (isNaN(d)) return '';
  const hoy = isoDay(d) === isoDay(new Date());
  return (hoy ? 'hoy' : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`) + ` ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const ago = v => {
  const m = Math.round((Date.now() - new Date(v)) / 60000);
  if (isNaN(m)) return '';
  if (m < 1) return 'ahora'; if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60); if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
};
const clock = ms => { const s = Math.floor(ms / 1000); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
const initials = n => String(n || '?').split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

/* ---------- iconos ---------- */
const ICONS = {
  sliders: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  'shield-check': '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  chart: '<line x1="4" y1="20" x2="20" y2="20"/><rect x="5" y="11" width="4" height="7"/><rect x="10" y="6" width="4" height="12"/><rect x="15" y="13" width="4" height="5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  layout: '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
  check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/>',
  archive: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  chev: '<polyline points="6 9 12 15 18 9"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  mail: '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  up: '<polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
};
const ic = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

/* ---------- constantes ---------- */
const TYPES = { pry: 'Proyecto', evo: 'Evolutivo', dt: 'Deuda técnica', sop: 'Soporte', otro: 'Otro', plt: 'Piloto', dm: 'Demo', slack: 'Solo Slack' };
/* Cómo se nombra un ticket en pantalla: número de Zendesk, o código del requerimiento de Slack. */
const tRef = t => String(t.id).startsWith('slack:') ? (t.ticketCode || '#' + (t.slackName || 'canal de Slack')) : '#' + t.id;
const STATUSES = ['En Inference', 'Listo para Tecnología', 'En Tecnología', 'Esperando cliente', 'Esperando proveedor', 'En pruebas', 'En espera', 'Bloqueado', 'Cerrado'];
const ticketStatusOptions = () => [...STATUSES, ...((S && Array.isArray(S.customTicketStatuses)) ? S.customTicketStatuses : [])].filter((x, i, a) => x && a.findIndex(y => norm(y) === norm(x)) === i);
const OWN = { cliente: 'Cliente', inference: 'Inference' };
const TPL_VARS = ['ticket', 'asunto', 'cliente', 'contacto', 'estado', 'resumen', 'siguientes_pasos', 'pendientes_cliente', 'pendientes_inference', 'minuta', 'proxima_reunion', 'fecha', 'yo'];

function defaultPlanTemplate() {
  const phases = [
    ['Aprobación del documento de Alcance', 'Cliente', '2026-12-02', 'Esperando cliente'],
    ['Entrega de lista de usuarios', 'Cliente', '2026-12-02', 'Esperando cliente'],
    ['Conectividad', 'Luis Rentería', '2026-12-02', 'Por iniciar'],
    ['Pruebas Unitarias', 'Jaime', '', 'Por iniciar'],
    ['Pruebas Internas', 'Luis Alvarez', '', 'Por iniciar'],
    ['Pruebas QA Clientes', 'Cliente', '', 'Por iniciar'],
    ['Capacitaciones', 'LA', '', 'Por iniciar'],
    ['Instalación de softphone', 'Cliente', '', 'Por iniciar'],
    ['Memoria Técnica', 'Rodrigo', '', 'Por iniciar'],
    ['Pase a Producción', 'Rodrigo', '', 'Por iniciar'],
    ['Marcha Blanca', 'Cliente', '', 'Por iniciar'],
    ['Transferencia a Operaciones', 'Rodrigo', '', 'Por iniciar'],
    ['Conformidad de Operaciones', 'Jair', '', 'Por iniciar'],
    ['Conformidad de Cliente (Marcha Blanca)', 'Cliente', '', 'Por iniciar'],
    ['Cierre de Proyecto', 'Project Manager (por definir)', '', 'Por iniciar'],
  ];
  return { id: 'plan-default', name: 'Proyecto estándar', updatedAt: 0, updatedBy: '', items: phases.map((x, i) => ({ id: 'phase-' + (i + 1), text: x[0], who: x[1], start: x[2], end: x[2], kind: 'tarea', area: 'Proyectos', status: x[3], order: i + 1 })) };
}
function defaultTemplates() {
  return [
    { id: 'tp_update', name: 'Update de estado', body: 'Hola {{contacto}},\n\nTe comparto el estado del ticket #{{ticket}} – {{asunto}}:\n\nEstado actual: {{estado}}\n{{resumen}}\n\nPendientes de Inference:\n{{pendientes_inference}}\n\nPendientes del cliente:\n{{pendientes_cliente}}\n\nPróximos pasos:\n{{siguientes_pasos}}\n\nQuedo atento a tus comentarios.\n\nSaludos,\n{{yo}}' },
    { id: 'tp_next', name: 'Solicitar siguientes pasos / información', body: 'Hola {{contacto}},\n\nPara poder avanzar con el ticket #{{ticket}} – {{asunto}} necesitamos lo siguiente de tu parte:\n\n{{pendientes_cliente}}\n\nCon esa información podremos continuar con:\n{{siguientes_pasos}}\n\nQuedo atento a tus comentarios.\n\nSaludos,\n{{yo}}' },
    { id: 'tp_remind', name: 'Recordatorio de pendientes al cliente', body: 'Hola {{contacto}},\n\nTe escribo para dar seguimiento al ticket #{{ticket}} – {{asunto}}. Seguimos a la espera de:\n\n{{pendientes_cliente}}\n\nAvísame si necesitas apoyo o una reunión para destrabarlo.\n\nSaludos,\n{{yo}}' },
    { id: 'tp_minuta', name: 'Minuta de reunión', body: 'Hola {{contacto}},\n\nGracias por la reunión de hoy ({{fecha}}). Te comparto lo conversado sobre el ticket #{{ticket}} – {{asunto}}:\n\n{{minuta}}\n\nPendientes del cliente:\n{{pendientes_cliente}}\n\nPendientes de Inference:\n{{pendientes_inference}}\n\nPróxima reunión: {{proxima_reunion}}\n\nQuedo atento a tus comentarios.\n\nSaludos,\n{{yo}}' },
    { id: 'tp_close', name: 'Cierre de ticket', body: 'Hola {{contacto}},\n\nDamos por concluido el ticket #{{ticket}} – {{asunto}}.\n\nResumen:\n{{resumen}}\n\nSi detectas algo adicional, puedes responder a este correo y lo retomamos.\n\nSaludos,\n{{yo}}' },
  ];
}

/* ---------- estado persistente ---------- */
const LS = 'pm_state_v1', LC = 'pm_cache_v1';
function defaults() {
  return {
    settings: {
      workerUrl: '', pollSec: 60, slackPollSec: 120,
      keywords: 'evolutivo, deuda técnica, proyecto', internalDomains: 'inferencelabs9.com',
      myName: '', dailyTime: '17:30', staleDays: 2, leadMin: 60, replyHours: 4,
      notif: true, includeSolved: false, syncKV: true, autoAI: false, autoClose: true, purgeClosed: true, autoCloseSummary: true, autoCloseMin: 10, aiPerHour: 40, aiProvider: 'auto', geminiModel: '', groqModel: '', autoDates: true, dateOwner: 'Giancarlo Guzmán', pmPlaybook: '',
      areas: 'Tecnología, Operaciones, QA, Proyectos, Comercial, Cliente', provider: 'Inference Labs9',
    },
    customTicketStatuses: [],
    slackNoTicket: [], slackSpaces: {},
    globalPlan: [],
    kpiCatalog: defaultKpiCatalog(),
    kpiMeasurements: [], kpiSnapshots: [], kpiItems: [],
    folders: [{ id: 'f1', name: 'Mis dashboards', open: true, dashboards: [{ id: 'd1', name: 'Pendientes de respuesta', filters: { types: [], q: '', status: '', client: '', owner: '', slack: '', attention: true } }] }],
    tickets: {}, statusManual: [], clientStatuses: [], archive: [], clientCfg: {}, viewAll: null, gone: {}, log: [], notifications: [], notified: {}, templates: defaultTemplates(), planTemplate: defaultPlanTemplate(), clientUpdates: [], adminAudit: [], lastDaily: '', lastSync: 0,
  };
}
const loadJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v || def; } catch { return def; } };
let S = (() => { const d = defaults(), s = loadJSON(LS, null); const r = s ? { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } } : d; if (DEFAULT_WORKER_URL) r.settings.workerUrl = DEFAULT_WORKER_URL; delete r.settings.appKey; return r; })();
S.statusManual = Array.isArray(S.statusManual) ? S.statusManual : [];
S.clientUpdates = Array.isArray(S.clientUpdates) ? S.clientUpdates : [];
S.clientStatuses = Array.isArray(S.clientStatuses) ? S.clientStatuses : [];
S.adminAudit = Array.isArray(S.adminAudit) ? S.adminAudit : [];
S.customTicketStatuses = Array.isArray(S.customTicketStatuses) ? S.customTicketStatuses.filter(x => typeof x === 'string' && x.trim()) : [];
S.slackNoTicket = Array.isArray(S.slackNoTicket) ? [...new Set(S.slackNoTicket.map(String))] : [];
S.slackSpaces = S.slackSpaces && typeof S.slackSpaces === 'object' && !Array.isArray(S.slackSpaces) ? S.slackSpaces : {};
S.globalPlan = Array.isArray(S.globalPlan) ? S.globalPlan : [];
S.kpiCatalog = Array.isArray(S.kpiCatalog) ? S.kpiCatalog : defaultKpiCatalog();
S.kpiMeasurements = Array.isArray(S.kpiMeasurements) ? S.kpiMeasurements : [];
S.kpiSnapshots = Array.isArray(S.kpiSnapshots) ? S.kpiSnapshots : [];
S.planTemplate = S.planTemplate === undefined ? defaultPlanTemplate() : (S.planTemplate && Array.isArray(S.planTemplate.items) ? S.planTemplate : null);
/* v2.0: la IA pasa a ser bajo demanda y el cierre automático se enciende (una sola vez por navegador) */
if ((S.settings.settingsVer || 0) < 2) { S.settings.autoAI = false; S.settings.autoClose = true; S.settings.autoCloseMin = 10; S.settings.settingsVer = 2; }
if ((S.settings.settingsVer || 0) < 3) { S.settings.purgeClosed = true; S.settings.settingsVer = 3; }
// v4: toda operación de IA es explícita y manual. Nunca analizar en segundo plano.
if ((S.settings.settingsVer || 0) < 5) S.settings.aiPerHour = 40;
S.settings.autoAI = false; S.settings.settingsVer = 5;
S.kpiItems = Array.isArray(S.kpiItems) ? S.kpiItems : [];
let C = { forms: [], fields: [], users: {}, comments: {}, slack: {}, slackMembers: {}, slackUsers: {}, slackDirectory: [], slackDirectoryErr: '', channels: [], workspaceUrl: '', base: '', health: null, allowedTicketIds: null, zendeskTicketIds: null, allowedSlackChannelIds: null, audioMeta: {}, ...loadJSON(LC, {}) };
// La identidad del propietario siempre se confirma contra /me en el Worker; no se confía en owner guardado en localStorage.
C.zendeskTicketIds = Array.isArray(C.zendeskTicketIds) ? C.zendeskTicketIds.map(String) : null;
C.identityVerified = false;
C.me = null;
const isSlackOnlyRecord = t => !!(t && (t.slackOnly === true || String(t.id || '').startsWith('slack:') || (String(t.type || '').toLowerCase() === 'slack' && !String(t.ticketNo || '').trim())));

function auditTicket(t, action, detail = '') {
  if (!t) return;
  const entry = { id: uid(), at: Date.now(), by: meName() || 'sistema', action: String(action || 'actualización'), detail: String(detail || '').slice(0, 500) };
  t.audit = Array.isArray(t.audit) ? t.audit : [];
  t.audit.push(entry); if (t.audit.length > 150) t.audit = t.audit.slice(-150);
  t.updatedBy = entry.by; t.updatedAtAudit = entry.at;
}
function auditAdmin(action, detail = '') {
  S.adminAudit = Array.isArray(S.adminAudit) ? S.adminAudit : [];
  S.adminAudit.push({ id: uid(), at: Date.now(), by: meName() || 'sistema', action: String(action || ''), detail: String(detail || '').slice(0, 500) });
  if (S.adminAudit.length > 250) S.adminAudit = S.adminAudit.slice(-250);
}
let saveT = null;
function persistLocal() {
  if (UI.noPersist) return;
  try { localStorage.setItem(LS, JSON.stringify(S)); }
  catch (e) {
    // Sin espacio: una copia local a medias se confundiría con borrados. Se descarta y se recarga desde el servidor.
    localStorage.removeItem(LS); localStorage.removeItem(BASE_K);
    try { localStorage.setItem(LS, JSON.stringify({ settings: S.settings })); } catch (err) { console.warn('No se pudo guardar el estado local de PM Hub:', err); }
  }
  try { localStorage.setItem(LC, JSON.stringify(C)); }
  catch (e) {
    for (const k in C.comments) C.comments[k] = (C.comments[k] || []).slice(-12);
    for (const k in C.slack) C.slack[k] = (C.slack[k] || []).slice(-25);
    try { localStorage.setItem(LC, JSON.stringify(C)); }
    catch (err) { console.warn('No se pudo guardar la caché local de PM Hub:', err); }
  }
}
function flushSave() {
  clearTimeout(saveT);
  persistLocal();
}
function activeTicketWriteModule() {
  const t = UI.route.v === 'ticket' ? S.tickets[UI.route.id] : null;
  if (UI.route.v === 'home') return ['ticket', 'pending', 'dash', 'status', 'gantt', 'cal'].find(canEditModule) || 'home';
  if (!t || !isSlackOnlyRecord(t)) return moduleForRoute();
  const tab = UI.tab[t.id] || 'seg';
  if (canEditModule('ticket')) return 'ticket';
  return ({ gantt: 'gantt', meet: 'meetings', slack: 'slack', access: 'slack', tpl: 'templates' })[tab] || 'ticket';
}
const PEND_K = 'pm_pending_v1';
const saveLabel = () => SH.err ? 'Sin guardar' : SH.busy || isPending() ? 'Guardando…' : 'Guardado';
function setPending(on, mod = '1') { setTimeout(() => { const x = document.getElementById('saveMsg'); if (x) x.textContent = saveLabel(); }, 60); try { on ? localStorage.setItem(PEND_K, mod) : localStorage.removeItem(PEND_K); } catch { } }
const isPending = () => !!localStorage.getItem(PEND_K);
const writableModule = m => { const p = localStorage.getItem(PEND_K); if (p && p !== '1' && canEditModule(p)) return p; return canEditModule(m) ? m : ['ticket', 'pending', 'dash', 'status', 'gantt', 'cal'].find(canEditModule) || m; };
/* Deja los datos compartidos en blanco; los ajustes del navegador se conservan. */
function blankShared() {
  const d = defaults(); S.tickets = {}; S.notifications = []; S.notified = {}; S.gone = {}; S.log = [];
  SH_TOP.forEach(k => { S[k] = d[k]; });
  SH.base = null; SH.rev = 0; try { localStorage.removeItem(BASE_K); } catch { } setPending(false);
}
function save(syncDelay = 1500, moduleOverride = '') {
  const syncModule = moduleOverride || activeTicketWriteModule();
  const writeModule = syncModule === 'clientStatus' && canEditModule('status') ? 'status' : syncModule;
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    persistLocal();
    try {
      if (canSyncShared() && canEditModule(writeModule)) {
        if (!same(extractShared(), SH.base ? SH.base.data : pristine())) setPending(true, writeModule);
        if (SH.quiet) SH.dirty = true;
        else kvSoon(writeModule, Math.min(syncDelay, 1500));
      }
    } catch (e) { console.warn('No se pudo programar la sincronización:', e); }
  }, 180);
}

/* ---------- sesión (login contra el Worker) ---------- */
const SESS = 'pm_session_v1';
function session() { try { const s = JSON.parse(localStorage.getItem(SESS)); if (s && s.token && s.exp > Date.now() && typeof s.owner === 'boolean') return s; } catch { } return null; }
async function login(url, user, password, remember) {
  let r;
  try { r = await fetch(url + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user, password, remember }) }); }
  catch { throw new Error('No se pudo conectar con el Worker. Revisa la URL.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
  const previous = session();
  C.identityVerified = false; C.me = null;
  if (!previous || previous.user !== j.user) {
    S.tickets = {}; S.statusManual = []; S.clientStatuses = []; S.clientUpdates = []; S.archive = []; S.clientCfg = {}; S.folders = defaults().folders; S.log = []; S.notifications = []; S.notified = {}; S.adminAudit = []; S.customTicketStatuses = []; S.slackNoTicket = []; S.slackSpaces = {}; S.globalPlan = []; S.kpiCatalog = defaults().kpiCatalog; S.kpiMeasurements = []; S.kpiSnapshots = []; S.templates = defaults().templates; S.planTemplate = defaults().planTemplate; S.viewAll = null; S.gone = {};
    C.forms = []; C.fields = []; C.users = {}; C.base = ''; C.health = null; C.comments = {}; C.slack = {}; C.slackMembers = {}; C.slackUsers = {}; C.slackDirectory = []; C.slackDirectoryErr = ''; C.channels = []; C.workspaceUrl = ''; C.teamId = ''; UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.loading = false; UI.slackView.tab = 'channels'; C.allowedTicketIds = null; C.zendeskTicketIds = null; C.allowedSlackChannelIds = null; C.owedAI = {}; C.aiUse = null; C.me = null; UI.tabs = []; UI.tab = {}; UI.ticketAcl = {}; UI.dailyText = ''; UI.extra = {}; UI.techRes = {};
  }
  // Por seguridad, un colaborador nunca debe reutilizar tickets almacenados en el navegador antes de la validación del Worker.
  if (j.owner !== true) {
    S.tickets = {}; S.statusManual = []; S.clientStatuses = []; S.clientUpdates = []; S.adminAudit = []; S.archive = []; S.clientCfg = {}; S.folders = defaults().folders; S.gone = {}; S.log = []; S.notifications = []; S.notified = {}; S.customTicketStatuses = []; S.slackNoTicket = []; S.slackSpaces = {}; S.globalPlan = []; S.kpiCatalog = defaults().kpiCatalog; S.kpiMeasurements = []; S.kpiSnapshots = []; S.templates = defaults().templates; S.planTemplate = defaults().planTemplate; S.viewAll = null;
    C.forms = []; C.fields = []; C.users = {}; C.base = ''; C.health = null; C.comments = {}; C.slack = {}; C.slackMembers = {}; C.slackUsers = {}; C.slackDirectory = []; C.slackDirectoryErr = ''; C.allowedTicketIds = null; C.zendeskTicketIds = null; C.allowedSlackChannelIds = null; C.channels = []; UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.loading = false; UI.slackView.tab = 'channels'; C.workspaceUrl = ''; C.teamId = ''; C.me = null; UI.tabs = []; UI.tab = {}; UI.ticketAcl = {}; UI.dailyText = ''; UI.extra = {}; UI.techRes = {};
  }
  // Cada inicio de sesión reconstruye la base compartida desde KV; evita mezclar cachés de cuentas distintas.
  SH.base = null; SH.rev = 0; setPending(false); S.kpiItems = [];
  if (j.owner === true && previous?.user !== j.user) blankShared();
  try { localStorage.removeItem(BASE_K); } catch {}
  localStorage.setItem(SESS, JSON.stringify({ token: j.token, exp: j.exp, user: j.user, role: j.role || 'editor', roleName: j.roleName || '', profile: j.profile || '', permissions: j.permissions || null, clients: j.clients || '*', ai: j.ai !== false, owner: j.owner === true }));
  S.settings.workerUrl = DEFAULT_WORKER_URL || url; persistLocal();
}
function logout(msg) {
  try { sessionStorage.removeItem(NAV_KEY); } catch { } UI.tabs = []; UI.from = {}; UI.back = null; UI.want = null; UI.wait = false;
  UI.zdm = { m: {}, t: {} }; UI.slackJoin = null; C.slackAs = null; C.zdSt = {}; C.zdStErr = '';
  UI.cr = { list: [], dir: null, note: '', err: '', q: '', busy: false };
  C.identityVerified = false; C.me = null;
  localStorage.removeItem(SESS);
  try { Object.values(TM).forEach(clearInterval); } catch { }
  C.comments = {}; C.slack = {}; C.slackMembers = {}; C.slackUsers = {}; C.slackDirectory = []; C.slackDirectoryErr = ''; C.allowedTicketIds = null; C.zendeskTicketIds = null; C.allowedSlackChannelIds = null; C.channels = []; UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.loading = false; UI.slackView.tab = 'channels'; C.health = null;
  S.clientStatuses = []; UI.loginMsg = msg || ''; UI.bell = false; UI.route = { v: 'home', id: 'all' };
  $('#modal').innerHTML = ''; persistLocal(); render();
}
/* Cierre voluntario: guarda lo pendiente y borra los datos de este navegador. */
async function logoutClean() {
  if (isPending()) { await syncShared(); if (isPending() && !confirm('No se pudo guardar tu último cambio en el servidor. ¿Salir y perderlo?')) return; }
  blankShared(); C.users = {}; C.forms = []; C.fields = []; UI.tabs = []; UI.dailyText = ''; UI.extra = {}; UI.audit = null; UI.kf.res = {}; UI.kf.key = ''; UI.kf.dims = null; UI.kf.hist = null; UI.inbox.list = null; UI.inbox.cur = null; UI.inbox.id = 0; UI.inbox.draft = {}; UI.um.users = []; UI.um.cred = null;
  logout('Sesión cerrada.');
}

/* ---------- API (Worker) ---------- */
const configured = () => !!(S.settings.workerUrl && session());
async function api(path, opts = {}) {
  const s = S.settings, ses = session();
  if (!s.workerUrl || !ses) throw new Error('Inicia sesión');
  const r = await fetch(s.workerUrl.replace(/\/+$/, '') + path, { ...opts, headers: { 'x-session': ses.token, 'x-pm-module': moduleForRoute(), ...(opts.headers || {}) } });
  const txt = await r.text();
  let j; try { j = JSON.parse(txt); } catch { j = { raw: txt }; }
  if (!r.ok) {
    if (r.status === 401) logout('Tu sesión venció. Inicia sesión de nuevo.');
    if (r.status === 403 && j.elevate) { C.me && (C.me.mode = 'pm'); elevateModal(); }
    if (r.status === 403 && j.mustChange && C.me && !C.me.mustChange) { C.me.mustChange = true; render(); }
    const e = new Error(j.error || j.msg || txt.slice(0, 200) || ('HTTP ' + r.status)); e.status = r.status; e.retry = j.retry_after; e.body = j; throw e;
  }
  return j;
}
const AI_GUARD_KEY = 'pm_hub_ai_window_v1';
function aiQuotaRemaining() {
  const now = Date.now(), max = Math.max(1, Math.min(200, Number(S.settings.aiPerHour) || 40));
  const used = loadJSON(AI_GUARD_KEY, []).filter(x => Number(x) > now - 3600000);
  return Math.max(0, max - used.length);
}
function reserveAIQuota() {
  const now = Date.now(), max = Math.max(1, Math.min(200, Number(S.settings.aiPerHour) || 40));
  let used = loadJSON(AI_GUARD_KEY, []).filter(x => Number(x) > now - 3600000);
  if (used.length >= max) throw new Error(`Llegaste a ${max} consultas de IA en una hora. Puedes subir el límite en Ajustes.`);
  return () => { used.push(now); try { localStorage.setItem(AI_GUARD_KEY, JSON.stringify(used)); } catch {} };
}
const AI_SEEN = new Set();
async function ai(system, user, { json = true, tries = 1, module = moduleForRoute() } = {}) {
  if (!canAI(module)) throw new Error(`La IA es exclusiva del administrador principal.`);
  const spend = reserveAIQuota(), seenKey = hid(system + user), fresh = AI_SEEN.has(seenKey);   // repetir la misma consulta = pedir otra versión
  for (let i = 0; i < tries; i++) {
    try {
      const st = S.settings, pv = st.aiProvider || 'auto';
      const requestedModel = pv === 'gemini' ? String(st.geminiModel || '').trim() : pv === 'groq' ? String(st.groqModel || '').trim() : '';
      const body = { system, user, json, module, provider: pv, model: requestedModel, fresh };
      const r = await api('/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      C.aiLast = {
        provider: r.provider, model: r.model, requestedProvider: pv,
        requestedModel, fallback: r.fallback === true, cached: r.cached === true, at: Date.now()
      };
      AI_SEEN.add(seenKey); if (!r.cached) spend();
      { const dk = isoDay(new Date()); C.aiUse = C.aiUse && C.aiUse.day === dk ? C.aiUse : { day: dk, n: 0 }; C.aiUse.n++; }
      return r.text;
    } catch (e) {
      if (e.status === 429 && i < tries - 1) { const w = Math.min(60, e.retry || 20); toast(`IA gratuita al límite, reintentando en ${w}s…`); await sleep(w * 1000); continue; }
      throw e;
    }
  }
}
function parseJSON(txt) {
  try { return JSON.parse(txt); } catch { }
  const m = String(txt).match(/\{[\s\S]*\}/);
  if (m) return JSON.parse(m[0]);
  throw new Error('La IA no devolvió JSON válido');
}

/* ---------- sincronización opcional con KV ---------- */
const KV_KEYS = ['folders','tickets','statusManual','clientStatuses','clientUpdates','archive','templates','notified','lastDaily','clientCfg','viewAll','gone','log','notifications','adminAudit','customTicketStatuses','slackNoTicket','slackSpaces','globalPlan','kpiCatalog','kpiMeasurements','kpiSnapshots','kpiItems','planTemplate','lastSync'];
/* kvSoon / syncShared viven en p5.js (datos compartidos entre usuarios) */

/* ---------- parsing de Zendesk ---------- */
function typeOf(form, subj) {
  const f = norm(form), s = norm(subj);
  if (f.includes('evolutiv')) return 'evo';
  if (f.includes('deuda')) return 'dt';
  if (f.includes('proyecto')) return 'pry';
  if (/soporte|incidente|incidencia/.test(f)) return 'sop';
  if (/^\s*\[evolutiv/.test(s)) return 'evo';
  if (/^\s*\[deuda/.test(s)) return 'dt';
  return f ? 'otro' : 'pry';
}
function cleanBody(t) {
  t = String(t || '').replace(/\r/g, '');
  const cut = t.search(/\n\s*(El .{5,160}(escribi[oó]|wrote)\s*:|On .{5,160}wrote:|-{3,}\s*(Original|Mensaje original|Forwarded)|De:\s.+\n\s*(Enviado|Fecha|Sent):|_{8,})/i);
  if (cut > 20) t = t.slice(0, cut);
  t = t.split('\n').filter(l => !/^\s*>/.test(l)).join('\n');
  return t.replace(/\n{3,}/g, '\n\n').trim().slice(0, 3500);
}
function sideOf(u) {
  if (!u) return 'cliente';
  if (u.role && u.role !== 'end-user') return 'inference';
  const dom = String(u.email || '').split('@')[1] || '';
  const internos = S.settings.internalDomains.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return internos.includes(dom.toLowerCase()) ? 'inference' : 'cliente';
}
function mapComment(c, users) {
  const u = users[c.author_id];
  return { id: c.id, side: sideOf(u), author: (u && u.name) || 'Desconocido', public: c.public !== false, at: c.created_at, body: cleanBody(c.body), att: c.attachments || [] };
}
function fieldDef(id) { return C.fields.find(f => f.id === id); }
function fieldLabel(f, val) {
  if (!f) return String(val);
  const o = (f.options || []).find(o => o.value === val);
  return o ? o.name : String(val);
}
function clientFrom(z) {
  const f = C.fields.find(f => /^cliente\b/.test(norm(f.title)));
  if (!f) return '';
  const v = (z.custom_fields || []).find(c => c.id === f.id);
  return v && v.value ? fieldLabel(f, v.value) : '';
}
function zdFields(t) {
  return (t.fields || []).filter(c => c.value !== null && c.value !== '' && c.value !== false && !(Array.isArray(c.value) && !c.value.length))
    .map(c => { const f = fieldDef(c.id); return { title: f ? f.title : String(c.id), value: Array.isArray(c.value) ? c.value.join(', ') : fieldLabel(f, c.value) }; });
}

/* ---------- parsing de Slack ---------- */
function parseChan(name) {
  const m = String(name).match(/^(pry|evo|dt)-(?:(\d+)-)?([^-]+)(?:-(.*))?$/i);
  if (!m) return null;
  return { type: m[1].toLowerCase(), num: m[2] || '', client: m[3], desc: (m[4] || '').replace(/-/g, ' ') };
}
function isSlackUserId(value) { return /^[UW][A-Z0-9]{7,}$/i.test(String(value || '').trim()); }
function slackDisplayName(ticketId, raw, extra = {}) {
  const id = String(raw || '').trim();
  const users = extra.users || C.slackUsers?.[ticketId] || {};
  const members = extra.members || C.slackMembers?.[ticketId] || [];
  const member = isSlackUserId(id) ? members.find(x => String(x.id || '') === id) : null;
  const candidates = [isSlackUserId(id) ? users[id] : id, member && member.name, member && member.accountDisplayName, extra.username];
  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (value && !isSlackUserId(value) && !/^usuario de slack$/i.test(value)) return value;
  }
  return 'Usuario de Slack';
}
function slackText(txt, users) {
  return String(txt || '')
    .replace(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g, (_, id) => '@' + (users[id] || 'Usuario de Slack'))
    .replace(/<!(channel|here|everyone)>/g, '@$1').replace(/<!subteam\^[A-Z0-9]+\|?([^>]*)>/g, '@$1')
    .replace(/<#[A-Z0-9]+\|([^>]+)>/g, '#$1')
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, '$2 ($1)').replace(/<(https?:[^>]+)>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
/* Números que identifican un ticket: el ID de Zendesk y los que aparecen en el asunto (#4659, EVO 00087…) */
function ticketNums(t) {
  const out = [String(t.id)];
  (String(t.subject || '').match(/\d{3,}/g) || []).forEach(n => {
    if (/^(19|20)\d\d$/.test(n)) return;
    [n, n.replace(/^0+/, '')].forEach(x => { if (x.length >= 3 && !out.includes(x)) out.push(x); });
  });
  return out;
}
function chanHasNum(c, n) {
  const value = String(n || '').replace(/[^0-9]/g, '');
  if (!value) return false;
  const haystack = [c && c.name, c && c.topic, c && c.purpose].filter(Boolean).join(' ');
  return new RegExp(`(?:^|\\D)${value}(?:\\D|$)`).test(haystack);
}
function channelTicketScore(t, c) {
  if (!c || c.archived || c.is_member === false) return -1;
  const p = parseChan(c.name) || {};
  const idMatch = chanHasNum(c, t.id);
  const subjectNums = ticketNums(t).filter(n => String(n) !== String(t.id));
  const subjectMatch = subjectNums.some(n => chanHasNum(c, n));
  const clientKey = compactClient(t.client);
  const channelKey = compactClient([c.name, c.topic, c.purpose].filter(Boolean).join(' '));
  const clientMatch = clientKey.length >= 4 && channelKey.includes(clientKey);
  let score = idMatch ? 100 : subjectMatch ? 45 : 0;
  if (p.type && p.type === kindOf(t)) score += 12;
  if (clientMatch) score += 18;
  if (p.client && clientKey && (clientKey.includes(compactClient(p.client)) || compactClient(p.client).includes(clientKey))) score += 10;
  return score;
}
function compactClient(value) { return norm(value).replace(/[^a-z0-9]/g, ''); }
function autoLink() {
  const used = new Set(Object.values(S.tickets).filter(x => x.slackId).map(x => String(x.slackId)));
  let changed = 0;
  for (const t of Object.values(S.tickets)) {
    if (t.slackId || t.slackManualOff) continue;
    const ranked = C.channels.filter(c => !used.has(String(c.id)) && !c.archived && c.is_member !== false)
      .map(c => ({ channel: c, score: channelTicketScore(t, c) }))
      .filter(x => x.score >= 100 || x.score >= 60)
      .sort((a, b) => b.score - a.score);
    if (!ranked.length || (ranked[1] && ranked[1].score === ranked[0].score)) continue;
    const best = ranked[0];
    t.slackId = best.channel.id; t.slackName = best.channel.name; t.slackAuto = true;
    t.slackMatch = chanHasNum(best.channel, t.id) ? String(t.id) : ticketNums(t).find(n => chanHasNum(best.channel, n)) || '';
    auditTicket(t, 'Vinculó automáticamente canal de Slack', `#${best.channel.name} · coincidencia ${t.slackMatch || 'por cliente y tipo'}`);
    used.add(String(best.channel.id));
    S.slackNoTicket = (S.slackNoTicket || []).filter(id => String(id) !== String(best.channel.id));
    changed++;
  }
  return changed;
}
function slackSuggestions(t) {
  const used = new Set(Object.values(S.tickets).filter(x => x.id !== t.id && x.slackId).map(x => String(x.slackId)));
  return C.channels.filter(c => !c.archived && c.is_member !== false && !used.has(String(c.id)))
    .sort((a, b) => channelTicketScore(t, b) - channelTicketScore(t, a));
}

/* ---------- estado derivado ---------- */
function derivedStatus(t) {
  if (!zdOpen(t)) return 'Cerrado';
  if (t.zdStatus === 'hold') return 'En espera';
  if (t.zdStatus === 'pending') return 'Esperando cliente';
  const c = (C.comments[t.id] || []).filter(c => c.public);
  const last = c[c.length - 1];
  if (!last) return 'En Inference';
  return last.side === 'cliente' ? 'En Inference' : 'Esperando cliente';
}
const statusOf = t => !zdOpen(t) ? 'Cerrado' : t.internal || aiStatus(t) || derivedStatus(t);
function openSteps(t) { return (t.steps || []).filter(s => !s.done); }
function nextStep(t) {
  const a = openSteps(t);
  if (!a.length) return null;
  return a.slice().sort((x, y) => {
    if (!!x.due !== !!y.due) return x.due ? -1 : 1;
    if (x.due !== y.due) return String(x.due).localeCompare(String(y.due));
    return (x.type === 'siguiente' ? 0 : 1) - (y.type === 'siguiente' ? 0 : 1);
  })[0];
}
function lastPublic(t) { const c = (C.comments[t.id] || []).filter(c => c.public); return c[c.length - 1]; }
function clientWaiting(t) {
  const l = lastPublic(t);
  return !!l && l.side === 'cliente' && !t.zdClosed && (Date.now() - new Date(l.at)) > S.settings.replyHours * 3600e3;
}
function overdueCount(t) {
  const now = new Date();
  return openSteps(t).filter(s => s.due && parseDue(s.due) < now).length + (t.reminders || []).filter(r => !r.done && parseDue(r.due) < now).length;
}
const needsAttention = t => clientWaiting(t) || overdueCount(t) > 0 || t.readyToClose;
function lastActivity(t) {
  const sl = (C.slack[t.id] || []).slice(-1)[0];
  return Math.max(new Date(t.updatedAt || 0).getTime(), sl ? new Date(sl.at).getTime() : 0);
}

/* ---------- fechas dentro de mensajes ---------- */
const MONTHS = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const WDAYS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
function detectDates(text, baseISO) {
  text = String(text || '');
  const base = baseISO ? new Date(baseISO) : new Date();
  const out = [], seen = new Set();
  const snipAt = (i, l) => text.slice(Math.max(0, i - 55), Math.min(text.length, i + l + 60)).replace(/\s+/g, ' ').trim();
  const timeAfter = (end) => {
    const m = text.slice(end, end + 28).match(/^\s*(?:,|-)?\s*(?:(a\s+las?|las?)\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/i);
    if (!m || !(m[1] || m[3] || m[4])) return '';
    let h = +m[2], mi = m[3] ? +m[3] : 0; const ap = (m[4] || '').toLowerCase();
    if (ap.startsWith('p') && h < 12) h += 12; if (ap.startsWith('a') && h === 12) h = 0;
    return h > 23 || mi > 59 ? '' : `${pad(h)}:${pad(mi)}`;
  };
  const mk = (y, mo, d) => { let Y = y ? (+y < 100 ? 2000 + +y : +y) : base.getFullYear(); let dt = new Date(Y, mo - 1, d); if (!y && (base - dt) > 150 * 864e5) dt = new Date(Y + 1, mo - 1, d); return dt; };
  const add = (dt, time, idx, len) => {
    if (isNaN(dt)) return; const date = isoDay(dt), snip = snipAt(idx, len), k = date + '|' + time + '|' + snip.slice(0, 24);
    if (seen.has(k)) return; seen.add(k); out.push({ date, time, snip });
  };
  let m;
  const r1 = /\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/g;
  while ((m = r1.exec(text))) {
    const d = +m[1], mo = +m[2]; if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
    if (m[3] && m[3].length === 4 && +m[3] < 2020) continue; if (m[3] && m[3].length === 3) continue;
    add(mk(m[3], mo, d), timeAfter(m.index + m[0].length), m.index, m[0].length);
  }
  const r2 = /\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+(?:de|del)\s+(\d{4}))?/gi;
  while ((m = r2.exec(text))) { const d = +m[1]; if (d < 1 || d > 31) continue; add(mk(m[3], MONTHS[norm(m[2])], d), timeAfter(m.index + m[0].length), m.index, m[0].length); }
  const r3 = /\b(?:el|este|pr[oó]ximo|para el)\s+(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/gi;
  while ((m = r3.exec(text))) {
    const target = WDAYS[norm(m[1])]; let dt = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    do { dt.setDate(dt.getDate() + 1); } while (dt.getDay() !== target);
    add(dt, timeAfter(m.index + m[0].length), m.index, m[0].length);
  }
  const r4 = /(?<!la\s)\bma[ñn]ana\b/gi;
  while ((m = r4.exec(text))) { const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1); add(dt, timeAfter(m.index + m[0].length), m.index, m[0].length); }
  return out;
}
function detectedFor(t) {
  const today = new Date(); today.setDate(today.getDate() - 1); const lim = isoDay(today);
  const items = [];
  (C.comments[t.id] || []).slice(-15).forEach(c => detectDates(c.body, c.at).forEach(d => items.push({ ...d, src: 'Zendesk', who: c.author, at: c.at })));
  (C.slack[t.id] || []).slice(-40).forEach(m => detectDates(m.text, m.at).forEach(d => items.push({ ...d, src: 'Slack', who: m.user, at: m.at })));
  return items.filter(i => i.date >= lim).map(i => ({ ...i, key: `${i.date}|${i.time}|${i.snip.slice(0, 28)}` }))
    .filter(i => !(t.converted || {})[i.key]).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 14);
}

/* ---------- fechas de entrega e hitos (campos de fecha de Zendesk) ---------- */
const dateVal = v => { const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : ''; };
function dateFieldsOf(t) {
  return (t.fields || []).map(c => {
    const f = fieldDef(c.id), d = dateVal(c.value);
    return f && d && (f.type === 'date' || /^fecha/.test(norm(f.title))) ? { title: f.title.replace(/\*+$/, '').trim(), date: d } : null;
  }).filter(Boolean);
}
function deliveryOf(t) {
  return t.deliveryManual ? { date: t.deliveryManual, src: 'manual' } : zdDelivery(t);
}
function zdDelivery(t) {
  const p = dateFieldsOf(t).find(x => /cierre del proyecto|cierre al cliente|fecha de cierre$|fecha de entrega$|entrega del proyecto|entrega al cliente|fecha de cierre$/.test(norm(x.title)));
  return p ? { date: p.date, src: 'zendesk', title: p.title } : null;
}
const openTickets = () => Object.values(S.tickets).filter(t => !t.zdClosed);
const missingDelivery = types => openTickets().filter(t => (!types.length || types.includes(kindOf(t))) && !deliveryOf(t)).sort((a, b) => (a.client || '').localeCompare(b.client || '') || a.id - b.id);
function askDateMessage(list) {
  const first = (S.settings.dateOwner || 'Giancarlo').split(' ')[0];
  return `Hola ${first}, ¿me ayudas con la fecha de cierre de estos proyectos? Aún no la tenemos registrada:\n\n${list.map(t => `- ${esc(tRef(t))} · ${t.client || '-'} · ${tplVars(t).asunto}`).join('\n')}\n\nGracias.`;
}
/* Convierte solas las fechas que aparecen en Zendesk/Slack en recordatorios */
function autoDates(t) {
  if (!S.settings.autoDates) return 0;
  const today = isoDay(new Date()); let n = 0;
  for (const d of detectedFor(t)) {
    if (d.date < today) continue;
    t.converted[d.key] = 1;
    t.reminders.push({ id: 'a:' + hid(d.key), text: trunc(d.snip, 130), due: d.time ? `${d.date}T${d.time}` : d.date, done: false, source: `auto · ${d.src}` });
    n++;
  }
  return n;
}

/* ---------- alertas y notificaciones ---------- */
let BURST = [], addAlertT = 0; const addAlertQ = [];
function alertOnce(key, tid, kind, text) {
  if (S.notified[key]) return;
  S.notified[key] = Date.now();
  S.notifications.unshift({ id: uid(), ts: Date.now(), tid: tid || '', kind, text, read: false });
  S.notifications = S.notifications.slice(0, 200);
  const nt = Date.now(); BURST = BURST.filter(x => nt - x < 4000);
  if (!addAlertT) addAlertT = setTimeout(() => { addAlertT = 0; const l = addAlertQ.splice(0); toast(l.length === 1 ? l[0] : `Tienes ${l.length} avisos nuevos. Míralos en Notificaciones.`); }, 700);
  addAlertQ.push(text);
  if (BURST.length < 3) {
    if (S.settings.notif && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('PM Hub', { body: text }); } catch { }
    }
  }
  BURST.push(nt);
  for (const k of Object.keys(S.notified)) if (Date.now() - S.notified[k] > 40 * 864e5) delete S.notified[k];
  save(); updateBell();
}
function dueAlerts(t, text, due, key, label) {
  const diff = (parseDue(due) - new Date()) / 60000;
  const tag = `${esc(tRef(t))}`;
  if (diff < 0) alertOnce(key + ':over', t.id, 'vence', `${tag} · ${label} vencido (${fmtDue(due)}): ${trunc(text, 80)}`);
  else if (diff <= S.settings.leadMin) alertOnce(key + ':soon', t.id, 'vence', `${tag} · ${label} vence pronto (${fmtDue(due)}): ${trunc(text, 80)}`);
  else if (diff <= 1440) alertOnce(key + ':d1', t.id, 'vence', `${tag} · ${label} vence en menos de 24 h (${fmtDue(due)}): ${trunc(text, 80)}`);
}
function tick() {
  autoCloseCheck();
  const now = new Date();
  for (const t of Object.values(S.tickets)) {
    if (t.readyToClose) alertOnce(`close:${t.id}`, t.id, 'cierre', `${esc(tRef(t))} terminó (${t.zdClosed ? 'Zendesk cerrado' : 'canal de Slack archivado'}). Genera el resumen final y archívalo.`);
    (t.reminders || []).filter(r => !r.done && r.due).forEach(r => dueAlerts(t, r.text, r.due, 'rem:' + r.id, 'Recordatorio'));
    openSteps(t).filter(s => s.due).forEach(s => dueAlerts(t, s.text, s.due, 'step:' + s.id, s.type === 'pendiente' ? 'Pendiente' : 'Siguiente paso'));
    (t.plan || []).filter(p => !p.done && (p.end || p.start)).forEach(p => dueAlerts(t, p.text, p.end || p.start, 'plan:' + p.id, KIND_LABEL[p.kind] || 'Plan'));
    if (t.zdClosed) continue;
    const dv = deliveryOf(t);
    if (dv) {
      dueAlerts(t, t.subject, dv.date, `deliv:${t.id}:${dv.date}`, 'Entrega');
      const dl = (parseDue(dv.date) - now) / 864e5;
      if (dl > 1 && dl <= 7) alertOnce(`deliv7:${t.id}:${dv.date}`, t.id, 'vence', `${esc(tRef(t))} · la entrega es el ${fmtDue(dv.date)} (en ${Math.ceil(dl)} días)`);
    } else if (t.dateAsked) {
      const dd = (Date.now() - t.dateAsked) / 864e5;
      if (dd >= S.settings.staleDays) alertOnce(`dateask:${t.id}:${Math.floor(dd / S.settings.staleDays)}`, t.id, 'seguimiento', `${esc(tRef(t))} · sigue sin fecha de cierre (se la pediste a ${S.settings.dateOwner} hace ${Math.floor(dd)} día(s))`);
    }
    const l = lastPublic(t);
    if (l && l.side === 'cliente' && clientWaiting(t)) alertOnce(`reply:${t.id}:${l.id}`, t.id, 'responder', `${esc(tRef(t))} · el cliente escribió (${l.author}) y aún no hay respuesta de Inference`);
    if (l && l.side === 'inference' && statusOf(t) === 'Esperando cliente') {
      const days = (Date.now() - new Date(l.at)) / 864e5;
      if (days >= S.settings.staleDays) alertOnce(`stale:${t.id}:${l.id}:${Math.floor(days / S.settings.staleDays)}`, t.id, 'seguimiento', `${esc(tRef(t))} · sin respuesta del cliente hace ${Math.floor(days)} día(s). Toca hacer seguimiento.`);
    }
  }
  gapDigest();
  checkHourPackAlerts();
  const nod = missingDelivery(['pry']).length;
  if (nod) { const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); alertOnce('nodate:' + isoDay(mon), '', 'cal', `${nod} proyecto(s) sin fecha de cierre. Pídesela a ${S.settings.dateOwner} desde el Calendario.`); }
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (S.lastDaily !== isoDay(now) && hhmm >= S.settings.dailyTime && Object.keys(S.tickets).length) {
    S.lastDaily = isoDay(now);
    alertOnce('daily:' + isoDay(now), '', 'daily', 'Tu resumen del día está listo (menú «Resumen del día»).');
  }
  updateBell();
}
function updateBell() {
  const n = S.notifications.filter(a => !a.read).length;
  const el = $('#bellCount'); if (el) { el.textContent = n; el.style.display = n ? '' : 'none'; }
}

/* ---------- sincronización Zendesk ---------- */
const busy = { zd: false, sl: false };
async function pool(items, n, fn) {
  const q = [...items];
  await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => {
    while (q.length) { const it = q.shift(); try { await fn(it); } catch (e) { console.warn(e); } }
  }));
}
function setSync(msg, err) { UI.sync = msg || ''; UI.err = err || ''; const el = $('#syncMsg'); if (el) el.innerHTML = syncHTML(); }
async function loadHealth() { try { C.health = await api('/health'); if (C.health.base) C.base = C.health.base; if (C.health.kv && !S.settings.syncAsked) { S.settings.syncKV = true; S.settings.syncAsked = true; } } catch (e) { C.health = null; setSync('', e.message); } }

async function syncZendesk(forceSlack = false) {
  if (!configured() || busy.zd) return;
  busy.zd = true; setSync('Zendesk…');
  try {
    if (!C.health) await loadHealth();
    if (!C.forms.length || UI.forceMeta) { const f = await api('/zd/forms'); C.forms = f.forms; C.base = f.base; }
    if (!C.fields.length || UI.forceMeta) C.fields = (await api('/zd/fields')).fields;
    UI.forceMeta = false;
    const kws = S.settings.keywords.split(',').map(s => norm(s).trim()).filter(Boolean);
    const forms = C.forms.filter(f => kws.some(k => k === '*' || norm(f.name).includes(k)));
    if (!forms.length) throw new Error('Ningún formulario de Zendesk contiene: ' + S.settings.keywords);
    const refreshMembership = forceSlack ? '&refreshSlack=1' : '';
    const res = await api(`/zd/tickets?forms=${forms.map(f => f.id).join(',')}&solved=${S.settings.includeSolved && !S.settings.purgeClosed ? 1 : 0}${refreshMembership}`);
    // /zd/tickets solo contiene tickets Zendesk validados por el Worker.
    // No reemplaza allowedTicketIds, que también autoriza fichas internas Solo Slack.
    C.zendeskTicketIds = (res.tickets || []).map(t => String(t.id));
    Object.assign(C.users, res.users || {});
    const first = !Object.keys(S.tickets).length;
    const jobs = [], seen = new Set();
    for (const z of res.tickets) {
      const id = String(z.id); seen.add(id);
      if (S.gone && S.gone[id]) { if (new Date(z.updated_at).getTime() <= S.gone[id]) continue; delete S.gone[id]; }   // si se reabre después de quitarlo, vuelve a entrar
      const prev = S.tickets[id];
      const t = prev || { id, steps: [], reminders: [], meetings: [], notes: '', ai: null, slackId: '', internal: '', converted: {}, zdSeen: '', lastSlackTs: '0' };
      const formName = (C.forms.find(f => f.id === z.ticket_form_id) || {}).name || '';
      Object.assign(t, {
        subject: z.subject || '(sin asunto)', zdStatus: z.status, formId: z.ticket_form_id, formName, type: typeOf(formName, z.subject),
        requesterId: z.requester_id, assigneeId: z.assignee_id, createdAt: z.created_at, updatedAt: z.updated_at, tags: z.tags || [], fields: z.custom_fields || [],
        slackId: String(z.slackId || t.slackId || ''), slackName: String(z.slackName || t.slackName || ''),
        client: clientFrom(z) || t.client || '',
      });
      if (!prev) { S.tickets[id] = t; jobs.push([id, false]); if (!first) alertOnce('new:' + id, id, 'avance', `Nuevo ticket detectado: #${id} ${trunc(t.subject, 70)}`); }
      else if (t.zdSeen !== z.updated_at || !C.comments[id]) jobs.push([id, true]);
      restoreKept(t);
      if (t.zdClosed && ['open', 'new', 'pending', 'hold'].includes(z.status)) { t.zdClosed = false; t.readyToClose = !!t.slackArchived; }
    }
    for (const [id, ticket] of Object.entries(S.tickets)) {
      // Las fichas Solo Slack no existen en Zendesk: no llamar /zd/ticket/slack:CANAL,
      // porque esa ruta solo admite IDs numéricos y puede devolver 404.
      if (!String(id).startsWith('slack:') && !isSlackOnlyRecord(ticket) && !seen.has(String(id)) && !ticket.zdClosed) jobs.push([id, true]);
    }
    await pool(jobs, 3, ([id, notify]) => refreshTicket(id, notify));
    await checkZdStatus();
    S.lastSync = Date.now(); setSync('', '');
  } catch (e) {
    if (!isAdmin()) C.zendeskTicketIds = [];
    setSync('', 'Zendesk: ' + e.message);
  }
  finally { busy.zd = false; save(); softRender(); }
}
async function refreshTicket(id, notify) {
  const t = S.tickets[id]; if (!t || isSlackOnlyRecord(t)) return;
  // Una ficha Solo Slack nunca se consulta ni se elimina mediante Zendesk.
  let d;
  try { d = await api('/zd/ticket/' + id); }
  catch (e) { if (!isAdmin() && (e.status === 403 || e.status === 404)) { delete S.tickets[id]; delete C.comments[id]; delete C.slack[id]; closeRoute(id); save(); } throw e; }
  if (d.deleted) { t.zdClosed = true; t.zdStatus = 'deleted'; t.readyToClose = true; return; }
  Object.assign(C.users, d.users || {});
  const old = C.comments[id] || [], oldIds = new Set(old.map(c => c.id));
  const list = d.comments.map(c => mapComment(c, C.users)).slice(-40);
  const fresh = list.filter(c => !oldIds.has(c.id));
  C.comments[id] = list;
  t.zdStatus = d.ticket.status; t.zdSeen = d.ticket.updated_at; t.updatedAt = d.ticket.updated_at;
  t.slackId = String(d.ticket.slackId || t.slackId || '');
  t.slackName = String(d.ticket.slackName || t.slackName || '');
  t.tags = d.ticket.tags || t.tags; t.fields = d.ticket.custom_fields || t.fields; t.subject = d.ticket.subject || t.subject;
  t.requesterId = d.ticket.requester_id; t.assigneeId = d.ticket.assignee_id;
  // El formulario puede cambiar en Zendesk después de creado el ticket (de Evolutivo a Soporte, por ejemplo).
  const form = C.forms.find(f => f.id === d.ticket.ticket_form_id);
  if (form) { const was = t.formName; t.formId = form.id; t.formName = form.name; t.type = typeOf(form.name, t.subject); if (was && was !== form.name) auditTicket(t, 'Cambió el formulario en Zendesk', `${was} → ${form.name}`); }
  if (!t.client) t.client = clientFrom(d.ticket);
  t.zdClosed = ['solved', 'closed', 'deleted'].includes(d.ticket.status);
  t.readyToClose = t.zdClosed || !!t.slackArchived;
  autoDates(t);
  if (notify && old.length && fresh.length) {
    const l = fresh[fresh.length - 1];
    alertOnce(`zd:${id}:${l.id}`, id, 'avance', `#${id} · ${l.side === 'cliente' ? 'Cliente' : 'Inference'} ${l.public ? 'respondió' : 'dejó nota interna'} (${l.author}): ${trunc(l.body, 90)}`);
  }
}

/* ---------- sincronización Slack ---------- */
function isSlackOnlyApproved(channelId) {
  const id = String(channelId || '');
  if (!id || slackDone(S.tickets[slackOnlyRecordId(id)])) return false;
  if (isAdmin()) {
    return (S.slackNoTicket || []).map(String).includes(id)
      || (C.channels || []).some(c => String(c.id) === id && c.approvedAsSlackTicket === true);
  }
  // Para colaboradores, esta lista solo la entrega stateViewSecure después de validar cliente,
  // membresía real del usuario, aprobación administrativa y acceso del bot.
  return allowedSlackChannelForMe(id);
}
async function refreshSlackOnlyTicket(ticketId, forceFull = false) {
  const rawId = String(ticketId || '');
  const recordId = rawId.startsWith('slack:') ? rawId : slackOnlyRecordId(rawId);
  let t = S.tickets[recordId] || S.tickets[rawId];
  const channelId = String((t && t.slackId) || (recordId.startsWith('slack:') ? recordId.slice(6) : ''));
  if (!isSlackOnlyApproved(channelId)) throw new Error('Este requerimiento ya no está aprobado o no tienes acceso al canal.');
  if (!t || !isSlackOnlyRecord(t)) throw new Error('No se encontró la ficha interna de este canal. Actualiza Mis tickets.');
  // Una marca «inactiva» antigua no debe invalidar una aprobación vigente del administrador.
  if (t.slackOnlyActive === false) t.slackOnlyActive = true;
  if (!t.client) {
    const space = (S.slackSpaces || {})[channelId] || {};
    const assigned = slackSpaceClient(space, t, C.channels.find(c => String(c.id) === channelId));
    if (assigned) t.client = assigned;
  }
  const channel = C.channels.find(c => String(c.id) === channelId);
  if (channel && channel.is_member === false) throw new Error('El bot de PM Hub no puede leer este canal. Invítalo al canal y actualiza Slack.');
  // El Worker vuelve a validar la membresía real; no bloqueamos un ticket autorizado por falta de caché local.
  const priorMessages = Array.isArray(C.slack[t.id]) ? C.slack[t.id] : [];
  const localLast = priorMessages.length ? String(priorMessages[priorMessages.length - 1].ts || '0') : '0';
  const last = forceFull || !priorMessages.length ? '0' : localLast;
  const oldest = last !== '0' ? '&oldest=' + encodeURIComponent(last) : '';
  const limit = last === '0' ? 250 : 100;
  const j = await api('/slack/history?channel=' + encodeURIComponent(channelId) + '&limit=' + limit + oldest);
  if (j.missing) throw new Error('Slack no devolvió actividad para este canal.');
  const users = j.users || {};
  const messages = (Array.isArray(j.messages) ? j.messages : [])
    .filter(m => !/channel_join|channel_leave/.test(m.subtype))
    .map(m => ({
      ts: m.ts,
      at: new Date(parseFloat(m.ts) * 1000).toISOString(),
      user: slackDisplayName(t.id, m.user, { users, username: m.username, members: j.members || [] }),
      text: slackText(m.text, users),
      thread: !!m.thread_ts && m.thread_ts !== m.ts
    }));
  const prior = priorMessages;
  const merged = new Map([...prior, ...messages].map(m => [String(m.ts), m]));
  C.slack[t.id] = [...merged.values()].sort((a,b) => parseFloat(a.ts) - parseFloat(b.ts)).slice(-250);
  C.slackMembers[t.id] = Array.isArray(j.members) ? j.members : [];
  C.slackUsers[t.id] = { ...users, __namesUnavailable: j.userNamesAvailable === false };
  t.lastSlackTs = C.slack[t.id].reduce((latest,m) => parseFloat(m.ts) > parseFloat(latest || '0') ? m.ts : latest, String(t.lastSlackTs || '0'));
  t.updatedAt = C.slack[t.id].length ? C.slack[t.id][C.slack[t.id].length - 1].at : (t.updatedAt || t.createdAt);
  persistLocal();
  return { messages: C.slack[t.id].length, newMessages: messages.length, members: C.slackMembers[t.id].length };
}
async function syncSlack(force = false) {
  if (!configured()) { UI.slackErr = 'No hay sesión o conexión con el Worker. Configura config.js y vuelve a iniciar sesión.'; UI.slackView.loading = false; softRender(); return; }
  if (busy.sl) return;
  if (C.health && !C.health.slack) { UI.slackErr = 'Slack no está configurado en el Worker (falta la variable SLACK_TOKEN).'; UI.slackView.loading = false; softRender(); return; }
  busy.sl = true; UI.slackView.loading = true; setSync('Slack…');
  try {
    if (isAdmin()) {
      // Solo la administradora consulta el directorio global de canales y decide cuáles activar.
      const ch = await api('/slack/channels?refresh=' + (force ? '1' : '0'));
      C.channels = Array.isArray(ch.channels) ? ch.channels : [];
      C.allowedSlackChannelIds = C.channels.map(c => String(c.id));
      C.workspaceUrl = ch.workspaceUrl || C.workspaceUrl || '';
      C.teamId = ch.teamId || C.teamId || '';
      C.slackAs = ch.as || C.slackAs || null;
      C.slackUserToken = ch.userToken === true; C.slackUserErr = ch.userError || '';
      if (!/^6\./.test(ch.workerVersion || '')) {
        UI.slackErr = ch.workerVersion
          ? `La URL configurada responde con Worker ${ch.workerVersion}. Despliega el Worker v6.7.2 para separar las cuentas PM Hub de las identidades Slack; conserva los tokens y la configuración actual.`
          : 'El Worker no informa su versión. Despliega worker.js v6.7.2; conserva los tokens y la configuración actual.';
      } else UI.slackErr = '';

      autoLink();
      const serverApprovedIds = C.channels.filter(c => c.approvedAsSlackTicket === true).map(c => String(c.id));
      if (serverApprovedIds.length) S.slackNoTicket = [...new Set([...(S.slackNoTicket || []).map(String), ...serverApprovedIds])];

      let migratedSlackOnly = false;
      const approvedIds = new Set([...(S.slackNoTicket || []).map(String), ...serverApprovedIds]);
      for (const id of approvedIds) {
        const channel = C.channels.find(c => String(c.id) === id);
        const recordId = slackOnlyRecordId(id);
        const prior = S.tickets[recordId] || null;
        const space = (S.slackSpaces || {})[id] || {};
        const client = slackSpaceClient(space, prior, channel);
        const alreadyLinked = Object.values(S.tickets || {}).some(t => !isSlackOnlyRecord(t) && String(t.slackId || '') === id) || !!(channel && channel.linkedToZendesk);
        if (channel && channel.is_member === true && client && !alreadyLinked && !slackDone(prior)) {
          const title = slackSpaceTitle(space, prior, channel);
          S.slackSpaces[id] = { ...space, clients: [client], ...(title ? { title } : {}), active: true };
          const wasMissing = !prior || !isSlackOnlyRecord(prior) || prior.slackOnlyActive === false;
          const record = ensureSlackOnlyTicket(channel, client, title);
          if (record) record.slackOnlyActive = true;
          if (wasMissing) migratedSlackOnly = true;
        }
      }
      if (migratedSlackOnly) auditAdmin('Reparó fichas de canales aprobados', 'Se recuperaron los registros de seguimiento desde las aprobaciones compartidas de Slack.');
      if (!C.channels.length) UI.slackErr = String((ch.diagnostic && ch.diagnostic.message) || 'No hay canales accesibles para la integración.');
    } else {
      // Los colaboradores no consultan /slack/channels ni reciben el directorio global.
      // La lista local se reconstruye exclusivamente con tickets que el Worker ya autorizó.
      const allowedIds = new Set((C.allowedSlackChannelIds || []).map(String));
      const allowedTicketIds = new Set([...(C.allowedTicketIds || []), ...(C.zendeskTicketIds || [])].map(String));
      const visibleTickets = Object.values(S.tickets || {}).filter(t =>
        t && t.slackId && (allowedTicketIds.has(String(t.id)) || (isSlackOnlyRecord(t) && allowedIds.has(String(t.slackId))))
      );
      const byChannel = new Map();
      for (const t of visibleTickets) {
        const id = String(t.slackId);
        if (!id) continue;
        byChannel.set(id, {
          id,
          name: String(t.slackName || (isSlackOnlyRecord(t) ? t.subject : '') || 'Canal Slack'),
          is_member: true,
          private: false,
          archived: !!t.slackArchived,
          linkedToZendesk: !isSlackOnlyRecord(t),
          approvedAsSlackTicket: isSlackOnlyRecord(t)
        });
      }
      for (const id of allowedIds) {
        const t = S.tickets[slackOnlyRecordId(id)];
        if (t && !byChannel.has(id)) byChannel.set(id, {
          id, name: String(t.slackName || t.subject || 'Canal Slack'),
          is_member: true, private: false, archived: !!t.slackArchived,
          linkedToZendesk: false, approvedAsSlackTicket: true
        });
      }
      C.channels = [...byChannel.values()];
      C.allowedSlackChannelIds = [...new Set([...allowedIds, ...byChannel.keys()])];
      UI.slackErr = '';
    }

    const linked = Object.values(S.tickets).filter(t => t.slackId && !isSlackOnlyRecord(t) && (isAdmin() || ticketAllowedBySlack(t.id)));
    const slackOnly = Object.values(S.tickets).filter(t =>
      isSlackOnlyRecord(t) && (t.slackOnlyActive !== false || isSlackOnlyApproved(t.slackId))
      && (isAdmin() || ticketAllowedBySlack(t.id) || allowedSlackChannelForMe(t.slackId))
    );
    await pool(linked, 2, async t => {
      try { await refreshSlack(t); }
      catch (e) { t.slackUnreadable = true; if (isAdmin()) console.warn('No se pudo actualizar Slack vinculado', t.id, e.message); }
    });
    await pool(slackOnly, 2, async t => {
      try { await refreshSlackOnlyTicket(t.id); }
      catch (e) { t.slackUnreadable = true; if (isAdmin()) console.warn('No se pudo actualizar Slack-only', t.id, e.message); }
    });

    if (isAdmin() && UI.slackView.selected) {
      const selected = C.channels.find(c => String(c.id) === String(UI.slackView.selected));
      if (selected) {
        try {
          const detail = await api('/slack/history?channel=' + encodeURIComponent(selected.id) + '&limit=100');
          UI.slackView.detail = { channel: selected, messages: detail.messages || [], users: detail.users || {}, members: detail.members || [], userNamesAvailable: detail.userNamesAvailable };
        } catch (e) { UI.slackErr = 'No se pudo actualizar la actividad del canal: ' + e.message; }
      }
    }
    C.lastSlackSync = Date.now();
    setSync('', '');
  } catch (e) {
    UI.slackErr = e.message;
    setSync('', 'Slack: ' + e.message);
  } finally {
    busy.sl = false; UI.slackView.loading = false;
    if (isAdmin()) save(900, 'slack');
    else persistLocal(); // Los colaboradores solo actualizan su caché local; no guardan configuración global de canales.
    softRender();
  }
}
async function refreshSlack(t) {
  const priorMessages = Array.isArray(C.slack[t.id]) ? C.slack[t.id] : [];
  const localLast = priorMessages.length ? String(priorMessages[priorMessages.length - 1].ts || '0') : '0';
  const last = priorMessages.length ? localLast : '0';
  const oldest = last !== '0' ? '&oldest=' + encodeURIComponent(last) : '';
  const limit = last === '0' ? 250 : 100;
  const d = await api('/slack/history?channel=' + encodeURIComponent(t.slackId) + '&limit=' + limit + oldest);
  const cobj = C.channels.find(c => c.id === t.slackId);
  t.slackArchived = !!(cobj && cobj.archived);
  t.slackArchivedReal = !!(cobj && cobj.archived);
  if (d.missing) {
    if (d.notMember) { t.slackUnreadable = true; t.readyToClose = !!t.zdClosed || !!t.slackArchived; return; }
    t.slackArchived = true; t.readyToClose = true; return;
  }
  t.slackUnreadable = false;
  const users = d.users || {};
  C.slackUsers[t.id] = { ...users, __namesUnavailable: d.userNamesAvailable === false };
  C.slackMembers[t.id] = Array.isArray(d.members) ? d.members : [];
  const msgs = (Array.isArray(d.messages) ? d.messages : []).filter(m => !/channel_join|channel_leave/.test(m.subtype)).map(m => ({
    ts: m.ts, at: new Date(parseFloat(m.ts) * 1000).toISOString(), user: slackDisplayName(t.id, m.user, { users, username: m.username, members: d.members || [] }), text: slackText(m.text, users), thread: !!m.thread_ts && m.thread_ts !== m.ts,
  }));
  const newest = msgs.reduce((latest, m) => parseFloat(m.ts) > parseFloat(latest || '0') ? m.ts : latest, last);
  const fresh = msgs.filter(m => parseFloat(m.ts) > parseFloat(last));
  if (last !== '0' && fresh.length) {
    const l = fresh.reduce((latest, m) => parseFloat(m.ts) > parseFloat(latest.ts) ? m : latest, fresh[0]);
    alertOnce(`slack:${t.id}:${newest}`, t.id, 'avance', `Slack ${esc(tRef(t))} · ${fresh.length} mensaje(s) nuevo(s). ${l.user}: ${trunc(l.text, 90)}`);
  }
  const prior = Array.isArray(C.slack[t.id]) ? C.slack[t.id].map(m => {
    const oldUser = String(m.user || '');
    return { ...m, user: slackDisplayName(t.id, oldUser, { users, members: d.members || [] }) };
  }) : [];
  const merged = new Map([...prior, ...msgs].map(m => [String(m.ts), m]));
  C.slack[t.id] = [...merged.values()].sort((a, b) => parseFloat(a.ts) - parseFloat(b.ts)).slice(-60);
  t.lastSlackTs = newest;
  // La asignación técnica no se modifica automáticamente: la confirma el responsable de Tecnología.
  autoDates(t);
  t.readyToClose = !!t.zdClosed || !!t.slackArchived;
}
function canReadProjectData() { return ['dash','status','cal','owed','pending','daily','ticket','gantt','intake','myTickets'].some(canViewModule); }
function canReadSlackData() { return canViewModule('slack') || canViewModule('slackSearch') || canViewModule('myTickets'); }
function canSyncShared() { return ['dash','status','clientStatus','slack','slackSearch','cal','owed','pending','daily','ticket','gantt','ganttUser','kpis','intake','meetings','templates','archive','myTickets'].some(canViewModule); }
async function syncAll(includeSlack = true, forceSlack = true) {
  // Primero se valida la lista Zendesk+Slack con Slack actual; después /state
  // añade las fichas Solo Slack y el resto de datos compartidos.
  const showMyTicketsLoading = !isAdmin() && (UI.route.v === 'myTickets' || !UI.myTickets.loaded);
  if (showMyTicketsLoading) {
    UI.myTickets.loading = true;
    softRender();
  }
  try {
    if (canReadProjectData()) await syncZendesk(forceSlack);
    if (!isAdmin() && canSyncShared()) {
      const sharedModule = UI.route.v === 'ticket' ? moduleForRoute() : 'myTickets';
      await syncShared(false, sharedModule, forceSlack);
    }
    if (includeSlack && canReadSlackData()) await syncSlack(true);
    tick();
    if (isAdmin() && canSyncShared()) setTimeout(syncShared, 500);
  } finally {
    if (!isAdmin()) {
      UI.myTickets.loading = false;
      UI.myTickets.loaded = true;
      if (showMyTicketsLoading || UI.route.v === 'myTickets') softRender();
    }
  }
}
let TM = {};
function startTimers() {
  Object.values(TM).forEach(clearInterval);
  if (canReadProjectData()) {
    const zdPoll = Math.max(30, +S.settings.pollSec || 60) * 1000;
    TM.zd = setInterval(() => isAdmin() ? syncZendesk(false) : syncAll(false, false), isAdmin() ? zdPoll : Math.max(45000, zdPoll));
  }
  TM.tk = setInterval(tick, 60000);
  if (hasDb()) { TM.sh = setInterval(pollRev, 20000); crLoad(); }
  else if (canSyncShared() && isAdmin()) TM.sh = setInterval(() => syncShared(), 45000);
  if (canReadSlackData()) TM.sl = setInterval(() => syncSlack(false), Math.max(60, Math.min(900, Number(S.settings.slackPollSec) || 120)) * 1000);
  // Sin temporizador de IA: cada consulta requiere una acción explícita.
  TM.me = setInterval(loadMe, 180000);
}

/* ---------- IA: contexto y prompts ---------- */
const SYS = `Eres el asistente privado del administrador de PM Hub y asesor experto de Project Management de Inference Labs 9. Evalúas proyectos nuevos, evolutivos, deuda técnica, incidencias y consultas de contact center, IVR, Five9, Zendesk, Slack, APIs e integraciones. Escribes en español profesional de Perú, con claridad y concisión. No inventes hechos, responsables, fechas, factibilidad, arquitectura, esfuerzo, costos ni aprobaciones. Distingue datos confirmados, dudas y supuestos. Nunca cambies tickets, estados, responsables, tareas ni fechas: solo presenta recomendaciones y borradores para que el administrador decida mediante botones. Separa SIEMPRE la recomendación privada para el administrador del mensaje que se compartirá. Los mensajes compartibles deben estar escritos en primera persona, como si los hubiera redactado el PM responsable, sin mencionar a la IA y sin hablar de 'el administrador'. Responde SOLO JSON válido.`;
const todayStr = () => new Date().toLocaleDateString('es-PE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + ` (${isoDay(new Date())})`;

function ctxTicket(t, maxZ = 7000, maxS = 5000) {
  let z = '';
  for (const c of (C.comments[t.id] || []).slice().reverse()) {
    const line = `[${fmtTS(c.at)}] ${c.side === 'cliente' ? 'CLIENTE' : 'INFERENCE'}${c.public ? '' : ' (nota interna)'} — ${c.author}: ${c.body.slice(0, 1200)}\n`;
    if ((z + line).length > maxZ) break; z = line + z;
  }
  let s = '';
  for (const m of (C.slack[t.id] || []).slice().reverse()) {
    const line = `[${fmtTS(m.at)}] ${m.user}: ${m.text.slice(0, 700)}\n`;
    if ((s + line).length > maxS) break; s = line + s;
  }
  const reg = openSteps(t).map((x, i) => `- [${i + 1}] (${x.type}, ${x.owner}${x.who ? ', encargado ' + x.who : ''}${x.due ? ', vence ' + fmtDue(x.due) : ''}) ${x.text}`).join('\n') || '(ninguno)';
  const fz = zdItems(t).map(i => `${i.title}: ${i.start}${i.end !== i.start ? ' → ' + i.end : ''}`).join('; ') || '(ninguna)', dvv = deliveryOf(t);
  return `TICKET ${esc(tRef(t))} (${kindName(t)}) — ${t.subject}\nCliente: ${t.client || '?'} | ${isSlackOnlyRecord(t) ? `Origen: solo Slack, sin ticket de Zendesk | Solicitante: ${t.contact || '?'} | Responsable: ${t.lead || '?'}` : 'Estado Zendesk: ' + t.zdStatus} | Estado interno: ${statusOf(t)}\nFecha de cierre: ${dvv ? dvv.date : 'SIN FECHA'} | Hitos y entregas en Zendesk: ${fz}\nPendientes ya registrados (numerados):\n${reg}\n\n=== ZENDESK (comentarios recientes; CLIENTE = lado del cliente, INFERENCE = nuestro equipo) ===\n${z || '(sin datos)'}\n=== SLACK interno del equipo (canal ${t.slackName || 'no vinculado'}) ===\n${s || '(sin datos)'}`;
}
const ITEM = '{"texto":"","responsable":"cliente|inference","vence":"YYYY-MM-DD o null","area":"área que lo ejecuta o vacío","encargado":"persona encargada si se menciona o vacío"}';
const SCHEMA_TICKET = `Esquema JSON: {"estado":"En Inference|Listo para Tecnología|En Tecnología|Esperando cliente|Esperando proveedor|En pruebas|En espera|Bloqueado|Cerrado","resumen":"situación actual, máximo 4 líneas","ultimo_avance":"qué cambió recientemente","siguientes_pasos":[${ITEM}],"pendientes":[${ITEM}],"fechas":[{"fecha":"YYYY-MM-DD","hora":"HH:MM o null","texto":"qué ocurre","fuente":"zendesk|slack"}],"alertas":["riesgos o alertas"],"faltantes":["información necesaria para avanzar"],"admin_recommendation":{"decision":"qué harías como PM y por qué","next_action":"acción concreta para el administrador","questions":["preguntas que debe resolver el PM"],"risks":["riesgos a vigilar"]},"message_to_share":"mensaje breve en primera persona, listo para enviar al equipo o cliente, sin mencionar IA","respuestas":[{"titulo":"Breve","texto":"respuesta concisa al cliente, en primera persona y sin firma"},{"titulo":"Solicitando información","texto":"preguntas concretas en primera persona"}]}. No marques nada como realizado. No crees fechas ni tareas; solo sugiérelas. En cada paso indica responsable cliente o inference y, si existe, área y encargado.`;
const SCHEMA_MEET = `Esquema JSON: {"resumen":"resumen en 4-6 líneas","temas":["..."],"decisiones":["..."],"pendientes":[${ITEM}],"siguientes_pasos":[${ITEM}],"proxima_reunion":"fecha/hora si se mencionó, si no vacío","admin_recommendation":{"decision":"recomendación privada para el administrador","next_action":"acción concreta","risks":["..."]},"message_to_participants":"minuta breve en primera persona, lista para compartir, sin mencionar IA ni asumir acuerdos no confirmados"}. No marques acuerdos ni pendientes como ejecutados.`;

async function analyzeTicket(t, instruction) {
  if (aiFresh(t) && !confirm('Este ticket no tiene novedades desde el último análisis. Repetirlo consumirá una consulta de IA. ¿Deseas continuar?')) return;
  UI.busy['ai' + t.id] = true; render();
  try { await analyzeCore(t, { instruction }); save(); }
  catch (e) { toast('IA: ' + e.message, 'err'); }
  finally { UI.busy['ai' + t.id] = false; render(); }
}

/* ---------- reuniones (estilo Read.ai) ---------- */
const clientKey = tid => String(tid || '').startsWith('client:') ? decodeURIComponent(String(tid).slice(7)) : '';
function findMeeting(tid, mid) {
  const client = clientKey(tid);
  return client ? ((S.clientCfg[client] || {}).meetings || []).find(m => m.id === mid) : (S.tickets[tid]?.meetings || []).find(m => m.id === mid);
}
function chunkText(s, n) { const out = []; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out; }
async function summarizeMeeting(tid, mid) {
  const isClientMeeting = !!clientKey(tid), client = clientKey(tid), t = isClientMeeting ? null : S.tickets[tid], m = findMeeting(tid, mid);
  if (!m || !m.transcript.trim()) return toast('Primero graba, sube audio o pega la transcripción', 'err');
  m.busy = 'Resumiendo…'; render();
  try {
    let notes = m.transcript.trim();
    if (notes.length > 18000) notes = notes.slice(0, 18000) + '\n\n[Transcripción recortada para limitar el consumo de IA. Revisa el texto completo en la ficha.]';
    m.busy = 'Generando resumen…'; render();
    const related = isClientMeeting ? Object.values(S.tickets).filter(x => norm(x.client) === norm(client)).slice(0, 12).map(x => `#${x.id} · ${x.subject} · ${kindName(x)} · ${statusOf(x)}`).join('\n') : '';
    const context = isClientMeeting ? `CLIENTE: ${client}\nTICKETS RELACIONADOS:\n${related || '(no hay tickets vinculados en la vista actual)'}` : ctxTicket(t, 3000, 2000);
    const user = `Hoy es ${todayStr()}. La reunión fue el ${m.date}.\n\nContexto:\n${context}\n\n=== TRANSCRIPCIÓN / NOTAS DE LA REUNIÓN ===\n${notes}\n\n${SCHEMA_MEET}`;
    m.summary = parseJSON(await ai(SYS, user, { tries: 1 }));
  } catch (e) { toast('IA: ' + e.message, 'err'); }
  finally { m.busy = ''; save(); render(); }
}
const REC = { on: false, mr: null, streams: [], ctx: null, chunks: [], tid: null, mid: null, t0: 0, timer: null, mime: '' };
async function recStart(tid, mid, withTab) {
  if (REC.on) return toast('Ya hay una grabación en curso', 'err');
  if (!confirm('Antes de grabar, informa a los participantes y obtén su consentimiento conforme a las políticas de tu organización. ¿Continuar?')) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') return toast('Este navegador no permite grabar. Usa Chrome o Edge.', 'err');
  try {
    const streams = [await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })];
    if (withTab) {
      const d = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      streams.push(d);
      if (!d.getAudioTracks().length) toast('No marcaste «Compartir audio de la pestaña»: solo se grabará tu micrófono', 'err');
      d.getVideoTracks().forEach(v => v.addEventListener('ended', recStop));
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const dest = ctx.createMediaStreamDestination();
    streams.forEach(s => { const a = s.getAudioTracks(); if (a.length) ctx.createMediaStreamSource(new MediaStream(a)).connect(dest); });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(x => MediaRecorder.isTypeSupported(x)) || '';
    const mr = new MediaRecorder(dest.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
    Object.assign(REC, { on: true, mr, streams, ctx, chunks: [], tid, mid, t0: Date.now(), mime: mr.mimeType });
    mr.ondataavailable = e => { if (e.data && e.data.size) REC.chunks.push(e.data); };
    mr.onstop = recFinish;
    mr.start(10000);
    REC.timer = setInterval(() => { const el = $('#recClock'); if (el) el.textContent = clock(Date.now() - REC.t0); }, 1000);
    render();
  } catch (e) { toast('No se pudo iniciar la grabación: ' + e.message, 'err'); recCleanup(); }
}
function recStop() { if (REC.on && REC.mr && REC.mr.state !== 'inactive') REC.mr.stop(); }
async function recFinish() {
  const blob = new Blob(REC.chunks, { type: REC.mime || 'audio/webm' }), { tid, mid } = REC;
  recCleanup();
  await saveMeetingAudio(tid, mid, blob, 'reunion.webm');
  render();
  toast('Grabación guardada. La transcripción se inicia únicamente cuando pulses el botón correspondiente.');
}
function recCleanup() {
  clearInterval(REC.timer);
  REC.streams.forEach(s => s.getTracks().forEach(t => t.stop()));
  try { REC.ctx && REC.ctx.close(); } catch { }
  Object.assign(REC, { on: false, mr: null, streams: [], ctx: null, chunks: [] });
}
const AUDIO_DB = 'pmhub-audio-v1';
function audioDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('Este navegador no permite guardar grabaciones localmente.'));
    const req = indexedDB.open(AUDIO_DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('audio')) req.result.createObjectStore('audio'); };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error || new Error('No se pudo abrir el almacenamiento de audio.'));
  });
}
async function audioPut(key, blob) {
  const db = await audioDB();
  return new Promise((resolve, reject) => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').put(blob, key); tx.oncomplete = () => { db.close(); resolve(true); }; tx.onerror = () => { db.close(); reject(tx.error); }; });
}
async function audioGet(key) {
  const db = await audioDB();
  return new Promise((resolve, reject) => { const tx = db.transaction('audio', 'readonly'), req = tx.objectStore('audio').get(key); req.onsuccess = () => { db.close(); resolve(req.result || null); }; req.onerror = () => { db.close(); reject(req.error); }; });
}
const meetingAudioKey = (tid, mid) => `${meName()}|${tid}|${mid}`;
async function saveMeetingAudio(tid, mid, blob, name) {
  if (!findMeeting(tid, mid)) return;
  const key = meetingAudioKey(tid, mid);
  try {
    await audioPut(key, blob);
    C.audioMeta = C.audioMeta || {}; C.audioMeta[key] = { key, name: name || 'reunion.webm', type: blob.type || 'audio/webm', bytes: blob.size, savedAt: Date.now() };
    save();
  } catch (e) { toast('No se pudo guardar el audio: ' + e.message, 'err'); }
}
async function audioDelete(tid, mid) {
  const key=meetingAudioKey(tid,mid); try { const db=await audioDB(); await new Promise((resolve,reject)=>{const tx=db.transaction('audio','readwrite');tx.objectStore('audio').delete(key);tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error)}}); } catch {}
  if(C.audioMeta) delete C.audioMeta[key]; save();
}
async function downloadMeetingAudio(tid, mid) {
  const meta=(C.audioMeta||{})[meetingAudioKey(tid,mid)]; if (!meta) return toast('La grabación solo está disponible en el navegador donde se realizó.', 'err');
  try { const blob = await audioGet(meta.key); if (!blob) return toast('El audio ya no está en este navegador.', 'err'); const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = meta.name || 'reunion.webm'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
  catch (e) { toast('No se pudo recuperar el audio: ' + e.message, 'err'); }
}
async function transcribeSaved(tid, mid) {
  const meta=(C.audioMeta||{})[meetingAudioKey(tid,mid)]; if (!meta) return toast('No hay una grabación guardada en este equipo.', 'err');
  try { const blob = await audioGet(meta.key); if (!blob) return toast('No se encontró el audio local. Vuelve a subirlo.', 'err'); await transcribeBlob(tid, mid, blob, meta.name || 'reunion.webm'); }
  catch (e) { toast('No se pudo leer el audio: ' + e.message, 'err'); }
}
async function transcribeBlob(tid, mid, blob, name) {
  if (!isOwner()) return toast('La transcripción con IA está reservada al administrador principal.', 'err');
  const m = findMeeting(tid, mid); if (!m) return;
  if (blob.size > 24 * 1024 * 1024) return toast('El audio pesa más de 25 MB (límite gratuito). Divídelo o pega la transcripción.', 'err');
  try { reserveAIQuota(); } catch (e) { return toast(e.message, 'err'); }
  m.busy = 'Transcribiendo audio…'; render();
  try {
    const fd = new FormData(); fd.append('file', blob, name); fd.append('module', 'ticket');
    const r = await api('/transcribe', { method: 'POST', body: fd });
    m.transcript = ((m.transcript ? m.transcript + '\n\n' : '') + r.text).trim();
    { const dk = isoDay(new Date()); C.aiUse = C.aiUse && C.aiUse.day === dk ? C.aiUse : { day: dk, n: 0 }; C.aiUse.n++; }
    toast('Transcripción lista. Ahora pulsa «Resumir con IA».');
  } catch (e) { toast('Error al transcribir: ' + e.message, 'err'); }
  finally { m.busy = ''; save(); render(); }
}

/* ---------- plantillas ---------- */
function bullets(a) { return a.length ? a.map(s => `- ${s.text}${s.due ? ` (${fmtDue(s.due)})` : ''}`).join('\n') : '- (sin pendientes)'; }
function tplVars(t) {
  const open = openSteps(t);
  const mt = (t.meetings || []).filter(m => m.summary).slice(-1)[0];
  const sm = mt && mt.summary;
  const minuta = sm ? [sm.resumen || '', (sm.decisiones || []).length ? '\nAcuerdos:\n' + sm.decisiones.map(x => '- ' + x).join('\n') : ''].join('').trim() : '(agrega aquí lo conversado)';
  const u = C.users[t.requesterId];
  return {
    ticket: isSlackOnlyRecord(t) ? tRef(t) : (t.ticketNo || t.id), asunto: String(t.subject || '').replace(/^\s*\[[^\]]+\]\s*/, '').replace(/^Ticket\s*#?\d+\s*-\s*/i, ''), cliente: t.client || '', contacto: ((u && u.name) || contactName(t) || '').split(' ')[0] || '',
    estado: statusOf(t), resumen: (t.ai && t.ai.data.resumen) || '',
    siguientes_pasos: bullets(open.filter(s => s.type === 'siguiente').map(s => ({ ...s, text: `${s.text} [${OWN[s.owner]}]` }))),
    pendientes_cliente: bullets(open.filter(s => s.owner === 'cliente')), pendientes_inference: bullets(open.filter(s => s.owner === 'inference')),
    minuta, proxima_reunion: (sm && sm.proxima_reunion) || 'por coordinar', fecha: new Date().toLocaleDateString('es-PE'), yo: S.settings.myName || '',
  };
}
const renderTpl = (body, t) => { const v = tplVars(t); return body.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k] ?? ''); };

/* ---------- cierre y archivo ---------- */
/* Resumen final armado con lo que ya hay (último análisis, pasos, reuniones, notas): no gasta IA */
function buildFinalSummary(t, auto) {
  const a = t.ai && t.ai.data, sm = sumOf(t).text, lp = lastPublic(t), tn = techOf(t).name, list = arr => arr.length ? arr.join('\n') : '-';
  const hitos = ticketItems(t).filter(i => i.kind !== 'tarea').sort((x, y) => x.end.localeCompare(y.end)).map(i => `- ${i.title} (${fmtDue(i.end)})${i.done ? ' ✓' : ''}`);
  const hechos = (t.steps || []).filter(x => x.done).map(x => `- ${x.text}${x.who ? ' — ' + x.who : ''}`);
  const abiertos = openSteps(t).map(x => `- ${x.text} (${OWN[x.owner] || x.owner}${x.who ? ', ' + x.who : ''}${x.due ? ', vence ' + fmtDue(x.due) : ''})`);
  const reun = (t.meetings || []).map(m => `- ${m.date} · ${m.title}${m.summary && m.summary.resumen ? ': ' + trunc(m.summary.resumen, 240) : ''}`);
  const alertas = a && Array.isArray(a.alertas) ? a.alertas.map(x => '- ' + x) : [];
  const fin = sm || (lp ? `Último mensaje público (${fmtTS(lp.at)}, ${lp.author}): ${trunc(lp.body, 420)}` : '(sin resumen: edítalo antes de guardar)');
  return `# ${esc(tRef(t))} — ${t.subject}\nCliente: ${t.client || '-'} · Tipo: ${kindName(t)} · Creado: ${(t.createdAt || '').slice(0, 10)} · Cerrado: ${isoDay(new Date())}${tn ? ' · Responsable técnico: ' + tn : ''}\n${auto ? `Cierre automático: Zendesk «${t.zdStatus}» y canal de Slack archivado${t.slackName ? ' (#' + t.slackName + ')' : ''}.\n` : ''}\n## Resumen final\n${fin}\n\n## Hitos y entregables\n${list(hitos)}\n\n## Actividades completadas\n${list(hechos)}\n\n## Pendientes residuales\n${list(abiertos)}\n\n## Reuniones\n${list(reun)}\n\n## Riesgos y aprendizajes (último análisis)\n${list(alertas)}\n\n## Notas\n${(t.notes || '').trim() || '-'}\n`;
}
function archiveTicket(tid, o = {}) {
  const t = S.tickets[tid]; if (!t) return;
  if (!isSlackOnlyRecord(t)) keepKpiItems(t);
  let text = o.text || buildFinalSummary(t, !!o.auto);
  const stamp = o.auto ? `— Cierre automático (sin IA) · ${fmtTS(Date.now())}` : `— Firmado: ${prettyUser(meName())} · ${fmtTS(Date.now())}`;
  if (!/^— (Firmado|Cierre automático)/m.test(text)) text = text.replace(/\s+$/, '') + '\n\n' + stamp + '\n';
  if (isSlackOnlyRecord(t)) return slackClose(t, text);
  S.archive.unshift({ id: tid, subject: t.subject, client: t.client, type: t.type, closedAt: new Date().toISOString(), summary: text, by: o.auto ? 'auto' : meName() });
  (S.gone = S.gone || {})[tid] = Date.now();
  S.log = (S.log || []).concat(mkLog(tid, o.auto ? 'Sistema' : meName(), o.reason === 'purge' ? 'quitó el ticket (cerrado en Zendesk) y archivó sus notas' : o.auto ? 'cerró y archivó el ticket solo (Zendesk cerrado + canal de Slack archivado)' : 'archivó el ticket')).slice(-200);
  delete S.tickets[tid]; delete C.comments[tid]; delete C.slack[tid];
  closeRoute(tid);
  if (o.auto && o.reason !== 'purge') alertOnce('autoclose:' + tid, '', 'cierre', `#${tid} (${trunc(t.subject, 60)}) se cerró y archivó solo: Zendesk cerrado y canal de Slack archivado. El resumen está en «Archivo de cierres».`);
  save();
}
/* Zendesk resuelto/cerrado + canal de Slack archivado  →  se archiva solo (sin IA), tras unos minutos de margen */
const hasManualData = t => !!((t.notes || '').trim() || (t.meetings || []).length || (t.sumManual && t.sumManual.text) || (t.steps || []).some(x => x.by && x.by !== 'IA'));
/* Quita de la plataforma un ticket que ya no está abierto en Zendesk. Si tiene notas, reuniones o pasos escritos por personas, guarda una ficha en el archivo. */
function purgeTicket(tid) {
  const t = S.tickets[tid]; if (!t) return false;
  if (hasManualData(t)) { archiveTicket(tid, { auto: true, reason: 'purge', text: buildFinalSummary(t, false).replace(/\s+$/, '') + `\n\nQuitado automáticamente: el ticket ya no está abierto en Zendesk (${t.zdStatus}).\n` }); return true; }
  keepKpiItems(t); (S.gone = S.gone || {})[tid] = Date.now();
  delete S.tickets[tid]; delete C.comments[tid]; delete C.slack[tid];
  closeRoute(tid);
  return true;
}
/* Zendesk resuelto/cerrado/borrado:
   · con el canal de Slack también archivado  → se archiva con resumen (si «Cerrar solos» está activo)
   · sin eso                                  → se quita de la plataforma (si «Mostrar solo abiertos» está activo)
   Todo sin IA y tras unos minutos de margen. */
function autoCloseCheck() {
  if (!configured() || !canEdit()) return;
  const wait = Math.max(0, +S.settings.autoCloseMin || 0) * 60000, now = Date.now(), arch = [], purge = [];
  for (const t of Object.values(S.tickets)) {
    if (isSlackOnlyRecord(t)) continue;   // sin Zendesk no hay cierre automático
    const zc = !zdOpen(t);
    const act = !zc || UI.busy['close' + t.id] ? '' : (S.settings.autoClose && t.zdStatus !== 'deleted' && t.slackArchivedReal) ? 'arch' : S.settings.purgeClosed ? 'purge' : '';
    if (!act) { if (t.closeSeen) delete t.closeSeen; continue; }
    if (!t.closeSeen) t.closeSeen = now;
    if (act === 'purge' || now - t.closeSeen >= wait) (act === 'arch' ? arch : purge).push(t.id);   // quitar un cerrado es inmediato; archivar con resumen espera el margen
  }
  if (!arch.length && !purge.length) return;
  arch.forEach(id => {
    const t = S.tickets[id];
    archiveTicket(id, S.settings.autoCloseSummary === false && t ? { auto: true, text: `# ${esc(tRef(t))} — ${t.subject}\nCliente: ${t.client || '-'} · Tipo: ${kindName(t)} · Cerrado: ${isoDay(new Date())}\nCierre automático: Zendesk «${t.zdStatus}» y canal de Slack archivado.\n\nArchivado sin resumen.` } : { auto: true });
  });
  purge.forEach(purgeTicket);
  if (purge.length) toast(`Se quitaron ${purge.length} ticket(s) que ya no están abiertos en Zendesk`);
  save(); softRender();
}
function closeAndArchive(tid) {
  const t = S.tickets[tid]; if (!t) return;
  openFinalModal(tid, buildFinalSummary(t, false));
}
function openFinalModal(tid, sum) {
  openModal(`<h2>Resumen final · ${esc(tRef(S.tickets[tid] || { id: tid }))}</h2><p class="muted">Armado con lo que ya hay (análisis, pasos, reuniones y notas): no gasta IA. Edítalo si hace falta; al guardar queda firmado con tu nombre. ${isSlackOnlyRecord(S.tickets[tid]) ? 'El ticket sale de las listas y se puede reabrir desde «Archivo de cierres».' : 'Se archiva este resumen y se borran del navegador los pendientes, reuniones, notas y mensajes del ticket.'}</p><textarea id="sumText" style="min-height:320px">${esc(sum)}</textarea><div class="row sp" style="margin-top:12px"><button class="btn" data-act="closeModal">Cancelar</button><div class="row">${isAdmin() ? `<button class="btn" data-act="finalAI" data-id="${esc(tid)}" title="Gasta 1 llamada de IA">${ic('spark')} Redactar con IA</button>` : ''}<button class="btn" data-act="copyEl" data-el="sumText">${ic('copy')} Copiar</button><button class="btn pri" data-act="confirmArchive" data-id="${esc(tid)}">${isSlackOnlyRecord(S.tickets[tid]) ? 'Firmar y archivar' : 'Firmar, archivar y borrar datos'}</button></div></div>`);
}
async function finalAI(tid) {
  const t = S.tickets[tid]; if (!t) return;
  if (!canAI()) return toast('Tu usuario no puede usar la IA', 'err');
  UI.busy['close' + tid] = true; toast('Redactando el resumen con IA…');
  try {
    const user = `Hoy es ${todayStr()}. El ticket terminó. Genera el RESUMEN FINAL para archivo.\n\n${ctxTicket(t, 6000, 4000)}\n\nReuniones: ${(t.meetings || []).map(m => m.date + ': ' + ((m.summary && m.summary.resumen) || '')).join(' | ') || 'ninguna'}\n\nEsquema JSON: {"resumen_final":"qué se pidió, qué se hizo y cómo terminó (máx 8 líneas)","hitos":["..."],"pendientes_residuales":["lo que quedó abierto, si hubo"],"aprendizajes":["..."]}`;
    const d = parseJSON(await ai(SYS, user));
    const sum = `# ${esc(tRef(t))} — ${t.subject}\nCliente: ${t.client || '-'} · Tipo: ${kindName(t)} · Creado: ${(t.createdAt || '').slice(0, 10)} · Cerrado: ${isoDay(new Date())}\n\n## Resumen final\n${d.resumen_final || ''}\n\n## Hitos\n${(d.hitos || []).map(x => '- ' + x).join('\n') || '-'}\n\n## Pendientes residuales\n${(d.pendientes_residuales || []).map(x => '- ' + x).join('\n') || '-'}\n\n## Aprendizajes\n${(d.aprendizajes || []).map(x => '- ' + x).join('\n') || '-'}\n`;
    openFinalModal(tid, sum);
  } catch (e) { toast('No se pudo generar el resumen con IA: ' + e.message, 'err'); }
  finally { UI.busy['close' + tid] = false; }
}
function confirmArchive(tid) {
  const el = $('#sumText'); if (!el) return;
  const ref = tRef(S.tickets[tid] || { id: tid });
  archiveTicket(tid, { text: el.value });
  closeModal(); render(); toast(`${ref} archivado`);
}

/* =====================================================================
   v1.5 — Plan del proyecto (hitos, entregables, tareas), Status y calendario
   ===================================================================== */
const D1 = 864e5;
const dIso = iso => new Date(iso + 'T00:00:00');
const dDiff = (a, b) => Math.round((dIso(b) - dIso(a)) / D1);
const daysTo = iso => dDiff(isoDay(new Date()), iso);
const addDays = (iso, n) => { const d = dIso(iso); d.setDate(d.getDate() + n); return isoDay(d); };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const KIND_LABEL = { hito: 'Hito', entregable: 'Entregable', tarea: 'Tarea' };
const areasList = () => String(S.settings.areas || '').split(',').map(s => s.trim()).filter(Boolean);

function inferArea(title, kind) {
  const s = norm(title);
  if (/propuesta|comercial|orden de compra/.test(s)) return 'Comercial';
  if (kind === 'entregable') return 'Proyectos';
  if (/qa cliente|validacion|cliente/.test(s)) return 'Cliente';
  if (/qa interno|prueba/.test(s)) return 'QA';
  if (/desarroll|tecnolog|integracion|configuracion/.test(s)) return 'Tecnología';
  return 'Proyectos';
}
function zdResp(t, base) {
  const nb = norm(base);
  for (const c of (t.fields || [])) {
    const f = fieldDef(c.id);
    if (f && c.value && norm(f.title).includes('responsable') && norm(f.title).includes(nb)) { const v = fieldLabel(f, c.value); return v === '-' ? '' : String(v); }
  }
  return '';
}
/* Hitos y entregables que salen de los campos de fecha de Zendesk */
/* «Fecha de entrega de <algo>» es la entrega de ese documento, no la del proyecto. */
const zdDocField = x => /^fecha de entrega del? (?!(proyecto|cliente|servicio|ticket|requerimiento|solucion)\b)\S/.test(norm(x));
function zdItems(t) {
  if (isSlackOnlyRecord(t)) return [];
  const out = [], groups = {}, dv = deliveryOf(t);
  for (const x of dateFieldsOf(t)) {
    const m = norm(x.title).match(/^(.*?)\s*-?\s*fecha\s+(inicio|fin)$/);
    if (m && m[1].trim()) {
      const key = m[1].trim(), g = groups[key] = groups[key] || { title: x.title.replace(/\s*[-–]?\s*fecha\s+(inicio|fin)\s*$/i, '').trim() };
      g[m[2]] = x.date;
      continue;
    }
    const closeField = /^(fecha de (cierre|entrega)|entrega del proyecto|entrega al cliente|cierre del proyecto)/.test(norm(x.title)) && !zdDocField(x.title);
    const kind = closeField ? 'entregable' : 'hito';
    const title = closeField ? 'Cierre del proyecto' : cap(x.title.replace(/^fecha de\s+/i, '').trim());
    out.push({ id: `zd:${t.id}:${norm(x.title)}`, kind, title, start: x.date, end: x.date, ...(kind === 'hito' ? { zdDate: x.date } : {}), area: inferArea(title, kind), who: '', done: false, src: 'zendesk', main: !!(dv && dv.src === 'zendesk' && dv.title === x.title) });
  }
  for (const [key, g] of Object.entries(groups)) {
    const s = g.inicio || g.fin, e = g.fin || g.inicio;
    out.push({ id: `zd:${t.id}:${key}`, kind: 'hito', title: g.title, start: s, end: e, area: inferArea(g.title, 'hito'), who: zdResp(t, g.title), done: false, src: 'zendesk' });
  }
  return out;
}
/* Lista unificada: Zendesk + plan manual + pasos de Seguimiento con fecha */
function ticketItems(t, includeUnscheduled = false) {
  const dv = deliveryOf(t), zc = dv && dv.src === 'manual' && zdDelivery(t), out = zdItems(t).filter(x => !zc || x.id !== `zd:${t.id}:${norm(zc.title)}`), overrides = t.ganttOverrides || {};
  if (dv && dv.src === 'manual') out.push({ id: 'man:' + t.id, kind: 'entregable', title: 'Cierre del proyecto', start: dv.date || '', end: dv.date || '', area: 'Proyectos', who: '', done: false, src: 'manual', main: true });
  (t.plan || []).forEach(p => out.push({
    id: p.id, kind: p.kind || 'tarea', title: p.text, start: p.start || p.end || '', end: p.end || p.start || '',
    area: p.area || '', who: p.who || '', assignedUser: p.assignedUser || p.assignedTo || p.assigneeUser || '',
    assignedEmail: p.assignedEmail || '', assignedSlackUserId: p.assignedSlackUserId || '',
    assignedAccount: p.assignedAccount || '', assignedPMHubUser: p.assignedPMHubUser || p.pmHubUser || '',
    assignedToName: p.assignedToName || '', assigneeName: p.assigneeName || '',
    assignee: p.assignee || '', owner: p.owner || p.ownerUser || '', responsible: p.responsible || p.responsibleUser || '',
    encargado: p.encargado || '',
    done: !!p.done, status: p.status || '', order: Number(p.order || 0), updatedBy:p.updatedBy||'', updatedAt:p.updatedAt||0, doneAt:p.doneAt||0, kindSet: !!p.kindSet, src: 'plan'
  }));
  (t.steps || []).forEach(s => {
    const e = dueSplit(s.due).date;
    out.push({
      id: s.id, kind: 'tarea', title: s.text, start: (s.start || e || '').slice(0, 10), end: e,
      area: s.area || '', who: s.who || '', assignedUser: s.assignedUser || s.assignedTo || s.assigneeUser || '',
      assignedEmail: s.assignedEmail || '', assignedSlackUserId: s.assignedSlackUserId || '',
      assignedAccount: s.assignedAccount || '', assignedPMHubUser: s.assignedPMHubUser || s.pmHubUser || '',
      assignedToName: s.assignedToName || '', assigneeName: s.assigneeName || '',
      assignee: s.assignee || '', owner: s.owner || s.ownerUser || '', responsible: s.responsible || s.responsibleUser || '',
      encargado: s.encargado || '',
      done: !!s.done, status: s.done ? 'Completado' : '', updatedBy:s.updatedBy||'', updatedAt:s.updatedAt||0, doneAt:s.doneAt||0, src: 'paso'
    });
  });
  const ag = agentName(t);
  const list = out.map((i, n) => {
    const ov = overrides[i.id] || {};
    const x = { ...i, ...ov, t, order: Number(ov.order || i.order || n + 1) };
    if (!ov.kind && !i.kindSet && i.src !== 'paso') x.kind = hitoKind(x.title, x.kind);
    x.who = String(x.who || (i.src === 'zendesk' || i.src === 'manual' ? ag : '') || 'Por asignar');
    x.start = x.start || ''; x.end = x.end || '';
    return x;
  }).filter(i => !i.hidden);
  return includeUnscheduled ? list : list.filter(i => i.start && i.end).map(i => ({ ...i, start: i.start > i.end ? i.end : i.start }));
}
function itemState(i) {
  const td = isoDay(new Date());
  if (i.done) return 'Hecho';
  if (i.end < td) return i.src === 'zendesk' ? 'Pasado' : 'Vencido';
  if (i.start <= td) return i.start === i.end ? 'Hoy' : 'En curso';
  return 'Próximo';
}
const allItems = list => (list || Object.values(S.tickets)).flatMap(ticketItems);
function allAreas() { const s = new Set(areasList()); allItems().forEach(i => i.area && s.add(i.area)); return [...s]; }
function allWho() { const s = new Set(); allItems().forEach(i => i.who && s.add(i.who)); return [...s].sort((a, b) => a.localeCompare(b)); }
function whoSuggestions() {
  const s = new Set();
  for (const t of Object.values(S.tickets)) { (t.steps || []).forEach(x => x.who && s.add(x.who)); (t.plan || []).forEach(x => x.who && s.add(x.who)); zdItems(t).forEach(x => x.who && s.add(x.who)); }
  return [...s].sort((a, b) => a.localeCompare(b));
}

/* ---------- calendario: eventos con área y encargado ---------- */
const KORD = { entrega: 0, entregable: 1, hito: 2, tarea: 3, rem: 4 };
const calMissTypes = () => UI.cal.types.length ? UI.cal.types : ['pry'];
function calEvents(f) {
  const ev = [];
  for (const t of openTickets()) {
    if (f.types.length && !f.types.includes(kindOf(t))) continue;
    for (const i of ticketItems(t)) {
      if (f.area && i.area !== f.area) continue;
      if (f.who && i.who !== f.who) continue;
      if (i.done) continue;
      const kind = i.main ? 'entrega' : i.kind;
      if (kind === 'tarea' && !f.tareas) continue;
      if ((kind === 'hito' || kind === 'entregable') && !f.hitos) continue;
      const base = { t, kind, area: i.area, who: i.who, item: i };
      if (i.start === i.end) ev.push({ ...base, date: i.end, label: kind === 'entrega' ? 'Entrega' : i.title });
      else { ev.push({ ...base, date: i.start, label: 'Inicio · ' + i.title }); ev.push({ ...base, date: i.end, label: 'Fin · ' + i.title }); }
    }
    if (f.rem && !f.area && !f.who) (t.reminders || []).filter(r => !r.done && r.due).forEach(r => ev.push({ t, kind: 'rem', date: r.due.slice(0, 10), label: r.text, area: '', who: '' }));
  }
  return ev;
}

/* ---------- Horas por cliente ---------- */
const REP_STATES = [['En producción', '#2e9e5b'], ['En desarrollo', '#f08c00'], ['En evaluación', '#e6c200'], ['Bloqueado', '#d64545'], ['Cerrado', '#7d8791'], ['Finalizado', '#7a4fd1'], ['Cancelado', '#8d6e63']];
const repColor = s => (REP_STATES.find(x => x[0] === s) || [0, '#999'])[1];
const repOf = t => {
  t.rep = t.rep || { estado: '', area: '', resp: '', hEst: '', hours: {}, timeEntries: [], sit: '', next: '' };
  if (!t.rep.hours || typeof t.rep.hours !== 'object') t.rep.hours = {};
  if (!Array.isArray(t.rep.timeEntries)) t.rep.timeEntries = [];
  return t.rep;
};
const blankRep = () => ({ estado: '', area: '', resp: '', hEst: '', hours: {}, timeEntries: [], sit: '', next: '' });
/* ---------- tickets que ya salieron de la lista (cerrados) ----------
   Al cerrarse en Zendesk el ticket se quita de la plataforma, pero su ficha (S.kpiItems, fila «_ticket»)
   conserva las horas. UI.zdm guarda además los cerrados que Zendesk informa para el mes consultado. */
const keptRow = id => (S.kpiItems || []).find(x => x.kind === '_ticket' && String(x.ticketId) === String(id)) || null;
const repHasHours = r => !!(r && ((Array.isArray(r.timeEntries) && r.timeEntries.length) || Object.values(r.hours || {}).some(x => Number(x) > 0)));
/* Copia ligera de las horas de un ticket, para guardarla en su ficha de cierre. */
function packRep(t) {
  const r = repOf(t), d = repDerived(t);
  const man = Object.fromEntries(['estado', 'area', 'resp', 'hEst', 'sit', 'next'].filter(k => r[k]).map(k => [k, r[k]]));   // lo escrito a mano, por si el ticket se reabre
  return JSON.parse(JSON.stringify({ man, estado: r.estado || '', area: r.area || d.area || '', resp: r.resp || d.resp || '', hEst: repHoursEst(t), ...(r.cancel ? { cancel: r.cancel } : {}), hours: r.hours || {}, timeEntries: r.timeEntries || [], sit: trunc(r.sit || d.sit || '', 600), next: trunc(r.next || d.next || '', 600) }));
}
/* Une dos registros de horas del mismo ticket sin contar dos veces la misma entrada. */
function joinRep(a, b) {
  const x = { ...blankRep(), ...(a || {}) }, y = b || {}, have = new Set((x.timeEntries || []).map(e => String(e.id)));
  const out = { ...x };
  for (const k of ['estado', 'area', 'resp', 'hEst', 'sit', 'next']) if (out[k] === '' || out[k] == null) out[k] = y[k] ?? '';
  if (!out.cancel && y.cancel) out.cancel = y.cancel;
  out.hours = { ...(y.hours || {}), ...(x.hours || {}) };
  out.timeEntries = [...(x.timeEntries || []), ...(Array.isArray(y.timeEntries) ? y.timeEntries : []).filter(e => e && !have.has(String(e.id)))];
  return JSON.parse(JSON.stringify(out));
}
/* Si un ticket cerrado se reabre, recupera las horas que tenía. */
function restoreKept(t) {
  if (!t || !isAdmin()) return;
  const row = keptRow(t.id); if (!row || !row.rep) return;
  const { man, ...rep } = row.rep, back = man ? { ...blankRep(), ...man, hours: rep.hours, timeEntries: rep.timeEntries, ...(rep.cancel && !REP_CLOSED.includes(man.estado) ? { cancel: rep.cancel } : {}) } : rep;
  if (REP_CLOSED.includes(back.estado)) back.estado = '';
  t.rep = joinRep(t.rep, back); delete row.rep; row.rec = 1;
}
function closedRecords() {
  const rows = new Map((S.kpiItems || []).filter(x => x.kind === '_ticket' && !S.tickets[x.ticketId]).map(x => [String(x.ticketId), x]));
  const ids = new Set([...rows.keys(), ...Object.keys(UI.zdm.t).filter(id => !S.tickets[id])]);
  return [...ids].map(id => {
    const row = rows.get(id) || {}, z = UI.zdm.t[id] || null, form = z ? (C.forms.find(f => String(f.id) === String(z.ticket_form_id)) || {}).name || '' : '';
    return {
      id, closedRec: true, cancelled: !!row.cancel, tracked: !!row.id, subject: (z && z.subject) || row.title || '(sin asunto)', client: (z && clientFrom(z)) || row.client || '',
      type: z ? typeOf(form, z.subject) : row.type || (S.archive.find(a => String(a.id) === id) || {}).type || 'otro',
      createdAt: (z && z.created_at) || row.created || '', closedAt: (z && z.solved_at) || row.solved || row.closed || '', zdClosed: true, zdStatus: (z && z.status) || row.zd || 'closed',
      fields: (z && z.custom_fields) || [], assigneeId: z && z.assignee_id, requesterId: z && z.requester_id, _who: row.who || (z && C.users[z.assignee_id] && C.users[z.assignee_id].name) || '',
      steps: [], reminders: [], plan: [], meetings: [], tags: [], rep: row.rep || blankRep()
    };
  });
}
const statusRecordById = id => (S.statusManual || []).find(t => String(t.id) === String(id)) || S.tickets[String(id)] || closedRecords().find(t => t.id === String(id));
/* Para escribir en un ticket cerrado hace falta que su ficha exista y que el cambio caiga en ella. */
function statusRecordForEdit(id) {
  const t = statusRecordById(id); if (!t || !t.closedRec) return t;
  if (!isAdmin()) { toast('Solo la cuenta administradora puede cambiar las horas de un ticket ya cerrado.', 'err'); return null; }
  const row = keptRow(id) || newKeptRow(t); row.rep = row.rep || blankRep(); t.rep = row.rep;
  S.log = (S.log || []).concat(mkLog(String(id), meName(), 'actualizó las horas de un ticket cerrado')).slice(-200);
  return t;
}
function newKeptRow(t) {
  const row = { id: `${t.id}::_`, ticketId: String(t.id), client: t.client || '', project: t.subject || '', title: t.subject || '', kind: '_ticket', type: kindOf(t), zd: t.zdStatus || '', who: t._who || '', created: t.createdAt || '', closed: t.closedAt ? new Date(t.closedAt).getTime() : Date.now() };
  S.kpiItems = (S.kpiItems || []).concat(row); return row;
}
const cfgGet = c => ({ bolsa: '', plataforma: '', totalEst: '', alertAt: 2, image: '', ...(S.clientCfg[c] || {}) });
const cfgOf = c => {
  S.clientCfg[c] = S.clientCfg[c] || { bolsa: '', plataforma: '', totalEst: '', alertAt: 2, image: '' };
  if (S.clientCfg[c].alertAt === undefined || S.clientCfg[c].alertAt === null || S.clientCfg[c].alertAt === '') S.clientCfg[c].alertAt = 2;
  return S.clientCfg[c];
};
const fmtH = n => `${(Math.round((+n || 0) * 100) / 100).toFixed(2).replace(/\.?0+$/, '')}`.replace('.', ',') + ' h';
function timeEntriesOf(t) { return repOf(t).timeEntries; }
function timeEntryMonth(x) { return String(x.period || String(x.date || '').slice(0, 7)); }
/* Horas registradas por mes, tal como se escribieron. */
function hoursByMonth(t) {
  const r = t.rep || {}, m = new Map(), add = (k, h) => { h = Math.max(0, Number(h) || 0); if (h && /^\d{4}-\d{2}$/.test(k)) m.set(k, Math.round(((m.get(k) || 0) + h) * 100) / 100); };
  Object.entries(r.hours || {}).forEach(([k, h]) => add(k, h));
  (Array.isArray(r.timeEntries) ? r.timeEntries : []).forEach(x => add(timeEntryMonth(x), x.hours));
  return m;
}
/* Cerrado en el mes m con horas solo de meses anteriores: conviene confirmar su fecha real de cierre. */
function closedLater(t, m) {
  const by = hoursByMonth(t); return !!by.size && t.zdStatus !== 'deleted' && recClosed(t) && closedDayKnown(t).slice(0, 7) === m && !by.has(m) && [...by.keys()].some(k => k < m);
}
/* Cada hora cuenta en el mes en que se registró, sin importar cuándo se cierre el ticket. */
function ticketHoursUsed(t, month) { return hoursByMonth(t).get(String(month)) || 0; }
const monthName = m => new Date(m + '-01T00:00:00').toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
/* Dice en qué meses hay horas cuando el requerimiento no tiene ninguna en el mes consultado. */
const sumHours = by => Math.round([...by.values()].reduce((a, h) => a + h, 0) * 100) / 100;
/* Las horas dentro del ticket: las mismas de «Horas por cliente», mes por mes. */
function ticketHoursBox(t) {
  if (!canViewModule('status')) return '';
  const by = hoursByMonth(t), est = repHoursEst(t), now = isoDay(new Date()).slice(0, 7), ks = [...new Set([now, ...by.keys()])].sort().reverse(), edit = canEditModule('status');
  const twin = (S.statusManual || []).filter(m => m.ticketNo && String(m.ticketNo) === String(t.id)).map(m => sumHours(hoursByMonth(m))).reduce((a, h) => a + h, 0);
  return `<label class="lb">Horas consumidas</label><div class="field ro tk-hours">${ks.map(m => `<div class="row sp"><span>${esc(monthName(m))}</span>${edit ? `<button class="cell-edit" data-act="timeEntryAdd" data-id="${esc(t.id)}" data-m="${m}" title="Ver o registrar horas"><b>${fmtH(by.get(m) || 0)}</b>${ic('edit', 11)}</button>` : `<b>${fmtH(by.get(m) || 0)}</b>`}</div>`).join('')}<div class="muted sm">Total ${fmtH(sumHours(by))} · Estimadas ${est === '' ? 'por definir' : fmtH(est)}</div>${twin ? `<div class="muted sm">Además hay ${fmtH(twin)} en un registro manual con este número.</div>` : ''}</div>`;
}
function shiftNote(t, month) {
  const by = hoursByMonth(t), join = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0], ks = [...by.keys()].sort();
  return !ks.length || by.has(month) ? '' : `Tiene ${join(ks.map(k => `${fmtH(by.get(k))} en ${monthName(k)}`))}. Sin horas en ${monthName(month)}`;
}
function hourRecords() {
  const records = new Map();
  Object.values(S.tickets || {}).forEach(t => records.set('zd:' + String(t.id), t));
  (S.statusManual || []).forEach(t => records.set('manual:' + String(t.id), t));
  closedRecords().forEach(t => records.set('closed:' + t.id, t));
  return [...records.values()];
}
/* Horas del mes por cliente, en una sola pasada. */
function hoursByClient(month) {
  const m = new Map(); for (const t of hourRecords()) { const h = ticketHoursUsed(t, month); if (h) m.set(norm(t.client), Math.round(((m.get(norm(t.client)) || 0) + h) * 100) / 100); }
  return m;
}
function hourPackInfo(client, month, byClient = hoursByClient(month)) {
  const cfg = cfgGet(client), bag = Math.max(0, Number(cfg.bolsa) || 0), used = byClient.get(norm(client)) || 0;
  const remaining = bag - used, thresholdRaw = cfg.alertAt === '' || cfg.alertAt === null || cfg.alertAt === undefined ? 2 : Number(cfg.alertAt), threshold = Number.isFinite(thresholdRaw) ? Math.max(0, thresholdRaw) : 2;
  let state = 'unconfigured', label = 'Sin bolsa configurada', tone = 'neutral';
  if (bag > 0) {
    if (used > bag + 0.000001) { state = 'exceeded'; label = 'Bolsa excedida'; tone = 'bad'; }
    else if (used >= bag - 0.000001) { state = 'limit'; label = 'Límite alcanzado'; tone = 'bad'; }
    else if (remaining <= threshold + 0.000001) { state = 'near'; label = `Cerca del límite · quedan ${fmtH(remaining)}`; tone = 'warning'; }
    else { state = 'normal'; label = 'Dentro de la bolsa'; tone = 'good'; }
  }
  return { bag, used, remaining, threshold, state, label, tone, percent: bag > 0 ? Math.min(100, Math.max(0, used / bag * 100)) : 0 };
}
function checkHourPackAlerts(month = isoDay(new Date()).slice(0, 7)) {
  if (String(month) !== isoDay(new Date()).slice(0, 7)) return;
  const byClient = hoursByClient(month);
  for (const client of statusClients()) {
    const info = hourPackInfo(client, month, byClient);
    if (!(info.bag > 0)) continue;
    const key = `hourpack:${encodeURIComponent(norm(client))}:${month}`;
    if (info.threshold > 0 && info.used >= info.bag - info.threshold - 0.000001) {
      alertOnce(`${key}:near`, '', 'hours', `${client} · la bolsa de horas está próxima al límite. Consumo: ${fmtH(info.used)} de ${fmtH(info.bag)}; quedan ${fmtH(Math.max(0, info.remaining))}.`);
    }
    if (info.used >= info.bag - 0.000001) {
      alertOnce(`${key}:limit`, '', 'hours', `${client} · se alcanzó el límite de la bolsa de horas (${fmtH(info.used)} de ${fmtH(info.bag)}).`);
    }
    if (info.used > info.bag + 0.000001) {
      alertOnce(`${key}:over`, '', 'hours', `${client} · se excedió la bolsa de horas por ${fmtH(info.used - info.bag)}. Consumo: ${fmtH(info.used)} de ${fmtH(info.bag)}.`);
    }
  }
}
function zdFieldVal(t, re) {
  for (const c of (t.fields || [])) { const f = fieldDef(c.id); if (f && c.value && re.test(norm(f.title))) { const v = fieldLabel(f, c.value); if (v && v !== '-') return String(v); } }
  return '';
}
function zdHours(t) {
  let n = 0, any = false;
  for (const c of (t.fields || [])) { const f = fieldDef(c.id); if (f && /horas de esfuerzo/.test(norm(f.title))) { const v = parseFloat(c.value); if (!isNaN(v)) { n += v; any = true; } } }
  return any ? n : null;
}
function repHoursEst(t) { const r = repOf(t); if (r.hEst !== '' && r.hEst != null) return r.hEst; const z = zdHours(t); return z === null ? '' : z; }
function repDerived(t) {
  if (t.manualStatus || t.closedRec) return { area: '', resp: t._who || '', sit: '', next: '' };
  const ns = nextStep(t), a = t.ai && t.ai.data;
  return {
    area: zdFieldVal(t, /^producto/) || zdFieldVal(t, /^area del cliente/),
    resp: (() => { const w = whoOf(t), tn = techOf(t).name, names = tn ? [tn, ...w.names.filter(n => norm(n) !== norm(tn))] : w.names; return names.join(', ') + (w.dep ? (names.length ? ' · ' : '') + 'Depende: ' + w.dep : ''); })(),
    sit: sumOf(t).text ? trunc(sumOf(t).text, 240) : '',
    next: ns ? `${ns.text}${ns.due ? ` (${fmtDue(ns.due)})` : ''}` : (a && a.siguientes_pasos && a.siguientes_pasos[0] ? String(a.siguientes_pasos[0].texto || '') : ''),
  };
}
function repEstado(t) {
  const r = t.rep && t.rep.estado;
  // Cerrado en Zendesk: un «En desarrollo» puesto antes ya no aplica.
  if (zdGone(t) && !REP_CLOSED.includes(r) && (r !== 'En producción' || cancelOf(t))) return cancelOf(t) ? 'Cancelado' : 'Finalizado';
  if (r) return r;
  if (t.manualStatus) return 'En evaluación';
  const st = statusOf(t), td = isoDay(new Date());
  if (t.zdClosed || st === 'Cerrado') return 'Finalizado';
  if (st === 'Bloqueado') return 'Bloqueado';
  const dev = zdItems(t).find(i => /desarroll/.test(norm(i.title)));
  if (dev) { if (dev.start <= td && dev.end >= td) return 'En desarrollo'; if (dev.end < td) return 'En evaluación'; }
  if (st === 'En pruebas' || st === 'Esperando cliente' || st === 'En espera') return 'En evaluación';
  return kindOf(t) === 'pry' && !dev ? 'En evaluación' : 'En desarrollo';
}
function statusClients() {
  const names = [
    ...Object.values(S.tickets).map(t => t.client),
    ...(S.statusManual || []).map(t => t.client),
    ...closedRecords().map(t => t.client),
    ...Object.keys(S.clientCfg || {})
  ].map(x => String(x || '').trim()).filter(Boolean);
  return [...new Map(names.map(x => [norm(x), x])).values()].sort((a, b) => a.localeCompare(b, 'es'));
}
/* ---------- requerimientos de un mes: abiertos y cerrados ---------- */
const REP_CLOSED = ['Cerrado', 'Finalizado', 'Cancelado'];
const dayOf = v => { if (!v) return ''; if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v); const d = new Date(v); return isNaN(d) ? '' : isoDay(d); };
const recClosed = t => !!(zdGone(t) || slackDone(t) || REP_CLOSED.includes(repEstado(t)));
/* Día de cierre real; vacío si solo se podría suponer. */
function closedDayKnown(t) {
  const z = UI.zdm.t[String(t.id)], x = linkedZd(t) || zdStateOf(t.id);
  return dayOf((z && z.solved_at) || (zdStDone(x) && x.solved_at) || t.closedAt || (!zdOpen(t) ? t.updatedAt : '') || (t.rep && t.rep.closedOn));
}
function recClosedDay(t) {
  if (!recClosed(t)) return '';
  return closedDayKnown(t) || dayOf(t.updatedAtAudit || t.updatedAt || t.createdAt);
}
const recSource = t => t.manualStatus ? (t.slackRef ? 'slackx' : 'manual') : isSlackOnlyRecord(t) ? 'slack' : 'zendesk';
const SRC_LABEL = { zendesk: 'Zendesk', slack: 'Solo Slack', slackx: 'Slack sin acceso', manual: 'Manual' };
/* Entran al mes: los que seguían abiertos en algún momento del mes y cualquiera con horas registradas en él. */
function monthRecords(m) {
  const ini = m + '-01', fin = ymEnd(m), out = [];
  const manual = new Set((S.statusManual || []).filter(linkedZd).map(t => String(t.ticketNo)));   // ya figura como registro manual: no se repite si no aporta horas
  for (const t of hourRecords()) {
    const used = ticketHoursUsed(t, m), made = dayOf(t.createdAt), closed = recClosed(t), end = closed ? recClosedDay(t) : '';
    if (t.closedRec && manual.has(t.id) && !hoursByMonth(t).size) continue;
    if (!used && !timeEntriesOf(t).some(x => timeEntryMonth(x) === m)) {
      if (t.zdStatus === 'deleted' || (isSlackOnlyRecord(t) && t.slackOnlyActive === false && !slackDone(t))) continue;
      if ((made && made > fin) || (closed && end && end < ini)) continue;
    }
    const est = parseFloat(repHoursEst(t));
    out.push({ t, used, est: Number.isFinite(est) ? est : null, type: TYPES[kindOf(t)] ? kindOf(t) : 'otro', src: recSource(t), closed, cancel: closed && cancelOf(t), end });   // el estado es siempre el actual, aunque se mire un mes anterior
  }
  return out;
}
const hrFilter = (cl, s = UI.st) => x => (cl === '*' || (cl === '__none__' ? !x.t.client : norm(x.t.client) === norm(cl)))
  && (s.show === 'all' || (s.show === 'cancel' ? x.cancel : (s.show === 'closed') === x.closed)) && (!s.src || (s.src === 'slack' ? /^slack/.test(x.src) : x.src === s.src)) && (!s.types.length || s.types.includes(x.type));
const stClientSel = () => { const all = statusClients(), c = UI.st.client || all[0] || '*'; return ['*', '__none__'].includes(c) ? c : all.find(x => norm(x) === norm(c)) || c; };
function statusList() {
  const cl = stClientSel(), list = monthRecords(UI.st.month).filter(hrFilter(cl)).map(x => x.t);
  return { cl, list: list.sort((a, b) => String(a.ticketNo || a.id).localeCompare(String(b.ticketNo || b.id), 'es', { numeric: true, sensitivity: 'base' })) };
}
/* Lee de Zendesk los tickets cerrados desde el inicio del mes, aunque ya no estén en la plataforma. */
async function zdMonthLoad(m, force = false, prev = true) {
  const st = UI.zdm.m[m] || (UI.zdm.m[m] = { at: 0, busy: false, err: '', n: 0, more: false, rec: 0 });
  if (st.busy || !configured() || !session() || (!force && Date.now() - st.at < (st.err ? 60000 : 600000))) return;
  if (C.health && !C.health.zendesk) return;
  const kws = S.settings.keywords.split(',').map(x => norm(x).trim()).filter(Boolean), forms = C.forms.filter(f => kws.some(k => k === '*' || norm(f.name).includes(k)));
  if (!forms.length || !C.fields.length) return;   // se intenta otra vez cuando Zendesk termine de cargar
  st.busy = true; st.err = '';
  try {
    let page = 1, n = 0, more = false; const got = {}, users = {};
    while (page) {
      const r = await api(`/zd/month?month=${m}&page=${page}&forms=${forms.map(f => f.id).join(',')}`);
      (r.tickets || []).forEach(t => { got[String(t.id)] = t; n++; }); Object.assign(users, r.users || {});
      page = r.next || 0; more = r.more === true;
    }
    if (UI.zdm.m[m] !== st) return;   // cambió la sesión mientras se leía
    Object.assign(UI.zdm.t, got); Object.assign(C.users, users);
    Object.assign(st, { n, more });
    keepSolved();
    st.rec += await recoverHours(m);
    // Un cierre de fin de mes pudo detectarse días después: se confirma con el mes anterior.
    if (prev && closedRecords().some(t => !UI.zdm.t[t.id] && !(keptRow(t.id) || {}).solved && closedLater(t, m))) await zdMonthLoad(ymAdd(m, -1), force, false);
    checkHourPackAlerts();
  } catch (e) { st.err = e.status === 404 ? 'publica también el worker.js v6.7.2' : e.message; }
  st.at = Date.now(); st.busy = false; softRender();
}
/* Guarda la fecha de cierre real de Zendesk en la ficha, para que todos los equipos vean el mismo mes de cierre. */
function keepSolved() {
  if (!isAdmin()) return;
  let n = 0;
  for (const x of S.kpiItems || []) { const z = x.kind === '_ticket' && !S.tickets[x.ticketId] ? UI.zdm.t[x.ticketId] : null; if (z && z.solved_at && x.solved !== z.solved_at) { x.solved = z.solved_at; n++; } if (z && !x.cancel && zdCancelled({ id: x.ticketId, fields: z.custom_fields })) { x.cancel = true; n++; } }
  if (n) save(900, 'status');
}
/* Los tickets que se quitaron antes de esta versión no guardaron sus horas: se buscan en las versiones de Supabase. */
async function recoverHours(m) {
  if (!isAdmin() || !hasDb()) return 0;
  const ini = m + '-01', todo = closedRecords().filter(t => { const row = keptRow(t.id), end = dayOf(t.closedAt); return (row ? !row.rec : !!(S.gone || {})[t.id]) && (!end || end >= ini); }).slice(0, 150);
  let n = 0, touched = false;
  await pool(todo, 3, async t => {
    const items = (await api('/history?kind=T&id=' + encodeURIComponent(t.id))).items || [];
    const reps = items.filter(v => v && v.data && v.data.rep).sort((a, b) => new Date(b.at) - new Date(a.at)).map(v => v.data.rep), rep = reps.find(repHasHours) || reps[0];
    if (S.tickets[t.id]) return;   // se reabrió mientras se consultaba
    let row = keptRow(t.id); if (!row && !rep) return;
    row = row || newKeptRow(t); row.type = row.type || t.type; row.rec = 1; touched = true;
    if (rep) { row.rep = joinRep(row.rep, rep); if (repHasHours(rep)) n++; }
  });
  if (touched) save(900, 'status');
  return n;
}

/* ---------- usuarios: contraseña aleatoria ---------- */
function genPass(n = 20) {
  // Generación criptográfica con rechazo de bytes para evitar sesgo de módulo.
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const limit = Math.floor(256 / a.length) * a.length;
  let pass = '';
  while (pass.length < n) {
    const bytes = new Uint8Array(Math.max(32, (n - pass.length) * 2));
    crypto.getRandomValues(bytes);
    for (const value of bytes) {
      if (value >= limit) continue;
      pass += a[value % a.length];
      if (pass.length >= n) break;
    }
  }
  return pass;
}

/* =====================================================================
   VISTAS
   ===================================================================== */
const RAIL_KEY = 'pm_hub_rail_collapsed_v1';
const PORTFOLIO_KEY = 'pm_hub_portfolio_v1';
const PORTFOLIO = (() => {
  const p = loadJSON(PORTFOLIO_KEY, {});
  return {
    q: '',
    selected: [],
    viewMode: 'all',
    aiMode: 'selected',
    ...p,
    selected: Array.isArray(p.selected) ? p.selected : [],
  };
})();
function savePortfolio() {
  try { localStorage.setItem(PORTFOLIO_KEY, JSON.stringify(PORTFOLIO)); }
  catch (e) { console.warn('No se pudo guardar la vista de proyectos', e); }
}
const UI = {
  zdm: { m: {}, t: {} },   // cerrados del mes que informa Zendesk
  route: { v: 'home', id: 'all' }, back: null, from: {}, want: null, wait: false, navReady: false, tabs: [], tab: {}, tpl: {}, extra: {}, busy: {}, sync: '', err: '', bell: false,
  fAll: { types: [], q: '', status: '', client: '', owner: '', slack: '', attention: false },
  cal: { y: new Date().getFullYear(), m: new Date().getMonth(), types: [], hitos: true, tareas: true, rem: false, area: '', who: '' },
  st: { client: '', month: isoDay(new Date()).slice(0, 7), date: isoDay(new Date()), types: [], show: 'all', src: '' }, slackView: { q: '', selected: '', detail: null, loading: false, tab: 'channels', detailTab: 'activity', privacy: 'all' }, slackSearch: { q: '' }, globalGanttSource: 'all', globalGanttClient: '*', globalGanttScope: 'all', globalGanttTargetUser: '', clientStatusClient: '', gz: 1, nu: { user: '', pass: '' },
  loginMsg: '', loginForm: { url: '', user: '' },
  daily: { scope: 'all' }, pend: { owner: '', type: '', overdue: false }, tplEdit: null, forceMeta: false,
  ticketAcl: {}, clientMeetings: { client: '' }, myTickets: { q: '', loading: false, loaded: false },
  globalGanttMode: 'date', kpiTab: 'tickets', kpiPeriod: isoDay(new Date()).slice(0,7), kpiClient: '*',
  railCollapsed: innerWidth < 720 || !!loadJSON(RAIL_KEY, false),
  navScroll: Math.max(0, Number(loadJSON('pm_hub_nav_scroll_v1', 0)) || 0),
  aiPanelCollapsed: !!loadJSON('pm_ai_panel_collapsed_v1', false),
};

const homeRoute = () => canViewModule('home') ? 'home' : routeForModule((PM_MODULES.find(x => canViewModule(x.id)) || { id: 'inbox' }).id);
/* Vista desde la que se abrió un ticket: al cerrarlo se vuelve ahí, al mismo punto de la página. */
function navBack(id) {
  const r = UI.from[id] || UI.back, ok = r && r.v !== 'ticket' && (['home', 'myTickets'].includes(r.v) || canViewModule(moduleForRoute(r.v))); delete UI.from[id];
  UI.route = ok ? { v: r.v, id: r.id || 'all' } : { v: homeRoute(), id: 'all' }; navScrollTo(ok ? r.y : 0);
}
function navScrollTo(y, tb = 0) { UI.want = { y: y || 0, tb: tb || 0, until: Date.now() + 20000 }; }
['wheel', 'touchmove', 'mousedown', 'keydown'].forEach(e => document.addEventListener(e, () => { UI.want = null; }, { capture: true, passive: true }));
const closeRoute = id => { UI.tabs = UI.tabs.filter(x => x !== id); if (UI.route.v === 'ticket' && UI.route.id === id) navBack(id); else delete UI.from[id]; };
/* Al recargar la página se vuelve a la misma pantalla, con sus pestañas y filtros. Vive en esta pestaña del navegador y se borra al salir. */
const NAV_KEY = 'pm_nav_v1';
const NAV_UI = ['route', 'back', 'from', 'tabs', 'tab', 'fAll', 'cal', 'st', 'globalGanttSource', 'globalGanttClient', 'globalGanttScope', 'globalGanttTargetUser', 'globalGanttMode', 'ganttHitos', 'gz', 'clientStatusClient', 'clientMeetings', 'daily', 'pend', 'owed', 'kpiTab', 'kpiPeriod', 'kpiClient', 'kpiHito', 'intakeSearch', 'moreFilters', 'navMore', 'slackSearch'];
const NAV_KF = ['from', 'to', 'client', 'type', 'area', 'assignee', 'group'], NAV_MT = ['q', 'origin', 'status', 'client'];
const pickOf = (o, ks) => Object.fromEntries(ks.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
function navSave() {
  if (!UI.navReady || !session()) return;
  const y = UI.want ? UI.want.y : $('.view') ? $('.view').scrollTop : 0, tb = UI.want ? UI.want.tb : $('.tk-body') ? $('.tk-body').scrollTop : 0;
  try { sessionStorage.setItem(NAV_KEY, JSON.stringify({ u: session().user, y, tb, ui: pickOf(UI, NAV_UI), kf: pickOf(UI.kf, NAV_KF), mt: pickOf(UI.myTickets, NAV_MT), inbox: { f: UI.inbox.f, id: UI.inbox.id }, slack: UI.slackView.selected || '', slackQ: UI.slackView.q || '' })); } catch { }
}
function navRestore() {
  let n = null; try { n = JSON.parse(sessionStorage.getItem(NAV_KEY)); } catch { }
  if (!n || !n.ui || !n.ui.route || !session() || n.u !== session().user) return null;
  const plain = x => x && typeof x === 'object' && !Array.isArray(x);
  for (const k of NAV_UI) if (n.ui[k] !== undefined) UI[k] = plain(UI[k]) && !['route', 'back', 'from', 'tab'].includes(k) ? { ...UI[k], ...n.ui[k] } : n.ui[k];
  Object.assign(UI.kf, n.kf); Object.assign(UI.myTickets, n.mt); Object.assign(UI.inbox.f, (n.inbox || {}).f); UI.slackView.q = n.slackQ || '';
  UI.wait = true;   // los tickets pueden llegar después: mientras tanto no se cambia de pantalla
  navScrollTo(n.y, n.tb); return n;
}
/* Lo que cada pantalla carga al abrirse, después de recuperar los datos. */
async function navResume(n) {
  UI.wait = false; if (!n) return;
  UI.tabs = UI.tabs.filter(id => S.tickets[id]); const v = UI.route.v;
  if (v === 'ticket' && !S.tickets[UI.route.id]) navBack(UI.route.id);
  else if (v === 'slack' && n.slack && !UI.slackView.selected && C.channels.some(c => String(c.id) === String(n.slack))) await ACT.slackChannelOpen({ id: n.slack });
  else if (v === 'inbox' && n.inbox && n.inbox.id && !UI.inbox.id) await ACT.inOpen({ id: n.inbox.id });
  render();
}
function go(v, id) {
  if (!isAdmin() && v === 'tickets') { UI.route = { v: 'myTickets', id: 'all' }; UI.bell = false; render(); return; }
  if (!isAdmin() && v === 'slack') { UI.route = { v: 'myTickets', id: 'all' }; UI.bell = false; render(); return toast('Los canales Slack se administran únicamente desde la cuenta administradora. Tus requerimientos están en Mis tickets.'); }
  if (v === 'ticket' && !canOpenTicket(id)) { toast('Este ticket no está disponible: debes pertenecer a su canal de Slack.', 'err'); return; }
  if (!canViewModule(moduleForRoute(v)) && !(v === 'ticket' && canOpenTicket(id))) {
    toast(`No tienes acceso al módulo ${moduleLabel(moduleForRoute(v))}.`, 'err');
    return;
  }
  const y = $('.view') ? $('.view').scrollTop : 0;
  if (UI.route.v !== 'ticket') UI.back = { ...UI.route, y };
  if (v === 'ticket') UI.from[id] = UI.route.v !== 'ticket' ? UI.back : UI.route.id === id ? UI.from[id] : UI.from[UI.route.id] || UI.back;
  UI.route = { v, id }; UI.bell = false;
  if (v === 'settings' || ['team','teamActivity','teamAudit'].includes(v)) { loadMe(); if (adminMode()) loadUsers(); if (v === 'teamAudit') UI.audit = null; if (v === 'settings') { UI.aiStat = null; loadHealth(); } }
  if (v === 'inbox') { UI.inbox.id = 0; UI.inbox.cur = null; UI.inbox.list = null; }
  if (v === 'slack' || v === 'slackSearch') { UI.slackView.tab = 'channels'; UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.loading = false; UI.slackErr = ''; }
  if (v === 'ticket' && !UI.tabs.includes(id)) UI.tabs.push(id);
  if (v === 'slackSearch') crOpen();
  render();
}
let pendingRender = false;
function softRender() {
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('#app').contains(a)) { pendingRender = true; return; }
  if ($('#modal').innerHTML) { pendingRender = true; return; }
  render();
}
function loginHTML() {
  const f = UI.loginForm, url = DEFAULT_WORKER_URL || f.url || S.settings.workerUrl || '', srv = /Supabase|SUPABASE|servidor|Worker|base/.test(UI.loginMsg || '');
  return `<div class="login-wrap"><div class="login card"><div class="logo-l">PM</div><h1>PM Hub</h1><p class="muted" style="margin:0 0 6px">Entra con tu usuario y contraseña.</p>
    ${UI.loginMsg ? `<div class="login-err" role="alert">${srv ? '<b>Tu contraseña no es el problema: falla el servidor.</b><br>' : ''}${esc(UI.loginMsg)}</div>` : ''}
    <label class="lb" for="lg_user">Usuario</label><input type="text" id="lg_user" autocomplete="username" autocapitalize="none" value="${esc(f.user)}">
    <label class="lb" for="lg_pass">Contraseña</label><div class="pass-box"><input type="password" id="lg_pass" autocomplete="current-password"><button type="button" data-act="passShow">Mostrar</button></div>
    <label class="row" style="margin-top:12px"><input type="checkbox" id="lg_rem"> No pedir la contraseña por 7 días en este equipo</label>
    ${url ? '' : '<div class="login-err" style="margin-top:10px">Falta la dirección del Worker en config.js.</div>'}
    <button class="btn pri" id="lg_btn" style="width:100%;justify-content:center;margin-top:16px" data-act="doLogin">Entrar</button><div class="muted sm" style="margin-top:14px;text-align:center">¿Olvidaste tu contraseña? Pide una nueva a quien administra PM Hub.<br>${VERSION}</div></div></div>`;
}
function render() {
  pendingRender = false;
  if (!session() || !(DEFAULT_WORKER_URL || S.settings.workerUrl)) { $('#app').innerHTML = loginHTML(); return; }
  // La misma pantalla conserva su posición, también dentro del Gantt y de las tablas; otra pantalla empieza arriba.
  const at = `${UI.route.v}|${UI.route.id}`, stay = render.at === at, tab = UI.route.v === 'ticket' ? UI.tab[UI.route.id] || 'seg' : UI.route.v === 'kpis' ? UI.kpiTab : '', same = stay && render.tab === tab, w = UI.want; render.at = at; render.tab = tab;
  const sc = w ? w.y : stay && $('.view') ? $('.view').scrollTop : 0;
  const tb = w ? w.tb : same && $('.tk-body') ? $('.tk-body').scrollTop : 0;
  const INNER = '.gantt,.table-scroll,.tk-left,.tk-right', inner = same ? $$(INNER).map(x => [x.className, x.scrollLeft, x.scrollTop, x.dataset.done]) : [];
  const navScroll = $('.nav-scroll') ? $('.nav-scroll').scrollTop : (UI.navScroll || 0);
  if (C.me && C.me.mustChange) { $('#app').innerHTML = `<div class="login-wrap"><div class="login card">${passwordHTML(true)}</div></div>`; return; }
  $('#app').innerHTML = railHTML() + `<div class="main">${tabsHTML()}<div class="view">${viewHTML()}</div></div>` + (UI.bell ? bellHTML() : '');
  const v = $('.view'); if (v) v.scrollTop = sc;
  const b = $('.tk-body'); if (b) b.scrollTop = tb;
  const nav = $('.nav-scroll'); if (nav) { nav.scrollTop = navScroll; UI.navScroll = navScroll; }
  if (inner.length) { const now = $$(INNER); if (now.length === inner.length) now.forEach((x, i) => { const [c, l, t, d] = inner[i]; if (x.className !== c) return; x.scrollLeft = l; x.scrollTop = t; if (d) x.dataset.done = d; }); }
  if (w && ((v && Math.abs(v.scrollTop - w.y) < 2 && (!b || Math.abs(b.scrollTop - w.tb) < 2) && !UI.wait) || Date.now() > w.until)) UI.want = null;
  navSave();
  const g = $('.gantt'); if (g && g.dataset.today && !g.dataset.done) { g.dataset.done = 1; g.scrollLeft = Math.max(0, +g.dataset.today - 420); }
  updateBell();
}

/* ---------- marco: rail + pestañas ---------- */
function railHTML() {
  const r = UI.route.v;
  const nav = [
    { v: 'home', icon: 'home', label: 'Inicio' },
    { v: 'dash', icon: 'layout', label: 'Proyectos y tickets' },
    ...(isAdmin() ? [] : [{ v: 'myTickets', icon: 'file', label: 'Mis tickets' }]),
    { v: 'inbox', icon: 'mail', label: isClient() ? 'Mis solicitudes' : 'Mesa de ayuda' },
    { v: 'owed', icon: 'alert', label: 'Por resolver' },
    { v: 'gantt', icon: 'chart', label: isAdmin() ? 'Gantt general' : 'Mi Gantt' },
    { v: 'cal', icon: 'cal', label: 'Calendario' },
    { v: 'kpis', icon: 'chart', label: 'KPIs' },
    { v: 'status', icon: 'file', label: 'Horas por cliente' },
    { v: 'clientStatus', icon: 'eye', label: 'Portal del cliente', group: isClient() ? '' : 'Clientes' },
    { v: 'meetings', icon: 'mic', label: 'Reuniones de clientes', group: 'Clientes' },
    { v: 'intake', icon: 'spark', label: 'Evaluación de requerimientos', group: 'Clientes' },
    ...(isAdmin() ? [{ v: 'myTickets', icon: 'file', label: 'Mis tickets', group: 'Seguimiento' }] : []),
    { v: 'daily', icon: 'table', label: 'Resumen del día', group: 'Seguimiento' },
    { v: 'pending', icon: 'check', label: 'Pendientes', group: 'Seguimiento' },
    { v: 'ganttUser', icon: 'user', label: 'Gantt por usuario', group: 'Seguimiento' },
    { v: 'tickets', icon: 'file', label: 'Tickets por cliente', group: 'Seguimiento' },
    { v: 'slackSearch', icon: 'search', label: isAdmin() ? 'Todos los canales' : 'Canales de Slack', group: isAdmin() ? 'Slack' : '', n: isAdmin() ? crPending().length : 0 },
    { v: 'slack', icon: 'hash', label: 'Tickets solo en Slack', group: 'Slack' },
    { v: 'templates', icon: 'file', label: 'Plantillas', group: 'Recursos' },
    { v: 'archive', icon: 'archive', label: 'Archivo', group: 'Recursos' },
    { v: 'team', icon: 'users', label: 'Equipo y accesos', group: 'Administración' },
    { v: 'teamActivity', icon: 'clock', label: 'Actividad del equipo', group: 'Administración' },
    { v: 'teamAudit', icon: 'shield', label: 'Auditoría', group: 'Administración' },
  ].filter(x => (isAdmin() || !['slack','tickets','ganttUser'].includes(x.v)) && canViewModule(moduleForRoute(x.v)));
  const link = x => `<button class="nav-link ${r === x.v ? 'on' : ''}" data-act="nav" data-v="${x.v}" title="${x.label}" ${r === x.v ? 'aria-current="page"' : ''}>${ic(x.icon, 18)}<span>${x.label}</span>${x.n ? `<b class="nav-n">${x.n}</b>` : ''}</button>`;
  const more = nav.filter(x => x.group), inMore = more.some(x => x.v === r), openMore = UI.navMore || inMore;
  let last = '';
  const links = nav.filter(x => !x.group).map(link).join('') + (more.length ? `<button class="nav-link nav-more" data-act="navMore" aria-expanded="${openMore}" title="Más herramientas">${ic('chev', 18)}<span>Más herramientas</span>${!openMore && more.some(x => x.n) ? `<b class="nav-n">${more.reduce((n, x) => n + (x.n || 0), 0)}</b>` : ''}</button>${openMore ? more.map(x => { const g = x.group !== last ? `<div class="nav-group">${x.group}</div>` : ''; last = x.group; return g + link(x); }).join('') : ''}` : '');
  const settings = canViewModule('settings') ? `<button class="nav-link compact ${r === 'settings' ? 'on' : ''}" data-act="nav" data-v="settings" title="Ajustes">${ic('settings', 18)}<span>Ajustes</span></button>` : '';
  return `<nav class="rail ${UI.railCollapsed ? 'collapsed' : ''}">
    <div class="brand-row"><div class="logo">PM</div><div class="brand-copy"><b>PM Hub</b><small>Gestión de proyectos</small></div><button class="rail-toggle" data-act="toggleRail" title="${UI.railCollapsed ? 'Expandir menú' : 'Ocultar menú'}" aria-label="${UI.railCollapsed ? 'Expandir menú' : 'Ocultar menú'}">${ic('chev', 15)}</button></div>
    <div class="nav-scroll">${links}</div>
    <div class="rail-bottom">
      <button class="profile-link" data-act="nav" data-v="${canViewModule('settings') ? 'settings' : (nav[0] ? nav[0].v : 'dash')}" title="${esc(prettyUser(meName()))} · ${esc(roleName())}">
        <span class="avatar ${role()}">${esc(inits(prettyUser(meName())))}</span>
        <span class="profile-copy"><b>${esc(prettyUser(meName()))}</b><small>${esc(roleName())}</small></span>
      </button>
      <div class="rail-actions">
        <button class="nav-link compact" data-act="bell" title="Notificaciones">${ic('bell', 18)}<span>Notificaciones</span><span class="dot" id="bellCount" style="display:none">0</span></button>
        ${settings}
        ${isOwner() ? '' : `<button class="nav-link compact" data-act="pwOpen" title="Cambiar contraseña">${ic('shield', 18)}<span>Cambiar contraseña</span></button>`}
        <button class="nav-link compact" data-act="logout" title="Cerrar sesión">${ic('logout', 18)}<span>Cerrar sesión</span></button>
      </div>
    </div>
  </nav>`;
}
function syncHTML() {
  return UI.err ? `<span class="err" title="${esc(UI.err)}">${esc(UI.err)}</span>` : UI.sync ? `<span>${esc(UI.sync)}</span>` : S.lastSync ? `<span>Actualizado ${ago(S.lastSync)}</span>` : '';
}
function tabsHTML() {
  const hr = homeRoute();
  const home = `<div class="tab ${UI.route.v !== 'ticket' ? 'on' : ''}" data-act="${UI.route.v === 'ticket' ? 'backView' : 'nav'}" data-v="${hr}">${ic('home', 14)}<span class="t">${UI.route.v === 'ticket' ? 'Volver' : 'Inicio'}</span></div>`;
  const tks = UI.tabs.map(id => {
    const t = S.tickets[id]; if (!t) return '';
    return `<div class="tab ${UI.route.v === 'ticket' && UI.route.id === id ? 'on' : ''}" data-act="openTicket" data-id="${esc(id)}"><span class="t">${isSlackOnlyRecord(t) ? esc(t.subject || ('#' + (t.slackName || 'Slack'))) : esc(t.subject) + ' #' + esc(id)}</span><span class="x" data-act="closeTab" data-id="${esc(id)}">${ic('x', 12)}</span></div>`;
  }).join('');
  const slackTab = isAdmin() && UI.slackView && UI.slackView.detail && UI.slackView.detail.channel
    ? `<div class="tab ${['slack','slackSearch'].includes(UI.route.v) ? 'on' : ''}" data-act="slackChannelFocus"><span class="t">${ic('hash',12)} #${esc(UI.slackView.detail.channel.name)}</span><span class="x" data-act="slackChannelClose">${ic('x',12)}</span></div>`
    : '';
  return `<div class="tabs">${home}${tks}${slackTab}<div class="grow"></div><div class="sync">${modePill()}<span class="me" title="${esc(SH.err ? 'Sin sincronizar con el equipo: ' + SH.err : SH.last ? 'Sincronizado con el equipo ' + ago(SH.last) : 'Sesión')}"><span id="saveMsg">${saveLabel()}</span>${C.health && C.health.kv ? `<i class="sdot ${SH.err ? 'bad' : ''}"></i>` : ''}</span><span id="syncMsg">${syncHTML()}</span><button data-act="refresh" title="Actualizar ahora">${ic('refresh', 14)}<span>Actualizar</span></button></div></div>`;
}
function bellHTML() {
  const items = S.notifications.slice(0, 40).map(a => `<div class="al ${a.read ? '' : 'un'}" data-act="alertGo" data-id="${a.tid}" data-aid="${a.id}"><div>${ic(['vence','hours'].includes(a.kind) ? 'clock' : a.kind === 'avance' ? 'refresh' : a.kind === 'cal' ? 'cal' : 'bell', 16)}</div><div><div>${esc(a.text)}</div><div class="muted sm">${ago(a.ts)}</div></div></div>`).join('');
  return `<div class="bellmenu"><div class="row sp" style="padding:10px 12px;border-bottom:1px solid var(--line)"><b>Notificaciones</b><button class="btn sm" data-act="alertsRead">Marcar leídas</button></div>${items || '<div class="empty">Sin notificaciones</div>'}</div>`;
}
function viewHTML() {
  if (UI.wait && UI.route.v === 'ticket' && !S.tickets[UI.route.id]) return '<div class="empty">Abriendo el ticket…</div>';
  const mod = moduleForRoute();
  if (!canViewModule(mod) && !(UI.route.v === 'ticket' && canOpenTicket(UI.route.id))) return `<div class="page access-denied"><div class="access-icon">${ic('alert', 28)}</div><h1>Acceso restringido</h1><p class="lead">Tu perfil no tiene permiso para abrir ${esc(moduleLabel(mod))}. Solicita este módulo al administrador.</p></div>`;
  if (!configured() && UI.route.v !== 'settings') return `<div class="page"><h1>Bienvenido</h1><p class="lead">Conecta primero el Worker (Zendesk, Slack e IA). Toma 10 minutos y es gratis.</p><button class="btn pri" data-act="nav" data-v="settings">Ir a Ajustes</button></div>`;
  const ro = canEdit() || ['home', 'myTickets'].includes(mod) ? '' : `<div class="ro-banner">Modo consulta en ${esc(moduleLabel(mod))}: puedes revisar, filtrar y copiar, pero no modificar este módulo.</div>`;
  const noAi = '';
  const rs = restricted() ? `<div class="ro-banner info">Acceso limitado a: <b>${esc(myClients().join(', '))}</b>. Solo ves los datos de tus clientes asignados y los tickets donde estás involucrado por Slack o asignación manual.</div>` : '';
  return ro + noAi + rs + viewBody();
}
function portfolioProjects() {
  const grouped = new Map();
  const list = filterTickets({}).filter(t => String(t.client || '').trim());
  for (const t of list) {
    const name = String(t.client || '').trim();
    const key = cmp(name);
    if (!grouped.has(key)) grouped.set(key, { name, tickets: [], lastZendesk: 0, lastSlack: 0, lastActivity: 0 });
    const p = grouped.get(key);
    p.tickets.push(t);
    const zd = new Date(t.updatedAt || t.createdAt || 0).getTime() || 0;
    const sl = (parseFloat(t.lastSlackTs || '0') || 0) * 1000;
    p.lastZendesk = Math.max(p.lastZendesk, zd);
    p.lastSlack = Math.max(p.lastSlack, sl);
    p.lastActivity = Math.max(p.lastActivity, zd, sl);
  }
  return [...grouped.values()].map(p => {
    p.tickets.sort((a, b) => (new Date(b.updatedAt || b.createdAt || 0).getTime() || 0) - (new Date(a.updatedAt || a.createdAt || 0).getTime() || 0));
    p.open = p.tickets.filter(zdOpen).length;
    p.closed = p.tickets.length - p.open;
    p.slackLinked = p.tickets.filter(t => !!t.slackId).length;
    p.pendingAI = p.tickets.filter(t => !t.zdClosed && needsAI(t)).length;
    p.recent = p.tickets.slice(0, 3);
    return p;
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
function portfolioIsSelected(project) {
  return PORTFOLIO.selected.some(x => cmp(x) === cmp(project.name));
}
function portfolioAIProjects(projects = portfolioProjects()) {
  if (PORTFOLIO.aiMode === 'off') return [];
  if (PORTFOLIO.aiMode === 'all') return projects;
  return projects.filter(portfolioIsSelected);
}
function portfolioScopeLabel(projects) {
  if (PORTFOLIO.aiMode === 'all') return 'Todos los proyectos sincronizados';
  if (PORTFOLIO.aiMode === 'off') return 'IA desactivada en esta vista';
  return `Proyectos seleccionados (${projects.length})`;
}
function portfolioView() {
  const all = portfolioProjects();
  const q = norm(PORTFOLIO.q || '');
  const selectedCount = all.filter(portfolioIsSelected).length;
  let visible = all.filter(p => !q || norm(p.name).includes(q));
  if (PORTFOLIO.viewMode === 'selected') visible = visible.filter(portfolioIsSelected);
  const aiProjects = portfolioAIProjects(all);
  const aiTickets = aiProjects.flatMap(p => p.tickets);
  const allTickets = filterTickets({});
  const unassigned = allTickets.filter(t => !String(t.client || '').trim()).length;
  const open = allTickets.filter(zdOpen).length;
  const slackLinked = allTickets.filter(t => !!t.slackId).length;
  const pending = allTickets.filter(t => !t.zdClosed && needsAI(t)).length;
  const aiEnabled = isAdmin() && PORTFOLIO.aiMode !== 'off' && aiProjects.length > 0;
  const zSync = S.lastSync ? `hace ${esc(ago(S.lastSync))}` : 'Aún no sincronizado';
  const sSync = C.lastSlackSync ? `hace ${esc(ago(C.lastSlackSync))}` : 'Aún no sincronizado';
  const cards = visible.map(p => {
    const chosen = portfolioIsSelected(p);
    const lastZD = p.lastZendesk ? ago(p.lastZendesk) : 'sin actividad';
    const lastSL = p.lastSlack ? ago(p.lastSlack) : 'sin mensajes registrados';
    return `<article class="portfolio-project card">
      <div class="portfolio-project-top">
        <label class="portfolio-project-select"><input type="checkbox" data-ch="portfolioToggleProject" data-client="${esc(p.name)}" ${chosen ? 'checked' : ''}><span><b>${esc(p.name)}</b><small>${p.tickets.length} ticket(s) sincronizado(s)</small></span></label>
        <span class="pill ${p.pendingAI ? 'p-cliente' : 'p-green'}">${p.pendingAI ? `${p.pendingAI} por analizar` : 'Al día'}</span>
      </div>
      <div class="portfolio-metrics">
        <div><b>${p.open}</b><small>Abiertos</small></div>
        <div><b>${p.closed}</b><small>Cerrados</small></div>
        <div><b>${p.slackLinked}</b><small>Con Slack</small></div>
        <div><b>${p.pendingAI}</b><small>Novedades IA</small></div>
      </div>
      <div class="portfolio-sync-details"><span><b>Zendesk:</b> ${esc(lastZD)}</span><span><b>Slack:</b> ${esc(lastSL)}</span></div>
      <div class="portfolio-recent"><b>Últimos tickets</b>${p.recent.map(t => `<button class="portfolio-ticket" data-act="openTicket" data-id="${esc(t.id)}"><span>${esc(tRef(t))}</span> ${esc(trunc(t.subject, 64))}</button>`).join('')}</div>
      <div class="row sp"><span class="muted sm">Última actividad: ${p.lastActivity ? esc(ago(p.lastActivity)) : 'sin actividad'}</span><button class="btn sm" data-act="portfolioOpenProject" data-client="${esc(p.name)}">Ver tickets</button></div>
    </article>`;
  }).join('');
  return `<div class="page wide-page portfolio-page">
    <div class="section-head"><div><h1>Proyectos y sincronización</h1><p class="lead">Vista consolidada de los proyectos identificados por cliente en Zendesk. Revisa la actividad, los canales de Slack y decide qué proyectos quieres consultar o analizar.</p></div><button class="btn" data-act="refresh">${ic('refresh', 14)} Actualizar sincronización</button></div>
    <div class="portfolio-syncbar card">
      <div><span class="portfolio-sync-label">Zendesk</span><b>${zSync}</b></div>
      <div><span class="portfolio-sync-label">Slack</span><b>${sSync}</b></div>
      <div><span class="portfolio-sync-label">Última sincronización general</span><b>${S.lastSync ? esc(fmtTS(S.lastSync)) : 'Pendiente'}</b></div>
      <span class="pill ${C.health && C.health.zendesk ? 'p-green' : 'p-grey'}">${C.health && C.health.zendesk ? 'Zendesk conectado' : 'Zendesk por verificar'}</span>
      <span class="pill ${C.health && C.health.slack ? 'p-green' : 'p-grey'}">${C.health && C.health.slack ? 'Slack conectado' : 'Slack por verificar'}</span>
    </div>
    <div class="portfolio-kpis">
      <div class="portfolio-kpi card"><b>${all.length}</b><span>Proyectos / clientes</span></div>
      <div class="portfolio-kpi card"><b>${allTickets.length}</b><span>Tickets sincronizados</span></div>
      <div class="portfolio-kpi card"><b>${open}</b><span>Tickets abiertos</span></div>
      <div class="portfolio-kpi card"><b>${slackLinked}</b><span>Tickets vinculados a Slack</span></div>
      <div class="portfolio-kpi card"><b>${pending}</b><span>Con novedades para IA</span></div>
    </div>
    <section class="portfolio-controls card">
      <div class="row sp wrap"><div><h2>Selecciona los proyectos</h2><p class="muted sm">Marca uno, varios o todos. La selección se guarda en este navegador.</p></div><div class="row wrap"><button class="btn sm" data-act="portfolioSelectAll">Seleccionar todos</button><button class="btn sm" data-act="portfolioClearSelection">Limpiar selección</button></div></div>
      <div class="portfolio-filter-row"><input type="text" data-ch="portfolioSearch" value="${esc(PORTFOLIO.q || '')}" placeholder="Buscar proyecto o cliente…"><select data-ch="portfolioViewMode"><option value="all" ${PORTFOLIO.viewMode === 'all' ? 'selected' : ''}>Mostrar todos</option><option value="selected" ${PORTFOLIO.viewMode === 'selected' ? 'selected' : ''}>Mostrar solo seleccionados (${selectedCount})</option></select><span class="muted sm">${selectedCount} seleccionado(s) de ${all.length}</span></div>
    </section>
    ${isAdmin() ? `<section class="portfolio-ai card">
      <div class="row sp wrap"><div><h2>${ic('spark', 17)} Alcance de la asistencia de IA</h2><p class="muted sm">Elige en qué proyectos podrá trabajar la IA cuando tú inicies un análisis. No se ejecuta nada en segundo plano.</p></div><span class="pill p-inference">Solo administrador</span></div>
      <div class="portfolio-ai-options">
        <label><input type="radio" name="portfolioAiMode" data-ch="portfolioAiMode" value="all" ${PORTFOLIO.aiMode === 'all' ? 'checked' : ''}><span><b>Todos los proyectos</b><small>La IA podrá analizar cualquier proyecto sincronizado.</small></span></label>
        <label><input type="radio" name="portfolioAiMode" data-ch="portfolioAiMode" value="selected" ${PORTFOLIO.aiMode === 'selected' ? 'checked' : ''}><span><b>Solo los seleccionados</b><small>La IA se limitará a los proyectos que marques arriba.</small></span></label>
        <label><input type="radio" name="portfolioAiMode" data-ch="portfolioAiMode" value="off" ${PORTFOLIO.aiMode === 'off' ? 'checked' : ''}><span><b>No usar IA en esta vista</b><small>No se prepararán análisis desde esta sección.</small></span></label>
      </div>
      <div class="row sp wrap portfolio-ai-footer"><span class="muted sm">Alcance actual: <b>${esc(portfolioScopeLabel(aiProjects))}</b> · ${aiTickets.filter(t => !t.zdClosed).length} ticket(s) abiertos incluidos.</span><button class="btn pri" data-act="portfolioAI" ${aiEnabled ? '' : 'disabled'}>${ic('spark', 14)} Preparar análisis con IA</button></div>
    </section>` : `<div class="notice-manual-ai">La configuración y ejecución de análisis con IA son exclusivas del administrador principal. Puedes consultar y filtrar los proyectos a los que tienes acceso.</div>`}
    <div class="row sp wrap" style="margin:18px 0 10px"><h2>Proyectos sincronizados</h2><span class="muted sm">${visible.length} mostrado(s) · ${unassigned} ticket(s) sin cliente identificado</span></div>
    ${visible.length ? `<div class="portfolio-project-grid">${cards}</div>` : `<div class="empty card">${all.length ? 'No hay proyectos que coincidan con los filtros. Prueba con «Mostrar todos» o cambia la búsqueda.' : 'Todavía no hay proyectos sincronizados. Pulsa «Actualizar sincronización» para consultar Zendesk.'}</div>`}
  </div>`;
}

function ticketsView() {
  const list = filterTickets(UI.fAll || {}, true);
  const keys = ['tipo','num','asunto','cliente','estado','siguiente','vence','entrega','flags'];
  const cols = PCOLS.filter(c => keys.includes(c[0]));
  return `<div class="page"><div class="section-head"><div><h1>Tickets</h1><p class="lead">Consulta los tickets de los clientes a los que tienes acceso.</p></div><button class="btn" data-act="refresh">${ic('refresh', 14)} Actualizar</button></div>
    <div class="fbar" style="margin-bottom:16px"><input type="text" data-ch="dfilter" data-k="q" placeholder="Buscar por número, asunto o cliente…" value="${esc(UI.fAll.q || '')}" style="max-width:360px">${filtersActive(UI.fAll) ? `<button class="btn sm" data-act="dfClear">${ic('x', 12)} Limpiar</button>` : ''}<span class="muted sm">${list.length} ticket(s)</span></div>
    ${list.length ? `<div class="table-scroll"><table class="tb"><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${list.map(t => `<tr class="click" data-act="openTicket" data-id="${t.id}">${cols.map(c => `<td class="${c[3] || ''}" ${c[4] ? `style="${c[4]}"` : ''}>${c[2](t)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="empty">${Object.keys(S.tickets).length ? 'No hay tickets que coincidan con tu búsqueda.' : 'Aún no hay tickets. Pulsa «Actualizar» para traerlos de Zendesk.'}</div>`}
  </div>`;
}

function globalGanttItems() {
  const records = [...Object.values(S.tickets || {}).filter(t => !slackDone(t)), ...(S.statusManual || [])];
  const out = [];
  records.forEach(t => {
    ticketItems(t, true).forEach((item, index) => {
      out.push({
        ...item,
        globalKey: `${String(t.id)}::${String(item.id)}`,
        ticketId: t.manualStatus ? '' : String(t.id),
        recordId: String(t.id),
        client: String(t.client || ''),
        project: String(t.subject || (t.manualStatus ? 'Requerimiento manual' : `Ticket ${esc(tRef(t))}`)),
        sourceLabel: t.manualStatus ? 'Horas por cliente' : item.src === 'zendesk' ? 'Zendesk' : item.src === 'paso' ? 'Seguimiento' : item.src === 'plan' ? 'Plan del ticket' : item.src === 'manual' ? 'Fecha de cierre' : 'Ticket',
        order: Number(item.order || index + 1)
      });
    });
  });
  (S.globalPlan || []).forEach((p, index) => {
    const ch = C.channels.find(c => String(c.id) === String(p.channelId || ''));
    out.push({
      ...p, id: String(p.id), globalKey: `global::${p.id}`, src: p.source || 'manual',
      kind: p.kindSet ? p.kind || 'tarea' : hitoKind(p.title || p.text, p.kind || 'tarea'), title: p.title || p.text || 'Actividad',
      start: p.start || '', end: p.end || '', area: p.area || 'Proyectos',
      who: p.who || 'Por asignar', done: !!p.done, status: p.status || '',
      doneAt: p.doneAt || 0, client: p.client || '', project: p.project || 'Actividad general',
      ticketId: p.ticketId || '', channelId: p.channelId || '',
      sourceLabel: p.source === 'slack' ? `Slack · #${ch ? ch.name : (p.channelName || 'canal')}` : p.source === 'zendesk' ? `Zendesk · #${p.ticketId}` : p.source === 'status' ? 'Horas por cliente' : p.source === 'meeting' ? 'Reunión' : p.source === 'template' ? 'Plantilla Gantt' : 'Manual / PM Hub',
      order: Number(p.order || index + 1), updatedBy: p.updatedBy || '', updatedAt: p.updatedAt || 0, global: true
    });
  });
  return out;
}

function globalPlanTemplateModal() {
  if(!isAdmin())return toast('Solo el administrador puede aplicar la plantilla global.', 'err');
  if(!S.planTemplate) S.planTemplate=defaultPlanTemplate();
  const clients=clientOptions().filter(Boolean);
  openModal(`<div class="row sp"><div><h2>Aplicar plantilla al Gantt general</h2><p class="muted sm">${esc(S.planTemplate.name||'Proyecto estándar')} · ${S.planTemplate.items.length} fases editables</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Cliente *<input id="gpt_client" list="gpt_clients" placeholder="Nombre del cliente" required><datalist id="gpt_clients">${clients.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label>
    <label class="lb">Proyecto *<input id="gpt_project" placeholder="Nombre del proyecto" required></label>
    <label class="lb">Cuenta PM Hub responsable del seguimiento <span class="muted sm">(opcional; permite que esas fases aparezcan en «Mi Gantt» de esa persona)</span><select id="gpt_assigned_user"><option value="">Sin asignar a una cuenta PM Hub</option>${[...(C.me&&C.me.users||[]),...(UI.um.users||[])].filter((u,i,a)=>u&&u.user&&u.active!==false&&a.findIndex(x=>x.user===u.user)===i).map(u=>`<option value="${esc(u.user)}">${esc(u.displayName||prettyUser(u.user))}</option>`).join('')}</select></label>
    <div class="notice-manual-ai">Se agregarán las fases de la plantilla al Gantt general como actividades PM Hub independientes. No se crearán tickets en Zendesk ni se modificarán actividades existentes.</div>
    <div class="row sp"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="globalPlanTemplateConfirm">Aplicar ${S.planTemplate.items.length} fases</button></div>`);
}

function ganttUserRecord(userName = meName()) {
  const all = [...(UI.um.users || []), ...((C.me && C.me.users) || [])];
  return all.find(u => norm(u.user) === norm(userName)) || (C.me && norm(C.me.user) === norm(userName) ? C.me : null) || {};
}
function ganttAssignedTo(item, userName = meName()) {
  const u = ganttUserRecord(userName);
  const email = String(u.email || '').trim().toLowerCase();
  const identityValues = [
    userName, prettyUser(userName), u.displayName, u.name, u.fullName, u.username,
    email, email ? email.split('@')[0] : '', u.slackUserId
  ].filter(Boolean);
  const aliases = new Set(identityValues.map(cmp).filter(Boolean));
  const tokens = [...new Set(identityValues.flatMap(x => norm(x).split(/[^a-z0-9]+/).filter(t => t.length > 1)))];
  const assigned = [
    item.assignedUser, item.assignedTo, item.assigneeUser, item.assignedEmail, item.assignedSlackUserId,
    item.assignedAccount, item.assignedPMHubUser, item.pmHubUser, item.assignedToName,
    item.who, item.assignee, item.assigneeName, item.owner, item.ownerUser,
    item.responsible, item.responsibleUser, item.encargado
  ].filter(Boolean);
  return assigned.some(value => {
    const raw = String(value || '').trim();
    if (!raw) return false;
    if (aliases.has(cmp(raw))) return true;
    const assignedTokens = new Set(norm(raw).split(/[^a-z0-9]+/).filter(t => t.length > 1));
    const matched = tokens.filter(t => assignedTokens.has(t)).length;
    return tokens.length >= 2 && matched >= 2;
  });
}
function globalGanttUserView() {
  return globalGanttView('user', meName());
}
function globalGanttView(scope = 'all', targetUser = '') {
  const outName = String(targetUser).startsWith('name:') ? targetUser.slice(5) : '';
  const allRaw = globalGanttItems().filter(x => scope !== 'user' || (outName ? ganttWho(x).split(/\s*[,;/]\s*|\s+y\s+/).some(n => cmp(n) === cmp(outName)) : ganttAssignedTo(x, targetUser)));
  const mode = UI.globalGanttMode || 'date';
  const srcFilter = UI.globalGanttSource || 'all';
  const clientFilter = UI.globalGanttClient || '*';
  const all = allRaw.filter(x => (srcFilter==='all' || (srcFilter==='reunión' ? (x.sourceLabel||'').toLowerCase().includes('reunión') : (x.sourceLabel||'').toLowerCase().includes(srcFilter))) && (clientFilter==='*' || cmp(x.client)===cmp(clientFilter)));
  const sorted = all.slice().sort((a,b)=>mode==='manual'?(Number(a.order||999999)-Number(b.order||999999)):String(a.start||'9999').localeCompare(String(b.start||'9999'))||String(a.end||'9999').localeCompare(String(b.end||'9999')));
  const scheduled = sorted.filter(x=>x.start && x.end);
  const unscheduled = sorted.length - scheduled.length;
  const ganttUsers = [...(C.me&&C.me.users||[]),...(UI.um.users||[])].filter((u,i,a)=>u&&u.user&&u.active!==false&&a.findIndex(x=>x.user===u.user)===i).sort((a,b)=>String(a.displayName||a.user).localeCompare(String(b.displayName||b.user),'es'));
  const rows = sorted.map((p,i)=>{
    const state = p.status || (p.done ? 'Completado' : p.start&&p.end ? itemState(p) : 'Por iniciar');
    const global = !!p.global && scope !== 'user';
    const editableTicket = scope !== 'user' && !global && !!p.recordId && (canEditModule('gantt') || canEditModule('ticket'));
    const source = p.sourceLabel || p.src || 'PM Hub';
    const link = p.ticketId && S.tickets[p.ticketId] ? `<a href="#" data-act="openTicket" data-id="${esc(p.ticketId)}">#${esc(p.ticketId)} · ${esc(trunc(p.project,36))}</a>` : esc(p.project || p.client || '—');
    return `<tr class="${p.done?'done':''}">
      <td>${global ? `<input type="checkbox" data-ch="globalPlanDone" data-id="${esc(p.id)}" ${p.done?'checked':''}>` : (p.done?'✓':'—')}</td>
      <td><span class="pill p-grey">${esc(source)}</span></td>
      <td>${global ? `<select class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="kind"><option value="tarea" ${p.kind==='tarea'?'selected':''}>Tarea</option><option value="hito" ${p.kind==='hito'?'selected':''}>Hito</option><option value="entregable" ${p.kind==='entregable'?'selected':''}>Entregable</option></select>` : editableTicket ? `<select class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="kind">${['tarea','hito','entregable'].map(v=>`<option value="${v}" ${p.kind===v?'selected':''}>${v}</option>`).join('')}</select>` : esc(p.kind||'—')}</td>
      <td>${global ? `<input class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="title" value="${esc(p.title)}">` : editableTicket ? `<input class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="title" value="${esc(p.title)}">` : esc(p.title)}</td>
      <td>${global ? `<input class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="client" value="${esc(p.client)}">` : esc(p.client || '—')}</td>
      <td>${global ? `<input class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="project" value="${esc(p.project)}">` : link}</td>
      <td>${global ? `<input class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="area" value="${esc(p.area)}">` : editableTicket ? `<input class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="area" value="${esc(p.area||'')}">` : esc(p.area||'—')}</td>
      <td>${global ? `<input class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="who" value="${esc(p.who)}">` : editableTicket ? `<input class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="who" value="${esc(p.who||'')}">` : esc((outName && ganttWho(p)) || p.who || 'Por asignar')}</td>
      <td>${global && scope !== 'user' && canEditModule('gantt') ? `<select class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="assignedUser"><option value="">Sin asignar</option>${ganttUsers.map(u=>`<option value="${esc(u.user)}" ${String(p.assignedUser||'')===String(u.user)?'selected':''}>${esc(u.displayName||prettyUser(u.user))}</option>`).join('')}</select>` : editableTicket ? `<select class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="assignedUser"><option value="">Sin asignar</option>${ganttUsers.map(u=>`<option value="${esc(u.user)}" ${String(p.assignedUser||'')===String(u.user)?'selected':''}>${esc(u.displayName||prettyUser(u.user))}</option>`).join('')}</select>` : esc(p.assignedUser ? (ganttUsers.find(u=>u.user===p.assignedUser)?.displayName||prettyUser(p.assignedUser)) : '—')}</td>
      <td>${global ? `<input type="date" class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="start" value="${esc(p.start)}">` : editableTicket ? `<input type="date" class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="start" value="${esc(p.start||'')}">` : scope==='user'&&isAdmin()?editBtn(p.global?'global':p.recordId,p.id,esc(p.start?fmtDue(p.start):'sin fecha'),'Cambiar fechas'):esc(p.start ? fmtDue(p.start) : '—')}</td>
      <td>${global ? `<input type="date" class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="end" value="${esc(p.end)}">` : editableTicket ? `<input type="date" class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="end" value="${esc(p.end||'')}">` : scope==='user'&&isAdmin()?editBtn(p.global?'global':p.recordId,p.id,esc(p.end?fmtDue(p.end):'sin fecha'),'Cambiar fechas'):esc(p.end ? fmtDue(p.end) : '—')}</td>
      <td>${global ? `<select class="mini" data-ch="globalPlanField" data-id="${esc(p.id)}" data-k="status">${['Por iniciar','En curso','Esperando cliente','En espera','Bloqueado','En revisión','Completado'].map(v=>`<option ${state===v?'selected':''}>${v}</option>`).join('')}</select>` : editableTicket ? `<select class="mini" data-ch="globalTicketItemField" data-id="${esc(p.recordId)}" data-item="${esc(p.id)}" data-k="status">${['Por iniciar','En curso','Esperando cliente','En espera','Bloqueado','En revisión','Completado'].map(v=>`<option value="${v}" ${state===v?'selected':''}>${v}</option>`).join('')}</select>` : esc(state)}${p.updatedBy?`<div class="muted xs">Editado por ${esc(prettyUser(p.updatedBy))} · ${esc(fmtTS(p.updatedAt))}</div>`:''}</td>
      <td>${global && canEditModule('gantt') ? `<button class="ibtn" data-act="globalPlanMove" data-id="${esc(p.id)}" data-dir="-1" title="Subir">↑</button><button class="ibtn" data-act="globalPlanMove" data-id="${esc(p.id)}" data-dir="1" title="Bajar">↓</button><button class="ibtn" data-act="globalPlanDelete" data-id="${esc(p.id)}" title="Eliminar actividad">${ic('trash',13)}</button>` : editableTicket ? `<span class="muted xs">Editar en Gantt</span>` : ''}</td>
    </tr>`;
  }).join('');
  const clients = clientOptions().filter(clientOk);
  const ticketOpts = Object.values(S.tickets).filter(t=>showTicket(t)&&clientOk(t.client)).map(t=>`<option value="${esc(t.id)}">${esc(tRef(t))} · ${esc(t.client||'')} · ${esc(trunc(t.subject,45))}</option>`).join('');
  const channelOpts = (C.channels||[]).filter(c=>!c.archived).map(c=>`<option value="${esc(c.id)}" ${String(UI.ganttPrefillChannel||'')===String(c.id)?'selected':''}>#${esc(c.name)}</option>`).join('');
  const add = scope !== 'user' && canEditModule('gantt') ? `<div class="card global-gantt-add"><h3>Agregar actividad al Gantt general</h3><p class="muted sm">Consolida actividades de Zendesk, Slack, Horas por cliente, reuniones y tareas independientes de PM Hub.</p>
    <div class="global-gantt-form">
      <label class="lb">Actividad<input id="gpl_title" placeholder="Nombre de la actividad"></label>
      <label class="lb">Cliente<select id="gpl_client"><option value="">Seleccionar cliente</option>${clients.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
      <label class="lb">Proyecto<input id="gpl_project" placeholder="Nombre del proyecto"></label>
      <label class="lb">Origen<select id="gpl_source"><option value="manual">Manual / PM Hub</option><option value="slack" ${UI.ganttPrefillChannel?'selected':''}>Canal de Slack</option><option value="zendesk">Ticket Zendesk</option><option value="status">Horas por cliente</option><option value="meeting">Reunión</option></select></label>
      <label class="lb">Canal Slack<select id="gpl_channel"><option value="">Sin canal</option>${channelOpts}</select></label>
      <label class="lb">Ticket relacionado<select id="gpl_ticket"><option value="">Sin ticket</option>${ticketOpts}</select></label>
      <label class="lb">Tipo<select id="gpl_kind"><option value="tarea">Tarea</option><option value="hito">Hito</option><option value="entregable">Entregable</option></select></label>
      <label class="lb">Responsable<input id="gpl_who" list="dl_who" placeholder="Nombre, tenga o no cuenta"></label><label class="lb">Cuenta PM Hub asignada<select id="gpl_assigned_user"><option value="">Usar el responsable escrito</option>${[...(C.me&&C.me.users||[]),...(UI.um.users||[])].filter((u,i,a)=>a.findIndex(x=>x.user===u.user)===i).map(u=>`<option value="${esc(u.user)}">${esc(u.displayName||prettyUser(u.user))}</option>`).join('')}</select></label>
      <label class="lb">Área<input id="gpl_area" value="Proyectos"></label>
      <label class="lb">Fecha de inicio<input id="gpl_start" type="date"></label>
      <label class="lb">Fecha de cierre<input id="gpl_end" type="date"></label>
      <label class="lb">Estado<select id="gpl_status"><option>Por iniciar</option><option>En curso</option><option>Esperando cliente</option><option>En espera</option><option>Bloqueado</option><option>En revisión</option><option>Completado</option></select></label>
    </div><div class="row" style="margin-top:12px"><button class="btn pri" data-act="globalPlanAdd">${ic('plus',14)} Agregar al Gantt</button></div>${whoDatalist()}</div>` : '';
  const sourceOpts = [['all','Todos los orígenes'],['zendesk','Zendesk'],['slack','Slack'],['status','Horas por cliente'],['reunión','Reunión'],['plantilla','Plantilla'],['manual','Manual / PM Hub']];
  const sourceSelect = `<select data-ch="globalGanttSource">${sourceOpts.map(([v,l])=>`<option value="${v}" ${srcFilter===v?'selected':''}>${l}</option>`).join('')}</select>`;
  const clientSelect = `<select data-ch="globalGanttClient"><option value="*" ${clientFilter==='*'?'selected':''}>Todos los clientes</option>${clientOptions().map(c=>`<option value="${esc(c)}" ${cmp(c)===cmp(clientFilter)?'selected':''}>${esc(c)}</option>`).join('')}</select>`;
  const templateControls = scope !== 'user' && isAdmin() ? (S.planTemplate ? `<button class="btn" data-act="globalPlanTemplateApply">${ic('list',14)} Aplicar plantilla</button><button class="btn" data-act="planTemplateEdit">${ic('edit',14)} Editar plantilla</button>` : `<button class="btn" data-act="planTemplateRestore">${ic('refresh',14)} Restaurar plantilla predeterminada</button>`) : '';
  const pageTitle = scope === 'user' ? (targetUser===meName()?'Mi Gantt':'Gantt por usuario') : 'Gantt general';
  const pageLead = scope === 'user' ? `${outName ? `Actividades de ${esc(outName)}, que no tiene cuenta en PM Hub. Incluye las que no tienen encargado en los tickets que atiende en Zendesk.` : `Actividades asignadas a ${esc(ganttUserRecord(targetUser).displayName || prettyUser(targetUser))}.`}${isAdmin() ? ' Pulsa una fecha de la tabla para cambiarla.' : ''}` : 'Vista consolidada de Zendesk, Slack, Horas por cliente, reuniones, plantillas y actividades independientes de PM Hub.';
  const scopeControls = isAdmin() ? `<div class="gantt-scope-controls"><button class="btn ${scope!=='user'&&!UI.ganttHitos?'pri':''}" data-act="ganttScope" data-mode="all">${ic('layout',13)} General</button><button class="btn ${scope==='user'?'pri':''}" data-act="ganttScope" data-mode="user">${ic('user',13)} Por usuario</button><button class="btn ${scope!=='user'&&UI.ganttHitos?'pri':''}" data-act="ganttHitos">${ic('check',13)} Hitos</button>${scope==='user'?`<select data-ch="globalGanttTargetUser" aria-label="Seleccionar usuario">${ganttUsers.map(u=>`<option value="${esc(u.user)}" ${String(u.user)===String(targetUser)?'selected':''}>${esc(u.displayName||prettyUser(u.user))}</option>`).join('')}${(o=>{ if(outName&&!o.some(e=>cmp(e.name)===cmp(outName)))o.unshift({name:outName,n:0}); return o.length?`<optgroup label="Sin cuenta en PM Hub">${o.map(e=>`<option value="name:${esc(e.name)}" ${cmp(e.name)===cmp(outName)?'selected':''}>${esc(e.name)} (${e.n})</option>`).join('')}</optgroup>`:''; })(ganttOutside(ganttUsers))}</select>`:''}</div>` : '';
  if (scope !== 'user' && UI.ganttHitos && isAdmin()) return `<div class="page wide-page global-gantt-page"><div class="section-head"><div><h1>Hitos del Gantt</h1><p class="lead">Elige qué fases de la plantilla son hito y cuáles no.</p></div><div class="row wrap">${scopeControls}${templateControls}</div></div>${ganttHitosView()}</div>`;
  return `<div class="page wide-page global-gantt-page"><div class="section-head"><div><h1>${pageTitle}</h1><p class="lead">${pageLead}</p></div><div class="row wrap">${scopeControls}${templateControls}<label class="row sm">Orden <select data-ch="globalGanttMode"><option value="date" ${mode==='date'?'selected':''}>Fecha de inicio</option><option value="manual" ${mode==='manual'?'selected':''}>Orden manual</option></select></label>${canViewModule('kpis')?`<button class="btn" data-act="kpiGanttConfig">${ic('chart',14)} Configurar mediciones</button>`:''}</div></div>
    <div class="global-gantt-filters"><label class="row sm">Origen ${sourceSelect}</label><label class="row sm">Cliente ${clientSelect}</label></div>
    <div class="global-gantt-summary"><div class="card"><b>${all.length}</b><span>Actividades consolidadas</span></div><div class="card"><b>${scheduled.length}</b><span>Con fechas</span></div><div class="card"><b>${unscheduled}</b><span>Sin fechas completas</span></div><div class="card"><b>${all.filter(x=>!x.done&&x.end&&x.end<isoDay(new Date())).length}</b><span>Vencidas</span></div></div>
    ${scheduled.length ? ganttChart(scheduled.map(x=>({...x,area:`${x.client||'Sin cliente'} · ${x.area||'Sin área'}`})),{ganttOrderMode:mode}) : `<div class="empty">${scope === 'user' ? 'No hay actividades asignadas a esta cuenta. En el Gantt general, asigna una «Cuenta PM Hub» a las actividades o aplica la plantilla indicando quién dará seguimiento.' : 'Todavía no hay actividades con fechas en este filtro. Aplica la plantilla o agrega actividades de cualquier origen.'}</div>`}
    ${add}
    <div class="sec"><div class="row sp wrap"><h3>Actividades consolidadas (${all.length})</h3><span class="muted sm">Las actividades de Zendesk se actualizan desde su ticket; las actividades globales, de Slack, Status y plantilla se editan aquí.</span></div>
      ${all.length?`<div class="table-scroll"><table class="tb global-gantt-table"><thead><tr><th>Hecho</th><th>Origen</th><th>Tipo</th><th>Actividad</th><th>Cliente</th><th>Proyecto / ticket</th><th>Área</th><th>Responsable</th><th>Cuenta PM Hub</th><th>Inicio</th><th>Fecha de cierre</th><th>Estado</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty">No hay actividades registradas.</div>'}</div>
  </div>`;
}
/* ---------- KPIs por hito ----------
   El hito se reconoce por su nombre, venga de un campo de fecha de Zendesk, del plan del ticket o del Gantt general. */
const isHitoMetric = m => String(m || '').startsWith('hito:');
function hitoSlug(x) { return norm(x || '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => !['de', 'del', 'la', 'el', 'los', 'las'].includes(w)).join('-'); }
/* Los hitos medidos son las fases de la plantilla del Gantt. Alcance, QA y producción reúnen además sus otros nombres. */
function hitoDefs(tpl) {
  const out = new Map(HITOS);
  for (const x of (tpl && tpl.items) || []) { const k = hitoKey(x.text) || hitoSlug(x.text); if (k && !out.has(k)) out.set(k, HITOS_NAME[k] || String(x.text).trim()); }
  return [...out];
}
const hitoName = k => String(k.name || '').replace(/ en plazo$/, '');
const hitoAdded = () => (S.kpiCatalog || []).filter(k => isHitoMetric(k.metric)).map(k => [k.metric.slice(5), hitoName(k)]);
function hitoKpis(make, defs = HITOS) {
  const f = 'Hitos terminados en o antes de su fecha comprometida / hitos con fecha en el periodo que ya terminaron o vencieron × 100. No cuentan los cancelados ni los que están por verse';
  return defs.map(([k, n]) => make('hito-' + k, n + ' en plazo', 'gantt', 'hito:' + k, '%', 90, 'min', 'Mensual', 'Project Manager', '6.2 · 9.1', f, 'Hitos'));
}
/* Lo que decide el administrador (marcas de los hitos y pestañas visibles) va en una fila oculta del catálogo: el Worker solo deja escribirla a él. */
const KPI_CONF = '_vista';
const kpiConf = () => (S.kpiCatalog || []).find(x => x.id === KPI_CONF) || {};
function kpiConfEdit() {
  let c = S.kpiCatalog.find(x => x.id === KPI_CONF);
  if (!c) S.kpiCatalog.push(c = { id: KPI_CONF, name: 'Vista de KPIs', source: 'config', metric: '', unit: '', target: null, active: false, archived: true, marks: {} });
  c.marks = c.marks || {}; return c;
}
function hitoKey(title) {
  const x = norm(title || '');
  if (/\balcance\b/.test(x) && /document|fecha|aprob|firma|entrega|definicion|acta|^alcance\b/.test(x)) return 'alcance';
  if (/^(fecha de )?(fin de )?implementacion\b/.test(x)) return 'implementacion';
  if (/\b(pase|paso|salida|despliegue|puesta|publicacion|subida)\b.*\bproduccion\b|^produccion\b|\bgo ?live\b/.test(x)) return 'produccion';
  if (/\b(pruebas?|test)\b.*unitari/.test(x)) return 'qaInterna';
  if (!/\bqa\b|\buat\b|\bpruebas?\b/.test(x)) return '';
  if (/client|\buat\b|usuario|aceptacion/.test(x)) return 'qaCliente';
  if (/intern/.test(x)) return 'qaInterna';
  return /\bqa\b|general|integral|funcional/.test(x) ? 'qaInterna' : '';
}
/* Hitos de todos los tickets con su resultado. No entran los pasos sueltos de Seguimiento. Los cancelados aparecen, pero no cuentan. */
const hitoClosed = t => (zdStateOf(t.id) || {}).solved_at || t.closedAt || 0;
/* Campos de Zendesk que dicen cuándo se entregó un documento. */
const hitoDoc = x => { const m = String(x.id).match(/zd:[^:]*:(.+)$/); return !!m && zdDocField(m[1]); };
/* El campo de Zendesk es la entrega real; la fecha comprometida es la del Gantt, o la que se cambió en PM Hub. */
function hitoZendesk(a, z) {
  const off = a.find(x => x.off), plan = a.find(x => !x.zd && x.end) || a.find(x => !x.zd), base = off || plan || z, raw = z.zdDate || z.end;
  const commit = plan ? plan.end : z.zdDate && z.end !== z.zdDate ? z.end : '', real = z.isDone && z.doneAt ? isoDay(new Date(z.doneAt)) : raw;
  if (z.isDone && !commit) return base;                       // alguien puso la fecha real a mano: la de Zendesk queda como compromiso
  if (!real || (!z.isDone && real > isoDay(new Date()))) return base;   // todavía no se entrega
  return { ...base, end: commit || real, noCommit: !commit, isDone: true, doneAt: new Date(real + 'T12:00:00').getTime(), byZd: !z.isDone };
}
/* El proyecto termina cuando el ticket se resuelve en Zendesk. */
function hitoCierre(a) {
  const x = a.find(i => i.off) || a.find(i => i.main && i.end) || a.find(i => i.zd && i.end) || a.find(i => i.end) || a[0];
  return x.isDone || !x.closed ? x : { ...x, isDone: true, doneAt: new Date(x.closed).getTime(), byZd: true };
}
function hitoState(x, today) {
  if (x.dead) return 'Cancelado'; if (x.off) return x.off;
  if (x.isDone) return x.noCommit ? 'Entregado' : !x.doneAt || !x.end ? 'Por confirmar' : isoDay(new Date(x.doneAt)) <= x.end ? 'En plazo' : 'Fuera de plazo';
  if (!x.end) return 'Sin fecha'; if (x.end >= today && !x.kept) return 'Pendiente';
  // De las demás fechas Zendesk solo guarda la prevista: si nadie confirmó el término, no se da por cumplido ni por incumplido.
  return x.key === 'cierre-proyecto' && x.open ? 'Vencido' : x.zd || x.kept || x.closed || !x.open && !x.global ? 'Por confirmar' : 'Vencido';
}
let hitoMemo = null;   // vale solo mientras se dibuja la pantalla
function hitoItems() {
  if (hitoMemo) return hitoMemo;
  const defs = [...new Set([...hitoDefs(S.planTemplate), ...hitoAdded()].map(x => x[0]))].sort((a, b) => b.length - a.length), marks = kpiConf().marks || {};
  const keyOf = title => { const k = hitoKey(title); if (k) return k; const g = hitoSlug(title); return defs.find(d => g === d || g.startsWith(d + '-')) || ''; };
  const gone = new Set((S.kpiItems || []).filter(x => x.kind === '_ticket' && x.cancel).map(x => String(x.ticketId))), today = isoDay(new Date()), groups = new Map();
  const own = new Map((S.statusManual || []).map(t => [String(t.id), t]));
  const closing = new Map((S.kpiItems || []).filter(x => x.kind === '_ticket').map(x => [String(x.ticketId), x.solved || x.closed || 0]));
  for (const x of kpiGanttItems()) {
    const doc = String(x.id).match(/zd:[^:]*:fecha de (entrega .+)$/), name = doc && zdDocField('fecha de ' + doc[1]) && x.title === 'Cierre del proyecto' ? cap(doc[1]) : x.title;   // tickets cerrados con versiones anteriores
    const key = x.src === 'paso' ? '' : keyOf(name); if (!key) continue;
    const kept = x.sourceLabel === 'Ticket cerrado', tid = String(x.recordId || x.ticketId || ''), t = S.tickets[tid] || own.get(tid); const mk = kept ? String(x.id) : `${x.global ? 'global' : x.recordId}::${x.id}`, mark = marks[mk] || {}, dead = !!(kept ? gone.has(tid) : t && cancelOf(t));
    const zd = x.src === 'zendesk' || String(x.id).includes('zd:'), fixed = kept && mark.doneAt !== undefined, doneAt = fixed ? mark.doneAt : x.doneAt || 0, done = fixed ? !!doneAt : !!(x.done || x.status === 'Completado'), end = String(x.end || '').slice(0, 10), g = `${x.global ? 'global:' + x.id : x.recordId}|${key}${/unitari/.test(norm(x.title)) ? ':u' : ''}`;
    if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ ...x, title: name, key, end, doneAt, isDone: done, zd, kept, mk, off: mark.off || '', dead, open: !kept && !!t && zdOpen(t), closed: kept ? closing.get(tid) || 0 : t && !zdOpen(t) ? hitoClosed(t) : 0 });
  }
  hitoMemo = [...groups.values()].flatMap(a => {
    if (a[0].key === 'cierre-proyecto') a = [hitoCierre(a)];
    else {
      const z = a.find(x => x.zd && hitoDoc(x)); if (z) a = [hitoZendesk(a, z)];
      // El mismo hito puede estar en Zendesk y en el plan: vale el del plan si el de Zendesk no se confirmó.
      else if (a.length > 1 && a.some(x => !x.zd || x.isDone)) a = a.filter(x => !x.zd || x.isDone || x.off);
    }
    return a.map(x => ({ ...x, state: hitoState(x, today) }));
  });
  queueMicrotask(() => { hitoMemo = null; });
  return hitoMemo;
}
const hitoScope = (metric, period, client) => { const k = metric.slice(5); return hitoItems().filter(x => (k === 'qaGeneral' ? x.key.startsWith('qa') : x.key === k) && (!client || client === '*' || cmp(x.client) === cmp(client)) && (!period || x.end.slice(0, 7) === period)); };
function hitoValue(kpi, period, client) {
  const a = hitoScope(kpi.metric, period, client), n = s => a.filter(x => x.state === s).length, free = n('Entregado'), ok = n('En plazo') + free, late = n('Fuera de plazo'), over = n('Vencido'), all = ok + late + over;
  const say = l => l.filter(x => x[0]).map(x => x.join(' ')), out = say([[n('Cancelado'), 'cancelado(s)'], [n('Por verse'), 'por verse'], [n('Pendiente'), 'pendiente(s)'], [n('Por confirmar'), 'por confirmar']]);
  return { value: all ? Math.round(ok * 1000 / all) / 10 : null, detail: a.length ? [`${ok} de ${all} en plazo`, ...say([[free, 'sin fecha comprometida'], [late, 'fuera de plazo'], [over, 'vencido(s)']])].join(' · ') + (out.length ? `. No cuentan: ${out.join(' · ')}` : '') : 'Sin hitos con fecha en el periodo', unit: kpi.unit };
}
const hitoNote = x => x.noCommit ? `Sin fecha comprometida en el Gantt · Entregado (Zendesk): ${x.end.split('-').reverse().join('/')}` : `Comprometido: ${x.end ? x.end.split('-').reverse().join('/') : 'sin fecha'}${x.isDone && x.doneAt ? ` · ${x.byZd ? (x.key === 'cierre-proyecto' ? 'Resuelto en Zendesk' : 'Entregado (Zendesk)') : 'Terminado'}: ${isoDay(new Date(x.doneAt)).split('-').reverse().join('/')}` : ''}`;
const HITO_PILL = { 'En plazo': 'p-green', Entregado: 'p-green', 'Fuera de plazo': 'p-red', Vencido: 'p-red', 'Por confirmar': 'p-cliente' };
const hitoCounts = x => ['Entregado', 'En plazo', 'Fuera de plazo', 'Vencido'].includes(x.state);
/* Agrega los KPIs por hito a los equipos que ya tenían su catálogo guardado. Si alguien los archivó, no vuelven. */
function ensureHitoKpis() {
  if (!isAdmin() || !SH.rev) return;   // antes de la primera sincronización no se sabe qué hay guardado
  const add = defaultKpiCatalog().filter(k => isHitoMetric(k.metric) && !S.kpiCatalog.some(x => x.id === k.id)), first = !(kpiConf().v >= 4); if (!add.length && !first) return;
  S.kpiCatalog = S.kpiCatalog.concat(add);
  if (first) {
    S.kpiCatalog.forEach(k => { if (!isHitoMetric(k.metric)) return; const on = HITOS.some(h => 'hito:' + h[0] === k.metric); if (!on) { k.archived = true; k.active = false; } if (k.name === 'Pruebas QA internas en plazo') k.name = 'Pruebas QA en plazo'; });
    kpiConfEdit().v = 4;
  }
  setTimeout(() => save(500), 0);
}
/* KPIs por hito que se muestran: los cuatro de base en su orden y después los añadidos. */
function hitoKpiList() {
  const pos = k => { const i = HITOS.findIndex(h => 'hito:' + h[0] === k.metric); return i < 0 ? 99 : i; };
  return (S.kpiCatalog || []).filter(k => k.active !== false && !k.archived && isHitoMetric(k.metric)).sort((a, b) => pos(a) - pos(b));
}
/* ---------- Qué fases del Gantt son hito ----------
   La marca vive en la plantilla (solo la escribe el administrador). No reescribe los planes: el Gantt la aplica al mostrarlos. */
const phaseKey = x => hitoKey(x.text) || hitoSlug(x.text);
const phaseKpi = x => hitoKpiList().some(k => k.metric === 'hito:' + phaseKey(x));
const phaseHito = x => !!x.hito || x.kind === 'hito' || phaseKpi(x);
let hitoSet = null;
function hitoKind(title, kind) {
  if (kind !== 'tarea' && !(kind === 'entregable' && hitoSlug(title) === 'cierre-proyecto')) return kind;
  if (!hitoSet) { hitoSet = { slug: new Set(((S.planTemplate || {}).items || []).filter(phaseHito).map(x => hitoSlug(x.text))), key: new Set(hitoKpiList().map(k => k.metric.slice(5))) }; queueMicrotask(() => { hitoSet = null; }); }
  const g = hitoSlug(title); return hitoSet.slug.has(g) || hitoSet.key.has(hitoKey(title) || g) ? 'hito' : kind;
}
function ganttHitosView() {
  const items = ((S.planTemplate || {}).items || []).slice(), kpis = hitoKpiList(), extra = kpis.filter(k => !items.some(x => 'hito:' + phaseKey(x) === k.metric)), n = items.filter(phaseHito).length + extra.length;
  const all = globalGanttItems().filter(i => i.src !== 'paso'), uses = key => all.filter(i => (hitoKey(i.title) || hitoSlug(i.title)) === key).length;
  const rows = items.map((x, i) => { const kpi = phaseKpi(x), on = phaseHito(x); return `<tr><td class="num">${i + 1}</td><td><label class="row"><input type="checkbox" data-ch="phaseHito" data-id="${esc(x.id)}" ${on ? 'checked' : ''} ${kpi ? 'disabled title="Ya se mide como KPI. Para desmarcarlo, primero quítalo en KPIs por hito."' : ''}> <b>${esc(x.text)}</b></label></td><td>${on ? '<span class="pill p-green">Hito</span>' : '<span class="pill p-grey">Actividad</span>'}</td><td>${kpi ? '<span class="pill p-green">Se mide</span>' : on ? `<button class="btn sm" data-act="phaseKpiAdd" data-key="${esc(phaseKey(x))}">${ic('plus', 12)} Añadir a KPIs</button>` : '—'}</td><td class="num">${uses(phaseKey(x))}</td></tr>`; }).join('');
  const more = extra.map(k => `<tr><td class="num">—</td><td><label class="row"><input type="checkbox" checked disabled title="Ya se mide como KPI"> <b>${esc(hitoName(k))}</b></label><div class="muted xs">No está en la plantilla</div></td><td><span class="pill p-green">Hito</span></td><td><span class="pill p-green">Se mide</span></td><td class="num">${uses(k.metric.slice(5))}</td></tr>`).join('');
  return `<p class="muted sm">Marca las fases de la plantilla que quieres que entren como hito. Las demás siguen en el Gantt como actividades. Las que ya son KPI vienen marcadas. <b>${n} hitos.</b></p>${items.length ? '' : '<div class="notice-manual-ai">No hay plantilla. Restáurala con el botón de arriba para elegir sus fases.</div>'}
    <div class="table-scroll"><table class="tb"><thead><tr><th>N.º</th><th>¿Es hito?</th><th>En el Gantt</th><th>KPI por hito</th><th>Veces en el Gantt</th></tr></thead><tbody>${rows}${more}</tbody></table></div>`;
}
/* Hitos que se pueden añadir: fases de la plantilla y otros hitos que ya existen en el Gantt o en Zendesk. */
function hitoChoices() {
  const shown = new Set(hitoKpiList().map(k => k.metric.slice(5))), marked = new Set(((S.planTemplate || {}).items || []).filter(phaseHito).map(phaseKey)), tpl = hitoDefs(S.planTemplate).filter(x => !shown.has(x[0]) && (marked.has(x[0]) || HITOS.some(h => h[0] === x[0]))), seen = new Set([...shown, ...tpl.map(x => x[0])]), more = new Map();
  for (const x of kpiGanttItems()) { if (x.kind !== 'hito' || x.src === 'paso' || x.src === 'manual' && !x.global) continue; const k = hitoKey(x.title) || hitoSlug(x.title); if (k && !seen.has(k) && !more.has(k)) more.set(k, HITOS_NAME[k] || cap(String(x.title).trim())); }
  return [tpl, [...more].sort((a, b) => a[1].localeCompare(b[1], 'es'))];
}
function hitoAddModal() {
  if (!isAdmin()) return; const [a, b] = hitoChoices(), opts = l => l.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
  openModal(`<div class="row sp"><div><h2>Añadir hito</h2><p class="muted sm">Se mide igual que los demás: porcentaje terminado en plazo, con meta de 90 %.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    ${a.length || b.length ? `<label class="lb">Hito del Gantt<select id="ha_key">${a.length ? `<optgroup label="Marcados como hito en el Gantt">${opts(a)}</optgroup>` : ''}${b.length ? `<optgroup label="Otros hitos en tus tickets">${opts(b)}</optgroup>` : ''}</select></label>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="hitoAddSave">Añadir</button></div>` : '<div class="empty">Ya se miden todos los hitos marcados.</div>'}<p class="muted sm">¿Falta uno? Márcalo como hito en el Gantt. <button class="btn sm" data-act="hitoPick">Elegir hitos del Gantt</button></p>`);
}
function hitoAddSave(k0) {
  if (!isAdmin()) return; const key = k0 || String(($('#ha_key') || {}).value || ''), d = hitoChoices().flat().find(x => x[0] === key); if (!d) return;
  const old = S.kpiCatalog.find(k => k.metric === 'hito:' + key), k = old || defaultKpiCatalog([d]).find(x => x.metric === 'hito:' + key);
  Object.assign(k, { archived: false, active: true, updatedAt: Date.now(), updatedBy: meName() }); if (!old) S.kpiCatalog.push(k);
  auditAdmin('Añadió KPI de hito', d[1]); save(400); closeModal(); render(); toast(`«${d[1]}» ya se mide.`);
}
/* A la izquierda lo que entra en el porcentaje; al costado lo que no cuenta, sin borrarlo. */
function hitoTable(period, client, list) {
  const defs = list.filter(k => k.metric !== 'hito:qaGeneral').map(k => [k.metric.slice(5), hitoName(k)]), keys = defs.map(x => x[0]), pick = keys.includes(UI.kpiHito) ? UI.kpiHito : '', name = Object.fromEntries(defs);
  const all = hitoItems().filter(x => x.end.slice(0, 7) === period && (!client || client === '*' || cmp(x.client) === cmp(client)) && keys.includes(x.key) && (!pick || x.key === pick)).sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key) || String(a.client).localeCompare(String(b.client), 'es') || a.end.localeCompare(b.end));
  const row = x => {
    const t = S.tickets[String(x.recordId || x.ticketId || '')], pill = `<span class="pill ${HITO_PILL[x.state] || 'p-grey'}">${x.state}</span>`;
    const state = !isAdmin() || x.dead ? pill : x.kept ? `<button class="cell-edit" data-act="hitoDone" data-id="${esc(x.id)}" title="Poner la fecha real">${pill}${ic('edit', 11)}</button>` : editBtn(x.global ? 'global' : x.recordId, x.id, pill, 'Cambiar la fecha');
    return `<tr><td><b>${esc(name[x.key])}</b>${x.key === 'qaInterna' && hitoSlug(x.title) !== 'pruebas-qa' ? `<div class="muted xs">${esc(x.title)}</div>` : ''}<div class="sm">${t ? `<a href="#" data-act="openTicket" data-id="${esc(t.id)}">${esc(tRef(t))}</a> · ` : x.kept ? `#${esc(x.recordId)} · ` : ''}${esc(x.project || '')}</div><div class="muted xs">${esc(x.client || 'Sin cliente')}</div></td><td>${state}<div class="muted xs">${esc(hitoNote(x)).replace(" · ","<br>")}</div></td>${isAdmin() ? `<td>${x.dead ? '<span class="muted xs">Ticket cancelado</span>' : `<select class="mini" data-ch="hitoOff" data-id="${esc(x.mk)}" style="min-width:0;width:104px" aria-label="Cómo cuenta este hito">${[['', 'Cuenta'], ['Por verse', 'Por verse'], ['Cancelado', 'Cancelado']].map(([v, l]) => `<option value="${v}" ${x.off === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`}</td>` : ''}</tr>`;
  };
  const box = (title, sub, a, none) => `<div class="card" style="min-width:0"><h3>${title} (${a.length})</h3><p class="muted sm">${sub}</p>${a.length ? `<div class="table-scroll"><table class="tb" style="min-width:0;white-space:normal"><thead><tr><th>Hito y ticket</th><th>Resultado</th>${isAdmin() ? '<th>¿Cuenta?</th>' : ''}</tr></thead><tbody>${a.map(row).join('')}</tbody></table></div>` : `<div class="empty">${none}</div>`}</div>`;
  return `<div class="row sp wrap" style="margin:24px 0 8px"><h2 style="font-size:16px">Hitos del mes</h2><label class="row sm">Hito <select data-ch="kpiHito"><option value="">Todos</option>${defs.map(([k, n]) => `<option value="${esc(k)}" ${k === pick ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:14px;align-items:start">${box('Cuentan', 'Terminados o vencidos en el mes.', all.filter(hitoCounts), 'Ningún hito cuenta en este mes.')}${box('No cuentan', 'Cancelados, por verse, pendientes y por confirmar.', all.filter(x => !hitoCounts(x)), 'Nada fuera del cálculo.')}</div>`;
}
const KPI_TABS = [['tickets', 'KPIs de tickets'], ['hitos', 'KPIs por hito'], ['history', 'Cierres mensuales'], ['dashboard', 'Gantt y SGSI'], ['catalog', 'Catálogo de indicadores'], ['gantt', 'Mediciones del Gantt']];
const kpiTabsShown = () => { const on = kpiConf().tabs; return isAdmin() || !Array.isArray(on) || !on.length ? KPI_TABS : KPI_TABS.filter(x => on.includes(x[0])); };
const kpiTabNow = () => { const l = kpiTabsShown().map(x => x[0]); return l.includes(UI.kpiTab) ? UI.kpiTab : l[0]; };
function kpiTabsModal() {
  if (!isAdmin()) return; const on = kpiConf().tabs;
  openModal(`<div class="row sp"><div><h2>Pestañas que ven los demás</h2><p class="muted sm">Vale para todos los usuarios con acceso a KPIs. Tú siempre ves todas.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <div class="vgrid">${KPI_TABS.map(([k, n]) => `<label class="row"><input type="checkbox" class="kt_tab" value="${k}" ${!Array.isArray(on) || !on.length || on.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="kpiTabsSave">Guardar</button></div>`);
}
function kpiTabsSave() {
  if (!isAdmin()) return; const on = [...document.querySelectorAll('.kt_tab:checked')].map(x => x.value); if (!on.length) return toast('Deja al menos una pestaña visible.', 'err');
  kpiConfEdit().tabs = on; auditAdmin('Cambió pestañas de KPIs', KPI_TABS.filter(x => on.includes(x[0])).map(x => x[1]).join(', ')); save(400); closeModal(); render(); toast('Pestañas guardadas.');
}
function hitoOff(mk, v) {
  if (!isAdmin()) return; const x = hitoItems().find(i => i.mk === mk), m = kpiConfEdit().marks, r = { ...(m[mk] || {}) };
  if (v) Object.assign(r, { off: v, by: meName(), at: Date.now() }); else { delete r.off; delete r.by; delete r.at; }
  if (Object.keys(r).length) m[mk] = r; else delete m[mk];
  auditAdmin('Cambió si cuenta un hito', `${x ? `${x.project || ''} · ${x.title}` : mk} · ${v || 'Cuenta'}`); hitoMemo = null; save(400); render(); toast(v ? `Marcado «${v}»: ya no cuenta.` : 'El hito vuelve a contar.');
}
/* Los tickets cerrados ya no se editan, pero sí se puede confirmar cuándo terminó cada hito. */
function hitoDoneModal(id) {
  const x = hitoItems().find(r => r.kept && r.mk === id); if (!x || !isAdmin()) return;
  openModal(`<div class="row sp"><div><h2>Confirmar hito</h2><p class="muted sm">#${esc(x.ticketId)} · ${esc(x.title)} · comprometido ${esc(x.end ? x.end.split('-').reverse().join('/') : 'sin fecha')}</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Fecha real de término<input type="date" id="hd_date" max="${esc(isoDay(new Date()))}" value="${esc(x.isDone && x.doneAt ? isoDay(new Date(x.doneAt)) : '')}"></label><p class="muted sm">Si la dejas vacía, el hito queda por confirmar.</p>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="hitoDoneSave" data-id="${esc(id)}">Guardar</button></div>`);
}
function hitoDoneSave(id) {
  const x = (S.kpiItems || []).find(r => r.id === id), d = String(($('#hd_date') || {}).value || ''); if (!x || !isAdmin()) return;
  if (d > isoDay(new Date())) return toast('La fecha real de término no puede ser futura.', 'err');
  const m = kpiConfEdit().marks; m[id] = { ...(m[id] || {}), doneAt: d ? new Date(d + 'T12:00:00').getTime() : 0 }; hitoMemo = null;
  auditAdmin('Confirmó hito', `#${x.ticketId} · ${x.title} · ${d || 'sin fecha'}`); save(400); closeModal(); render(); toast('Cambio guardado.');
}
function defaultKpiCatalog(hitos = HITOS) {
  const make=(id,name,source,metric,unit,target,direction,frequency,owner,iso,formula,group='Planificación')=>({id,name,source,metric,unit,target,direction,frequency,owner,iso,formula,group,active:true,createdAt:0,createdBy:'Sistema'});
  return [
    make('gantt-completion','Avance global de actividades','gantt','completion','%',90,'min','Semanal','Project Manager','6.2 · 9.1','Actividades completadas / actividades registradas × 100'),
    make('gantt-ontime','Cumplimiento de fechas de cierre','gantt','onTime','%',90,'min','Mensual','Project Manager','6.2 · 9.1','Actividades completadas en o antes de su fecha de cierre / actividades completadas con fecha verificable × 100'),
    make('gantt-overdue','Actividades vencidas','gantt','overdue','actividades',0,'max','Semanal','Project Manager','6.2 · 9.1','Cantidad de actividades no completadas cuya fecha de cierre ya venció'),
    make('gantt-unassigned','Actividades sin responsable','gantt','unassigned','actividades',0,'max','Semanal','Project Manager','6.2 · 9.1','Cantidad de actividades activas sin responsable asignado'),
    make('gantt-coverage','Cobertura de planificación','gantt','coverage','%',95,'min','Mensual','Project Manager','6.2 · 9.1','Actividades con inicio y cierre definidos / actividades totales × 100'),
    make('gantt-milestones','Cumplimiento de hitos','gantt','milestones','%',90,'min','Mensual','Project Manager','6.2 · 9.1','Hitos completados / hitos registrados × 100'),
    ...hitoKpis(make, hitos),
    make('iso-risk-actions','Tratamiento de riesgos en plazo','manual','manual','%',90,'min','Mensual','Responsable de riesgos','6.1.3 · 8.3 · 9.1','Acciones de tratamiento cerradas dentro del plazo / acciones de tratamiento vencidas en el periodo × 100','SGSI'),
    make('iso-vuln-sla','Vulnerabilidades críticas atendidas dentro del SLA','manual','manual','%',95,'min','Mensual','Seguridad de la información','A.8.8 · 9.1','Vulnerabilidades críticas y altas corregidas dentro del SLA / vulnerabilidades críticas y altas cuyo plazo venció en el periodo × 100','SGSI'),
    make('iso-access-review','Revisión de derechos de acceso completada','manual','manual','%',100,'min','Trimestral','Dueños de activos / TI','A.5.18 · 9.1','Revisiones de acceso ejecutadas / revisiones programadas × 100','SGSI'),
    make('iso-account-removal','Bajas de acceso dentro del plazo','manual','manual','%',100,'min','Mensual','TI / Gestión de personas','A.5.16 · A.5.18 · 9.1','Cuentas retiradas dentro del SLA tras baja o cambio / cuentas que requerían retiro o ajuste × 100','SGSI'),
    make('iso-incident-sla','Incidentes atendidos dentro del SLA','manual','manual','%',90,'min','Mensual','Gestor de incidentes','A.5.24 · A.5.25 · A.5.26 · 9.1','Incidentes atendidos dentro del tiempo objetivo / incidentes cuyo SLA venció en el periodo × 100','SGSI'),
    make('iso-backup-restore','Pruebas de restauración satisfactorias','manual','manual','%',100,'min','Trimestral','Infraestructura / TI','A.8.13 · 9.1','Pruebas de restauración satisfactorias / pruebas de restauración ejecutadas × 100','SGSI'),
    make('iso-supplier-review','Evaluaciones vigentes de proveedores críticos','manual','manual','%',100,'min','Anual','Compras / Seguridad','A.5.19–A.5.22 · 9.1','Proveedores críticos con evaluación vigente / proveedores críticos identificados × 100','SGSI'),
    make('iso-awareness','Personal con formación de seguridad vigente','manual','manual','%',95,'min','Anual','Gestión de personas / SGSI','A.6.3 · 9.1','Personas que completaron formación vigente / personas incluidas en el programa × 100','SGSI'),
    make('iso-corrective','Acciones correctivas cuya eficacia fue verificada','manual','manual','%',90,'min','Trimestral','Responsable del SGSI','10.2 · 9.1','Acciones correctivas verificadas como eficaces / acciones correctivas cuya eficacia debía verificarse × 100','SGSI'),
    make('iso-audit-plan','Cumplimiento del programa de auditoría interna','manual','manual','%',100,'min','Anual','Auditor interno','9.2 · 9.1','Auditorías realizadas / auditorías programadas en el periodo × 100','SGSI')
  ];
}
function kpiPeriodLabel(p) {
  const [y,m]=String(p||'').split('-').map(Number);
  return y&&m?new Date(y,m-1,1).toLocaleDateString('es-PE',{month:'long',year:'numeric'}):'Periodo actual';
}
function kpiMetricValue(kpi, period, client, ignoreSnapshot = false) {
  if (!ignoreSnapshot) {
    const snap = (S.kpiSnapshots || []).find(x => x.kpiId === kpi.id && String(x.period) === String(period) && String(x.client || '') === String(client === '*' ? '' : client || ''));
    if (snap) return { value: snap.value == null ? null : Number(snap.value), detail: snap.detail || 'Cierre mensual guardado', unit: kpi.unit, snapshot: snap };
  }
  if (isHitoMetric(kpi.metric)) return hitoValue(kpi, period, client);
  const items=kpiGanttItems().filter(x=>(!client||client==='*'||cmp(x.client)===cmp(client))&&(!period||!x.end||String(x.end).slice(0,7)===period||String(x.start||'').slice(0,7)===period));
  const total=items.length, done=items.filter(x=>x.done||x.status==='Completado'), open=items.filter(x=>!x.done&&x.status!=='Completado');
  const pct=(a,b)=>b?Math.round(a*1000/b)/10:null;
  if(kpi.source==='gantt') {
    switch(kpi.metric) {
      case 'completion': return {value:pct(done.length,total),detail:`${done.length} de ${total} actividades`,unit:kpi.unit};
      case 'onTime': { const valid=done.filter(x=>x.doneAt&&x.end); return {value:pct(valid.filter(x=>x.doneAt<=new Date(x.end+'T23:59:59').getTime()).length,valid.length),detail:`${valid.length} actividades con fecha de cierre verificable`,unit:kpi.unit}; }
      case 'overdue': { const n=open.filter(x=>x.end&&x.end<isoDay(new Date())).length; return {value:n,detail:`${n} actividad(es) vencida(s)`,unit:kpi.unit}; }
      case 'unassigned': { const n=open.filter(x=>!x.who||norm(x.who)==='por asignar').length; return {value:n,detail:`${n} actividad(es) sin responsable`,unit:kpi.unit}; }
      case 'coverage': return {value:pct(items.filter(x=>x.start&&x.end).length,total),detail:`${items.filter(x=>x.start&&x.end).length} de ${total} actividades planificadas`,unit:kpi.unit};
      case 'milestones': { const hs=items.filter(x=>x.kind==='hito'), hd=hs.filter(x=>x.done||x.status==='Completado'); return {value:pct(hd.length,hs.length),detail:`${hd.length} de ${hs.length} hitos`,unit:kpi.unit}; }
      case 'cycleTime': { const closed=kpiClosedTickets().filter(t=>t.closedAt&&t.createdAt&&(!client||client==='*'||cmp(t.client)===cmp(client))&&new Date(t.closedAt).toISOString().slice(0,7)===period); const avg=closed.length?Math.round(closed.reduce((a,t)=>a+Math.max(0,t.closedAt-new Date(t.createdAt).getTime())/864e5,0)/closed.length*10)/10:null; return {value:avg,detail:`${closed.length} ticket(s) cerrados en el periodo`,unit:'días'}; }
      default:return {value:null,detail:'Métrica Gantt no reconocida',unit:kpi.unit};
    }
  }
  const m=(S.kpiMeasurements||[]).filter(x=>x.kpiId===kpi.id&&String(x.period)===String(period)&&(!client||client==='*'?(!x.client):cmp(x.client)===cmp(client))).sort((a,b)=>(b.at||0)-(a.at||0))[0];
  return {value:m?Number(m.value):null,detail:m?([m.note,m.analysis].filter(Boolean).join(' · ')||`Registrado por ${prettyUser(m.by)} · ${fmtTS(m.at)}`):'Sin medición registrada',unit:kpi.unit,measurement:m||null};
}
function kpiState(kpi, value) {
  if(value===null||value===undefined||Number.isNaN(Number(value))) return 'Sin medición';
  if(kpi.target===null||kpi.target===undefined||kpi.target==='') return 'Sin meta';
  const ok=kpi.direction==='max'?Number(value)<=Number(kpi.target):Number(value)>=Number(kpi.target);
  return ok?'Cumple':'Fuera de meta';
}
function kpiFmt(v,unit) { if(v===null||v===undefined||Number.isNaN(Number(v)))return '—'; const n=Number(v); return `${Number.isInteger(n)?n:n.toFixed(1)}${unit==='%'?'%':unit==='días'?' días':unit==='horas'?' h':unit==='actividades'?'':''}`; }
function kpiMeasureModal(id) {
  const k=(S.kpiCatalog||[]).find(x=>x.id===id); if(!k||k.source!=='manual')return;
  const period=UI.kpiPeriod||isoDay(new Date()).slice(0,7), clients=isAdmin()?['*',...clientOptions()]:clientOptions().filter(clientOk);
  if(!isAdmin()&&!clients.length)return toast('Tu cuenta no tiene clientes asignados para registrar esta medición.','err');
  const selected=isAdmin()?(UI.kpiClient||'*'):(clients.includes(UI.kpiClient)?UI.kpiClient:clients[0]);
  openModal(`<div class="row sp"><div><h2>Registrar medición</h2><p class="muted sm">${esc(k.name)} · ${esc(k.iso||'Indicador interno')}</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Periodo<input id="kpm_period" type="month" value="${esc(period)}"></label>
    <label class="lb">Alcance<select id="kpm_client">${clients.map(c=>`<option value="${esc(c)}" ${c===selected?'selected':''}>${c==='*'?'Global':esc(c)}</option>`).join('')}</select></label>
    <label class="lb">Resultado (${esc(k.unit||'valor')})<input id="kpm_value" type="number" step="0.01" value="${esc(kpiMetricValue(k,period,selected==='*'?'*':selected).value??'')}" placeholder="Introduce el valor medido"></label>
    <label class="lb">Evidencia / fuente de datos<textarea id="kpm_note" rows="2" placeholder="Informe, registro, acta, enlace o fuente verificable"></textarea></label><label class="lb">Análisis y evaluación del resultado<textarea id="kpm_analysis" rows="3" placeholder="Interpretación, tendencia, causas de desviación y acciones necesarias"></textarea></label>
    <div class="row sp"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="kpiMeasureSave" data-id="${esc(id)}">Guardar medición firmada</button></div>`);
}
function kpiEditModal(id='') {
  if(!isAdmin())return;
  const old=(S.kpiCatalog||[]).find(x=>x.id===id)||{name:'',source:'manual',metric:'manual',unit:'%',target:90,direction:'min',frequency:'Mensual',owner:'Responsable del indicador',iso:'6.2 · 9.1',formula:'',group:'SGSI'};
  const ganttMetrics=[['completion','Avance de actividades','%'],['onTime','Cumplimiento en fecha','%'],['overdue','Actividades vencidas','actividades'],['unassigned','Actividades sin responsable','actividades'],['coverage','Cobertura de planificación','%'],['milestones','Cumplimiento de hitos','%'],['cycleTime','Tiempo medio hasta el cierre','días'],...[...new Map([...hitoDefs(S.planTemplate),...hitoAdded()])].map(([k,n])=>['hito:'+k,'Hito en plazo: '+n,'%'])];
  openModal(`<div class="row sp"><h2>${id?'Editar':'Agregar'} KPI</h2><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Nombre<input id="kpe_name" maxlength="100" value="${esc(old.name)}"></label>
    <div class="create-user-grid"><label class="lb">Fuente<select id="kpe_source"><option value="manual" ${old.source==='manual'?'selected':''}>Medición manual / SGSI</option><option value="gantt" ${old.source==='gantt'?'selected':''}>Datos del Gantt</option></select></label>
    <label class="lb">Métrica Gantt<select id="kpe_metric">${ganttMetrics.map(([v,l,u])=>`<option value="${v}" ${old.metric===v?'selected':''}>${l}</option>`).join('')}</select></label></div>
    <div class="create-user-grid"><label class="lb">Unidad<input id="kpe_unit" value="${esc(old.unit||'%')}"></label><label class="lb">Meta<input id="kpe_target" type="number" step="0.01" value="${esc(old.target??'')}"></label></div>
    <div class="create-user-grid"><label class="lb">Dirección de cumplimiento<select id="kpe_direction"><option value="min" ${old.direction==='min'?'selected':''}>Mayor o igual a la meta</option><option value="max" ${old.direction==='max'?'selected':''}>Menor o igual a la meta</option></select></label><label class="lb">Frecuencia<input id="kpe_frequency" value="${esc(old.frequency||'Mensual')}"></label></div>
    <label class="lb">Responsable<input id="kpe_owner" value="${esc(old.owner||'')}"></label>
    <label class="lb">Referencia ISO / control aplicable<input id="kpe_iso" value="${esc(old.iso||'')}"></label>
    <label class="lb">Fórmula y método de cálculo<textarea id="kpe_formula" rows="3">${esc(old.formula||'')}</textarea></label>
    <div class="row sp"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="kpiCatalogSave" data-id="${esc(id)}">Guardar KPI</button></div>`);
}

function kpiDetailRows(kpi, period, client, ignoreSnapshot = false) {
  if (!ignoreSnapshot) {
    const snap = (S.kpiSnapshots || []).find(x => x.kpiId === kpi.id && String(x.period) === String(period) && String(x.client || '') === String(client === '*' ? '' : client || ''));
    if (snap && Array.isArray(snap.details)) return snap.details;
  }
  if (kpi.source === 'manual') {
    const m = kpiMetricValue(kpi, period, client, true).measurement;
    return m ? [{ title:'Medición manual del indicador', client:client==='*'?'Global':client, who:m.evaluatedBy||m.by||'', status:kpiState(kpi,m.value), result:kpiFmt(m.value,kpi.unit), note:[m.note,m.analysis].filter(Boolean).join(' · '), ticketId:'', source:'Registro manual' }] : [];
  }
  if (isHitoMetric(kpi.metric)) return hitoScope(kpi.metric, period, client).map(x => ({ title: x.title, client: x.client || '', who: x.who || 'Sin responsable', status: x.state, result: ['En plazo', 'Entregado'].includes(x.state) ? 'Cumple' : ['Vencido', 'Fuera de plazo'].includes(x.state) ? 'Incumple' : 'Pendiente', note: hitoNote(x), ticketId: x.ticketId || '', recordId: x.recordId || '', itemId: String(x.id || ''), global: !!x.global, end: x.end, live: !x.kept, source: x.sourceLabel || 'PM Hub' }));
  const selected = kpiGanttItems().filter(x =>
    (!client || client==='*' || cmp(x.client)===cmp(client)) &&
    (!period || String(x.start||'').slice(0,7)===period || String(x.end||'').slice(0,7)===period)
  );
  const completed = x => !!(x.done || x.status==='Completado');
  const rows = [];
  if (kpi.metric === 'cycleTime') {
    kpiClosedTickets().filter(t=>t.closedAt&&t.createdAt&&(!client||client==='*'||cmp(t.client)===cmp(client))&&new Date(t.closedAt).toISOString().slice(0,7)===period).forEach(t=>{
      const days=Math.round(Math.max(0,t.closedAt-new Date(t.createdAt).getTime())/864e5*10)/10;
      rows.push({title:t.subject||`Ticket ${esc(tRef(t))}`,client:t.client||'',who:t._who||agentName(t)||'',status:kpi.target!=null&&kpi.direction==='max'?(days<=Number(kpi.target)?'Cumple':'Incumple'):'Cerrado',result:`${days} días`,note:`Cerrado ${fmtTS(t.closedAt)}`,ticketId:String(t.id),source:'Zendesk'});
    });
    return rows;
  }
  let scope = selected;
  if (kpi.metric === 'milestones') scope = selected.filter(x=>x.kind==='hito');
  scope.forEach(x=>{
    const done=completed(x), late=!!(x.end && x.end < isoDay(new Date()) && !done), assigned=!!(x.who && norm(x.who)!=='por asignar'), scheduled=!!(x.start&&x.end);
    let ok=null, label='Pendiente';
    switch(kpi.metric){
      case 'completion': ok=done; label=done?'Cumplió':'No cumplió'; break;
      case 'onTime': ok=done&&x.doneAt&&x.end?x.doneAt<=new Date(x.end+'T23:59:59').getTime():null; label=ok===true?'En plazo':ok===false?(late?'Fuera de plazo':'Sin cierre en plazo'):'Pendiente'; break;
      case 'overdue': ok=!late; label=late?'Vencido':'No vencido'; break;
      case 'unassigned': ok=assigned; label=assigned?'Asignado':'Sin responsable'; break;
      case 'coverage': ok=scheduled; label=scheduled?'Planificado':'Sin fechas completas'; break;
      case 'milestones': ok=done; label=done?'Hito cumplido':'Hito pendiente'; break;
      default: ok=done; label=done?'Completado':'Pendiente';
    }
    rows.push({title:x.title||x.project||'Actividad',client:x.client||'',who:x.who||'Sin responsable',status:label,result:ok===true?'Cumple':ok===false?'Incumple':'Pendiente',note:`${x.start||'Sin inicio'} → ${x.end||'Sin cierre'} · ${x.status||'Por iniciar'}`,ticketId:x.ticketId||'',recordId:x.recordId||'',itemId:String(x.id||''),global:!!x.global,end:x.end||'',live:x.sourceLabel!=='Ticket cerrado',source:x.sourceLabel||'PM Hub'});
  });
  return rows;
}
function kpiDetailModal(id, period, client) {
  const k=(S.kpiCatalog||[]).find(x=>x.id===id); if(!k)return;
  const result=kpiMetricValue(k,period,client), rows=kpiDetailRows(k,period,client);
  const snap=(S.kpiSnapshots||[]).find(x=>x.kpiId===k.id&&String(x.period)===String(period)&&String(x.client||'')===String(client==='*'?'':client||''));
  const body=rows.length?`<div class="table-scroll"><table class="tb"><thead><tr><th>Ticket / actividad</th><th>Cliente</th><th>Responsable</th><th>Resultado</th><th>Detalle</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${x.ticketId&&S.tickets[x.ticketId]?`<a href="#" data-act="openTicket" data-id="${esc(x.ticketId)}"><b>#${esc(x.ticketId)}</b> · ${esc(x.title)}</a>`:`<b>${esc(x.title)}</b>`}<div class="muted xs">${esc(x.source||'')}</div></td><td>${esc(x.client||'—')}</td><td>${esc(x.who||'—')}</td><td><span class="pill ${/cumpl|en plazo|entregado|asignado|planificado|no vencido/i.test(x.status||'')?'p-green':/incum|vencido|fuera de|sin responsable|sin fechas/i.test(x.status||'')?'p-red':'p-grey'}">${esc(x.status||x.result||'—')}</span></td><td class="sm">${esc(x.note||x.result||'—')}${!snap&&x.live&&x.itemId&&isAdmin()?`<div>${editBtn(x.global?'global':x.recordId,x.itemId,'Modificar fecha o responsable')}</div>`:''}</td></tr>`).join('')}</tbody></table></div>`:`<div class="empty">Este indicador no tiene tickets o actividades asociados en el periodo. ${k.source==='manual'?'Su evidencia se registra en la medición manual.':''}</div>`;
  openModal(`<div class="row sp"><div><h2>Detalle del KPI</h2><p class="muted sm">${esc(k.name)} · ${esc(kpiPeriodLabel(period))} · ${esc(client==='*'?'Global':client||'Todos los clientes')}</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <div class="kpi-detail-summary"><b>${esc(kpiFmt(result.value,k.unit))}</b><span>${esc(kpiState(k,result.value))} · ${esc(result.detail||'')}</span></div>
    ${snap?`<div class="notice-manual-ai">Cierre mensual guardado por ${esc(prettyUser(snap.savedBy))} el ${esc(fmtTS(snap.savedAt))}. Por eso no se modifica desde aquí. Si corriges fechas en el Gantt, pulsa «Actualizar cierre» para volver a calcularlo.</div>`:''}
    ${body}`);
}
function kpiSnapshotSave() {
  if(!isAdmin())return;
  const period=UI.kpiPeriod||isoDay(new Date()).slice(0,7), client=UI.kpiClient||'*', list=(S.kpiCatalog||[]).filter(k=>k.active!==false&&k.source!=='facts');
  const existing=(S.kpiSnapshots||[]).some(x=>String(x.period)===String(period)&&String(x.client||'')===String(client==='*'?'':client));
  if(existing&&!confirm(`Ya existe un cierre guardado para ${kpiPeriodLabel(period)}. ¿Deseas actualizarlo con los datos actuales?`))return;
  S.kpiSnapshots=(S.kpiSnapshots||[]).filter(x=>!(String(x.period)===String(period)&&String(x.client||'')===String(client==='*'?'':client)));
  const now=Date.now(),by=meName();
  list.forEach(k=>{
    const result=kpiMetricValue(k,period,client,true), details=kpiDetailRows(k,period,client,true);
    S.kpiSnapshots.push({id:uid(),kpiId:k.id,period,client:client==='*'?'':client,value:result.value,detail:result.detail,unit:k.unit,status:kpiState(k,result.value),details,savedAt:now,savedBy:by});
  });
  auditAdmin('Consolidó cierre mensual de KPIs',`${period} · ${client==='*'?'Global':client} · ${list.length} indicadores`);
  save(800);render();toast(`Cierre de ${kpiPeriodLabel(period)} guardado con ${list.length} indicadores y sus detalles.`);
}

function kpiCard(k, period, client) {
  const result=kpiMetricValue(k,period,client), state=kpiState(k,result.value), cls=state==='Cumple'?'good':state==='Fuera de meta'?'bad':'neutral';
  const progress=result.value===null?0:(k.direction==='max'?(Number(k.target)>0?Math.max(0,100-Number(result.value)/Number(k.target)*100):Number(result.value)===0?100:0):Number(k.target)>0?Math.min(100,Number(result.value)/Number(k.target)*100):0);
  return `<article class="kpi-card ${cls}"><div class="row sp"><span class="kpi-group">${esc(k.group||'Indicador')}</span><span class="pill ${cls==='good'?'p-green':cls==='bad'?'p-red':'p-grey'}">${esc(state)}</span></div><h3>${esc(k.name)}</h3><div class="kpi-value">${kpiFmt(result.value,k.unit)}</div><div class="kpi-target">Meta: ${k.target===null||k.target===undefined?'—':kpiFmt(k.target,k.unit)} · ${esc(k.frequency||'')}</div><div class="kpi-progress"><span style="width:${Math.max(0,Math.min(100,progress))}%"></span></div><p>${esc(result.detail)}</p><small>${esc(k.iso||'Sin referencia ISO')} · Responsable: ${esc(k.owner||'Por asignar')}</small><div class="row wrap kpi-card-actions"><button class="btn sm" data-act="kpiDetail" data-id="${esc(k.id)}" data-period="${esc(period)}" data-client="${esc(client)}">Ver detalle</button>${isAdmin()?`<button class="btn sm" data-act="kpiEdit" data-id="${esc(k.id)}">${ic('edit',12)} Modificar</button>`:''}${isHitoMetric(k.metric)&&isAdmin()?`<button class="btn sm" data-act="kpiDelete" data-id="${esc(k.id)}">Quitar</button>`:''}${k.source==='manual'&&canEditModule('kpis')&&(isAdmin()||clientOptions().some(clientOk))?`<button class="btn sm" data-act="kpiMeasure" data-id="${esc(k.id)}">Registrar medición</button>`:''}</div></article>`;
}
function kpiDashboardView(hitos = false) {
  const period=UI.kpiPeriod||isoDay(new Date()).slice(0,7), clients=clientOptions().filter(clientOk);
  const client=isAdmin()?(UI.kpiClient||'*'):(clients.includes(UI.kpiClient)?UI.kpiClient:(clients[0]||'*'));
  UI.kpiClient=client;
  const list=hitos?hitoKpiList():(S.kpiCatalog||[]).filter(k=>k.active!==false&&k.source!=='facts'&&!isHitoMetric(k.metric));
  const compliant=list.filter(k=>kpiState(k,kpiMetricValue(k,period,client).value)==='Cumple').length;
  const measured=list.filter(k=>kpiMetricValue(k,period,client).value!==null).length;
  const saved=(S.kpiSnapshots||[]).some(x=>String(x.period)===String(period)&&String(x.client||'')===String(client==='*'?'':client));
  const clientOptionsHtml=isAdmin()
    ? `<option value="*" ${client==='*'?'selected':''}>Global</option>${clientOptions().map(c=>`<option value="${esc(c)}" ${cmp(c)===cmp(client)?'selected':''}>${esc(c)}</option>`).join('')}`
    : clients.length
      ? clients.map(c=>`<option value="${esc(c)}" ${cmp(c)===cmp(client)?'selected':''}>${esc(c)}</option>`).join('')
      : `<option value="*" selected>Todos los tickets autorizados</option>`;
  return `<div class="kpi-toolbar"><label class="row sm">Periodo <input type="month" data-ch="kpiPeriod" value="${esc(period)}"></label><label class="row sm">Alcance <select data-ch="kpiClient">${clientOptionsHtml}</select></label><span class="muted sm">${esc(kpiPeriodLabel(period))}</span><span class="grow"></span>${saved?'<span class="pill p-green">Mes consolidado</span>':''}${hitos&&isAdmin()?`<button class="btn" data-act="hitoAdd">${ic('plus',14)} Añadir hito</button>`:''}${isAdmin()?`<button class="btn pri" data-act="kpiSnapshotSave">${ic('archive',14)} ${saved?'Actualizar cierre':'Guardar cierre mensual'}</button>`:''}</div>
    <div class="kpi-summary"><div class="card"><b>${list.length}</b><span>Indicadores activos</span></div><div class="card"><b>${measured}/${list.length}</b><span>Con medición disponible</span></div><div class="card"><b>${compliant}</b><span>Dentro de meta</span></div><div class="card"><b>${saved?'Sí':'No'}</b><span>Histórico consolidado</span></div></div>
    <div class="kpi-grid">${list.map(k=>kpiCard(k,period,client)).join('')||'<div class="empty">'+(hitos?'No hay hitos en la lista. Añade uno.':'No hay indicadores activos. Añade uno desde el catálogo.')+'</div>'}</div>${hitos?hitoTable(period,client,list):''}`;
}
function kpiCatalogView() {
  const all=S.kpiCatalog||[], list=all.filter(k=>!k.archived), old=all.filter(k=>k.archived&&k.id!==KPI_CONF);
  return `<div class="section-head"><div><h2>Catálogo de indicadores</h2><p class="muted sm">Cada KPI define propósito, fórmula, meta, frecuencia, responsable y referencia aplicable. Los indicadores manuales requieren registrar la evidencia del periodo.</p></div>${isAdmin()?`${isAdmin()&&defaultKpiCatalog().some(k=>!isHitoMetric(k.metric)&&!(S.kpiCatalog||[]).some(x=>x.id===k.id))?`<button class="btn" data-act="kpiDefaults">Recuperar indicadores predeterminados</button>`:''}<button class="btn pri" data-act="kpiAdd">${ic('plus',14)} Agregar KPI</button>`:''}</div>
    <div class="table-scroll"><table class="tb"><thead><tr><th>Indicador</th><th>Fuente</th><th>Meta</th><th>Frecuencia</th><th>Responsable</th><th>ISO / control</th><th>En dashboard</th><th></th></tr></thead><tbody>${list.map(k=>`<tr><td><b>${esc(k.name)}</b><div class="muted xs">${esc(k.formula||'')}</div></td><td>${k.source==='facts'?'Tickets':k.source==='gantt'?'Gantt':'Manual / SGSI'}</td><td>${esc(kpiFmt(k.target??null,k.unit))}</td><td>${esc(k.frequency||'—')}</td><td>${esc(k.owner||'—')}</td><td>${esc(k.iso||'—')}</td><td><input type="checkbox" data-ch="kpiActive" data-id="${esc(k.id)}" ${k.active!==false?'checked':''} ${isAdmin()?'':'disabled'}></td><td>${isAdmin()?`<button class="ibtn" data-act="kpiEdit" data-id="${esc(k.id)}">${ic('edit',13)}</button><button class="ibtn" data-act="kpiDelete" data-id="${esc(k.id)}">${ic('trash',13)}</button>`:''}</td></tr>`).join('')}</tbody></table></div>${old.length&&isAdmin()?`<details style="margin-top:14px"><summary>KPIs archivados (${old.length})</summary>${old.map(k=>`<div class="row sp kf-ver"><span>${esc(k.name)}</span><button class="btn sm" data-act="kpiRestore" data-id="${esc(k.id)}">Restaurar</button></div>`).join('')}</details>`:''}`;
}
function kpiGanttView() {
  const list=(S.kpiCatalog||[]).filter(k=>k.source==='gantt'&&!k.archived);
  return `<div class="section-head"><div><h2>Mediciones que se alimentan del Gantt</h2><p class="muted sm">Activa o desactiva las métricas que aparecerán en el Dashboard KPI. Las cifras se calculan desde el Gantt general y sus actividades vinculadas.</p></div></div>
    <div class="kpi-gantt-list">${list.map(k=>`<label class="kpi-gantt-row"><span><b>${esc(k.name)}</b><small>${esc(k.formula||'')}</small><em>${esc(k.iso||'')}</em></span><input type="checkbox" data-ch="kpiActive" data-id="${esc(k.id)}" ${k.active!==false?'checked':''} ${isAdmin()?'':'disabled'}></label>`).join('')||'<div class="empty">No hay mediciones Gantt configuradas.</div>'}</div>
    ${isAdmin()?`<button class="btn pri" data-act="kpiAdd" style="margin-top:14px">${ic('plus',14)} Añadir medición desde Gantt</button>`:''}`;
}
function kpiView() {
  hitoMemo=null; ensureHitoKpis();
  const tab=kpiTabNow();
  return `<div class="page wide-page kpi-page"><div class="section-head"><div><h1>KPIs e indicadores</h1><p class="lead">Pide el indicador que necesitas y consúltalo por mes, cliente, tipo, área o responsable.</p></div><span class="pill p-inference">ISO/IEC 27001:2022 · referencia</span></div>
    <div class="kpi-tabs">${kpiTabsShown().map(([k,n])=>`<button class="${tab===k?'on':''}" data-act="kpiTab" data-tab="${k}">${n}</button>`).join('')}${isAdmin()?`<button data-act="kpiTabs" title="Elegir qué pestañas ven los demás usuarios">${ic('settings',13)} Qué ven los demás</button>`:''}</div>
    ${tab==='tickets'?kfTicketsView():tab==='history'?kfHistoryView():tab==='catalog'?kpiCatalogView():tab==='gantt'?kpiGanttView():kpiDashboardView(tab==='hitos')}
    <div class="kpi-footnote">Los KPI propuestos son una base configurable, no una lista obligatoria de ISO/IEC 27001. Deben ajustarse al alcance del SGSI, los riesgos, los objetivos aprobados, la aplicabilidad de los controles y la disponibilidad de datos verificables.</div>
  </div>`;
}


function teamSubnav(active) {
  const items = [
    ['team','Equipo y accesos','users'],
    ['teamActivity','Actividad reciente','clock'],
    ['teamAudit','Auditoría','file']
  ];
  return `<div class="team-subnav" role="navigation" aria-label="Subpáginas del equipo">${items.map(([v,label,icon])=>`<button class="btn ${active===v?'pri':''}" data-act="nav" data-v="${v}">${ic(icon,14)} ${label}</button>`).join('')}</div>`;
}
function teamPage() {
  return `<div class="page wide-page"><div class="section-head"><div><h1>Administración del equipo</h1><p class="lead">Gestiona integrantes, cuentas, contraseñas, perfiles, módulos y clientes autorizados.</p></div></div>${teamSubnav('team')}${adminMode()?usersCard():adminLockHTML('Administrar cuentas y permisos')}</div>`;
}
function teamActivityPage() {
  const logs=(S.log||[]).slice().sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,100);
  const rows=logs.map(l=>{
    const tid=String(l.tid||''), canOpen=!!(tid&&S.tickets[tid]);
    return `<tr ${canOpen?`class="click" data-act="openTicket" data-id="${esc(tid)}"`:''}>
      <td class="muted sm" style="white-space:nowrap">${esc(fmtTS(l.at))}</td>
      <td><b>${esc(l.by==='IA'?'IA':prettyUser(l.by||'Sistema'))}</b></td>
      <td>${esc(l.client||'—')}</td>
      <td>${tid?`#${esc(tid)}`:'—'}</td>
      <td>${esc(l.txt||'Actividad registrada')}</td>
    </tr>`;
  }).join('');
  return `<div class="page wide-page"><div class="section-head"><div><h1>Actividad reciente del equipo</h1><p class="lead">Movimientos y actualizaciones registrados en PM Hub.</p></div><span class="pill p-grey">${logs.length} registros</span></div>${teamSubnav('teamActivity')}<div class="card team-activity-card"><div class="table-scroll"><table class="tb"><thead><tr><th>Fecha</th><th>Usuario</th><th>Cliente</th><th>Ticket</th><th>Actividad</th></tr></thead><tbody>${rows||'<tr><td colspan="5" class="muted">Todavía no hay actividad registrada.</td></tr>'}</tbody></table></div></div></div>`;
}
function teamAuditPage() {
  const items=(S.adminAudit||[]).slice().reverse().slice(0,100);
  return `<div class="page wide-page"><div class="section-head"><div><h1>Auditoría del equipo</h1><p class="lead">Registro de cambios administrativos en cuentas, permisos y configuración.</p></div></div>${teamSubnav('teamAudit')}${!adminMode()?adminLockHTML('La auditoría'):hasDb()?auditView():`<div class="card team-audit-card">${items.length?items.map(x=>`<article class="audit-mini"><b>${esc(prettyUser(x.by||'Sistema'))}</b><span>${esc(x.action||'Cambio administrativo')} · ${esc(fmtTS(x.at))}</span><small>${esc(x.detail||'')}</small></article>`).join(''):'<div class="empty">No hay cambios administrativos registrados.</div>'}</div>`}</div>`;
}
function myTicketsView() {
  if (!isAdmin() && UI.myTickets.loading) return `<div class="page wide-page my-tickets-page"><div class="empty"><span class="spin">${ic('refresh',20)}</span><p>Verificando la membresía actual de Slack para tus tickets…</p><p class="muted sm">La lista aparecerá cuando termine la comprobación de membresía en Slack.</p></div></div>`;
  if (UI.slackView.loading && UI.slackView.origin === 'myTickets') return `<div class="page wide-page my-tickets-page"><div class="empty"><span class="spin">${ic('refresh',20)}</span><p>Abriendo requerimiento…</p></div></div>`;

  const approvedIds = new Set([...(S.slackNoTicket || []).map(String), ...(!isAdmin() ? (C.allowedSlackChannelIds || []).map(String) : []), ...(C.channels || []).filter(c => c.approvedAsSlackTicket === true).map(c => String(c.id))]);
  const records = filterTickets({}, true).filter(t => {
    const channelId = String(t.slackId || '').trim();
    if (!channelId) return false;
    if (isSlackOnlyRecord(t)) {
      const workerAllowed = isAdmin() || ticketAllowedBySlack(t.id) || allowedSlackChannelForMe(channelId);
      if (workerAllowed && approvedIds.has(channelId) && t.slackOnlyActive === false) t.slackOnlyActive = true;
      return t.slackOnlyActive !== false && approvedIds.has(channelId) && workerAllowed;
    }
    return isAdmin() || ticketAllowedBySlack(t.id);
  });
  const q = norm(UI.myTickets.q || '');
  const originFilter = UI.myTickets.origin || 'all';
  const statusFilter = UI.myTickets.status || 'all';
  const clientFilter = UI.myTickets.client || 'all';
  const clientOptions = [...new Set(records.map(t => String(t.client || 'Sin cliente')))].sort((a,b)=>a.localeCompare(b,'es'));
  const matches = records.filter(t => {
    const originOk = originFilter === 'all' || (originFilter === 'slack' ? isSlackOnlyRecord(t) : !isSlackOnlyRecord(t));
    const statusOk = statusFilter === 'all' || norm(statusOf(t)) === norm(statusFilter);
    const clientOk = clientFilter === 'all' || String(t.client || 'Sin cliente') === clientFilter;
    const queryOk = !q || norm(`${t.id} ${t.ticketCode || ''} ${t.subject || ''} ${t.client || ''} ${t.slackName || ''} ${isSlackOnlyRecord(t) ? 'solo slack' : 'zendesk'}`).includes(q);
    return originOk && statusOk && clientOk && queryOk;
  });
  const zendeskCount = matches.filter(t => !isSlackOnlyRecord(t)).length;
  const slackOnlyCount = matches.filter(t => isSlackOnlyRecord(t)).length;
  const slackIdentity = C.me && C.me.slackIdentity ? C.me.slackIdentity : null;
  const noTicketsMessage = !records.length && !isAdmin() && slackIdentity
    ? (!slackIdentity.recognized
      ? (slackIdentity.reason === 'ambiguous_name' || slackIdentity.reason === 'ambiguous_email'
        ? 'No se pudo identificar tu cuenta Slack porque hay más de una coincidencia. La cuenta PM Hub debe tener un correo único o un nombre completo que coincida con Slack.'
        : 'No se pudo vincular tu cuenta PM Hub con Slack. Comprueba que el nombre completo o correo de tu usuario coincida con su perfil de Slack. No necesitas crear otra cuenta ni compartir tu ID técnico.')
      : `Tu cuenta Slack fue reconocida como ${esc(slackIdentity.displayName || prettyUser(meName()))}, pero no se encontraron tickets asociados a canales a los que pertenezcas y que estén vinculados a Zendesk o aprobados como Solo Slack.`)
    : (records.length ? 'No hay resultados para tu búsqueda.' : 'Todavía no tienes requerimientos autorizados. Los tickets Zendesk + Slack aparecen si perteneces al canal; los de solo Slack aparecen cuando el administrador los activa para uno de tus clientes y tú perteneces al canal.');
  const rows = matches.map(t => {
    const channel = C.channels.find(c => String(c.id) === String(t.slackId));
    const channelName = channel?.name || t.slackName || 'Canal Slack';
    const updated = t.updatedAt ? new Date(t.updatedAt).toLocaleString('es-PE') : '—';
    const kind = isSlackOnlyRecord(t) ? 'Solo Slack' : 'Zendesk + Slack';
    const ref = isSlackOnlyRecord(t) ? (t.ticketCode || 'Requerimiento Slack') : `Ticket ${esc(tRef(t))}`;
    const action = isSlackOnlyRecord(t) ? 'openSlackOnlyTicket' : 'openTicket';
    return `<tr class="my-ticket-row" data-origin="${isSlackOnlyRecord(t) ? 'slack' : 'zendesk'}" data-status="${esc(statusOf(t))}" data-client="${esc(t.client || 'Sin cliente')}" data-ticket-search="${esc(norm(`${t.id} ${t.ticketCode || ''} ${t.subject || ''} ${t.client || ''} ${channelName} ${kind}`))}">
      <td><span class="pill ${isSlackOnlyRecord(t) ? 'p-inference' : 'p-green'}">${kind}</span></td>
      <td><b>${esc(t.subject || ref)}</b><div class="muted xs">${esc(ref)}</div></td>
      <td>${esc(t.client || '—')}</td>
      <td><span class="pill p-grey">${esc(statusOf(t))}</span></td>
      <td><span class="my-ticket-channel">#${esc(channelName)}</span></td>
      <td class="muted sm">${esc(updated)}</td>
      <td><button class="btn sm ${isSlackOnlyRecord(t) ? 'pri' : ''}" data-act="${action}" data-id="${esc(t.id)}">Abrir</button></td>
    </tr>`;
  }).join('');

  return `<div class="page wide-page my-tickets-page my-tickets-unified">
    <div class="section-head"><div><h1>Mis tickets</h1><p class="lead">Un solo listado con los requerimientos Zendesk + Slack y los que el administrador autorizó exclusivamente en Slack. Solo aparecen los tickets de canales en los que tu cuenta pertenece realmente.</p></div><button class="btn" data-act="refresh">${ic('refresh',14)} Actualizar</button></div>
    ${SH.err ? `<div class="login-err">${esc('No se pudo confirmar la sincronización compartida: ' + SH.err)}</div>` : UI.slackErr ? `<div class="login-err">${esc(UI.slackErr)}</div>` : ''}
    <div class="my-ticket-summary">
      <div class="card"><b>${zendeskCount}</b><span>Zendesk + Slack</span></div>
      <div class="card"><b>${slackOnlyCount}</b><span>Solo Slack</span></div>
      <div class="card"><b>${matches.length}</b><span>Total de requerimientos</span></div>
    </div>
    <div class="slack-list-toolbar my-tickets-toolbar"><input type="search" data-ch="myTicketsSearch" value="${esc(UI.myTickets.q || '')}" placeholder="Buscar por código, asunto, cliente o canal…" aria-label="Buscar en Mis tickets"><span class="muted sm" data-my-ticket-count>${matches.length} requerimiento(s)</span></div>
    <div class="row wrap my-ticket-filters">
      <label class="lb">Origen<select data-ch="myTicketsOrigin"><option value="all" ${originFilter==='all'?'selected':''}>Todos</option><option value="zendesk" ${originFilter==='zendesk'?'selected':''}>Zendesk + Slack</option><option value="slack" ${originFilter==='slack'?'selected':''}>Solo Slack</option></select></label>
      <label class="lb">Estado<select data-ch="myTicketsStatus"><option value="all" ${statusFilter==='all'?'selected':''}>Todos los estados</option>${[...new Set(records.map(t=>statusOf(t)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).map(s=>`<option value="${esc(s)}" ${statusFilter===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label>
      <label class="lb">Referencia<select data-ch="myTicketsClient"><option value="all" ${clientFilter==='all'?'selected':''}>Todos</option>${clientOptions.map(c=>`<option value="${esc(c)}" ${clientFilter===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
      <button class="btn sm" data-act="myTicketsClearFilters">Limpiar filtros</button>
    </div>
    <section class="my-ticket-section">
      ${matches.length ? `<div class="table-scroll"><table class="tb my-tickets-table my-ticket-unified-table"><thead><tr><th>Origen</th><th>Requerimiento</th><th>Referencia</th><th>Estado</th><th>Canal Slack</th><th>Última actividad</th><th>Acceso</th></tr></thead><tbody>${rows}</tbody></table></div><div class="empty" data-my-ticket-empty hidden>No hay resultados para tu búsqueda.</div>` : `<div class="empty">${noTicketsMessage}</div>`}
    </section>
    <p class="muted xs my-tickets-security-note">La autorización se verifica en el Worker: aprobación del administrador para Solo Slack, membresía real del usuario y acceso del bot. No depende de seleccionar un cliente. La interfaz no concede acceso por sí sola.</p>
  </div>`;
}
function viewBody() {
  switch (UI.route.v) {
    case 'ticket': return S.tickets[UI.route.id] ? ticketView(S.tickets[UI.route.id]) : '<div class="empty">Ticket no encontrado</div>';
    case 'tickets': return isAdmin() ? ticketsView() : myTicketsView();
    case 'home': return homeView();
    case 'myTickets': return myTicketsView();
    case 'portfolio': return intakeView();
    case 'gantt': return isAdmin() ? globalGanttView(UI.globalGanttScope === 'user' ? 'user' : 'all', UI.globalGanttTargetUser || meName()) : globalGanttUserView();
    case 'ganttUser': return isAdmin() ? globalGanttView('user', UI.globalGanttTargetUser || meName()) : globalGanttUserView();
    case 'kpis': return kpiView();
    case 'inbox': return inboxView();
    case 'intake': return intakeView();
    case 'meetings': return clientMeetingsView();
    case 'status': return statusView();
    case 'clientStatus': return clientStatusView();
    case 'slack': return isAdmin() ? slackView() : myTicketsView();
    case 'slackSearch': return isAdmin() ? slackSearchView() : crAskView();
    case 'cal': return calView();
    case 'owed': return owedView();
    case 'pending': return pendingView();
    case 'daily': return dailyView();
    case 'templates': return templatesView();
    case 'archive': return archiveView();
    case 'settings': return settingsView();
    case 'team': return teamPage();
    case 'teamActivity': return teamActivityPage();
    case 'teamAudit': return teamAuditPage();
    default: return dashView();
  }
}

/* ---------- piezas reutilizables ---------- */
const tagT = t => `<span class="tag t-${t}">${({ slack: 'SLACK', sop: 'SOP', otro: 'OTRO' })[t] || String(t).toUpperCase()}</span>`;
const ownP = o => `<span class="pill p-${o}">${OWN[o] || o}</span>`;
function flagsHTML(t) {
  const f = [];
  if (t.readyToClose) f.push('<span class="pill p-grey">Cerrar</span>');
  if (clientWaiting(t)) f.push('<span class="pill p-red">Responder</span>');
  if (overdueCount(t)) f.push('<span class="pill p-red">Vencido</span>');
  return f.join(' ');
}
const stDot = s => `<span class="status-dot" style="background:${({ new: '#f5a623', open: '#cc3340', pending: '#1f73b7', hold: '#2f3941', solved: '#87929d', closed: '#c2c8cc', deleted: '#c2c8cc' })[s] || '#87929d'}"></span>`;
const zdLink = t => C.base ? `${C.base}/agent/tickets/${t.id}` : '';
const slLink = t => t.slackId && C.workspaceUrl ? `${C.workspaceUrl}archives/${t.slackId}` : '';

/* ---------- dashboards ---------- */
function entregaCell(t) {
  const dv = deliveryOf(t); if (!dv) return '<span class="muted">sin fecha</span>';
  const late = parseDue(dv.date) < new Date();
  return `<span ${late ? 'style="color:var(--red);font-weight:600"' : ''}>${fmtDue(dv.date)}</span>`;
}
function findDash(id) { for (const f of S.folders) for (const d of f.dashboards) if (d.id === id) return d; return null; }
const agentsList = () => [...new Set(Object.values(S.tickets).map(t => t.assigneeId).filter(Boolean))].map(id => [String(id), (C.users[id] && C.users[id].name) || 'Agente ' + id]).sort((a, b) => a[1].localeCompare(b[1]));
const filtersActive = f => !!(f && ((f.types && f.types.length) || f.status || f.client || f.owner || f.slack || f.tech || f.zd || f.agent || f.chan || f.attention || f.q || f.area || f.who));
/* «Cancelado» no existe como estado base de Zendesk: llega como estado personalizado o como opción de un campo de estado. */
const isCancelLabel = v => /^(cancelad|cancelled|canceled|anulad|desestimad|descartad)/.test(norm(v || '').trim());
let CANCEL_OPTS = { src: null, set: new Set() };
function cancelOpts() {
  if (CANCEL_OPTS.src !== C.fields) CANCEL_OPTS = { src: C.fields, set: new Set((C.fields || []).filter(f => /estado|status|situacion|etapa|fase/.test(norm(f.title))).flatMap(f => (f.options || []).filter(o => isCancelLabel(o.name)).map(o => f.id + ':' + o.value))) };
  return CANCEL_OPTS.set;
}
const zdStateOf = id => (C.zdSt || {})[String(id)] || null;
function zdCancelled(t) {
  const st = zdStateOf(t.id), z = UI.zdm.t[String(t.id)], opts = cancelOpts();
  return !!(t.cancelled || isCancelLabel(st ? st.name : z && z.state) || (opts.size && (t.fields || []).some(c => c.value && opts.has(c.id + ':' + c.value))));
}
const zdOpen = t => !(t.zdClosed || ['solved', 'closed', 'deleted'].includes(t.zdStatus) || zdCancelled(t));
/* Un registro manual con número de ticket sigue el estado de ese ticket en Zendesk, si el cliente coincide. */
function linkedZd(t) {
  if (!t.manualStatus || !/^\d+$/.test(String(t.ticketNo || ''))) return null;
  const x = zdStateOf(t.ticketNo); return x && (!x.client || norm(x.client) === norm(t.client)) ? x : null;
}
const zdStDone = x => !!x && (['solved', 'closed'].includes(x.status) || isCancelLabel(x.name));
const zdGone = t => !!(t.closedRec || !zdOpen(t) || zdStDone(linkedZd(t)));
const cancelOf = t => !!(zdCancelled(t) || isCancelLabel((linkedZd(t) || {}).name) || (t.rep && t.rep.estado === 'Cancelado'));
/* Pregunta a Zendesk el estado actual de todo lo que la plataforma muestra abierto. No depende del buscador ni de leer los comentarios. */
async function checkZdStatus() {
  const ids = [...new Set([...Object.values(S.tickets).filter(t => !isSlackOnlyRecord(t)).map(t => String(t.id)), ...(S.statusManual || []).map(t => String(t.ticketNo || ''))])].filter(x => /^\d{1,15}$/.test(x)), got = {};
  C.zdStErr = '';
  try { for (let i = 0; i < ids.length; i += 100) Object.assign(got, (await api('/zd/status?ids=' + ids.slice(i, i + 100).join(','))).tickets || {}); }
  catch (e) { C.zdStErr = e.status === 404 ? 'publica también el worker.js v6.7.2' : e.message; }
  C.zdSt = { ...(C.zdSt || {}), ...got };
  for (const [id, x] of Object.entries(got)) {
    const t = S.tickets[id]; if (!t) continue;
    t.zdStatus = x.status; t.zdClosed = ['solved', 'closed', 'deleted'].includes(x.status); t.readyToClose = !zdOpen(t) || !!t.slackArchived;
  }
}
const showTicket = t => !S.settings.purgeClosed || (zdOpen(t) && statusOf(t) !== 'Cerrado');   // «solo abiertos»: lo cerrado en Zendesk no se muestra ni cuenta, aunque aún no se haya limpiado
function filterTickets(f, includeSlackOnly = true) {
  return Object.values(S.tickets).filter(t => {
    if (isSlackOnlyRecord(t) && !includeSlackOnly) return false;
    if (!showTicket(t)) return false;
    const aclAllowed = !isAdmin() && (ticketAllowedBySlack(t.id) || (isSlackOnlyRecord(t) && allowedSlackChannelForMe(t.slackId)));
    // Los colaboradores solo ven tickets autorizados por el Worker tras comprobar
    // membresía real en el canal de Slack asociado. La asignación de cliente no basta.
    if (!isAdmin() && !aclAllowed) return false;
    if (f.types && f.types.length && !f.types.includes(kindOf(t))) return false;
    if (f.status && statusOf(t) !== f.status) return false;
    if (f.client && norm(t.client) !== norm(f.client)) return false;
    const ns = nextStep(t); if (f.owner && (!ns || ns.owner !== f.owner)) return false;
    if (f.slack === 'linked' && (!t.slackId || isSlackOnlyRecord(t))) return false; if (f.slack === 'unlinked' && t.slackId) return false; if (f.slack === 'only' && !isSlackOnlyRecord(t)) return false;
    if (isSlackOnlyRecord(t) && t.slackOnlyActive === false) return false;
    if (f.tech && norm(techOf(t).name) !== norm(f.tech)) return false;
    if (f.zd && t.zdStatus !== f.zd) return false;
    if (f.agent && String(t.assigneeId || '') !== f.agent) return false;
    if (f.chan === 'open' && (!t.slackId || t.slackArchived)) return false; if (f.chan === 'none' && t.slackId) return false;
    if (f.q && !norm(`${t.id} ${t.ticketCode || ''} ${t.subject} ${t.client} ${t.slackName || ''}`).includes(norm(f.q).replace(/^#/, ''))) return false;
    if (f.attention && !needsAttention(t)) return false;
    return true;
  }).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}
/* ---------- ticket ---------- */
function ticketView(t) {
  const slackOnly = isSlackOnlyRecord(t);
  const full = isAdmin() || (canViewModule('ticket') && ticketAllowedBySlack(t.id));
  let allowedTabs;
  if (slackOnly) {
    // El ticket Slack-only reutiliza el espacio de trabajo del ticket Zendesk,
    // pero nunca muestra una pestaña ni acciones de Zendesk.
    // El Gantt del ticket forma parte de su seguimiento: se muestra a quien ya
    // puede abrir el requerimiento y tiene Mi Gantt, Gantt general o permiso de ticket.
    allowedTabs = ['seg','gantt','slack','access','history'];
    if (canViewModule('meetings') || isAdmin()) allowedTabs.push('meet');
    if (canViewModule('templates') || isAdmin()) allowedTabs.push('tpl');
  } else {
    allowedTabs = ['seg','conv','access','history'];
    if (canViewModule('gantt') || canViewModule('ganttUser') || canViewModule('myTickets')) allowedTabs.push('gantt');
    if (canViewModule('slack') || ticketAllowedBySlack(t.id) || allowedSlackChannelForMe(t.slackId)) allowedTabs.push('slack');
    if (canViewModule('meetings')) allowedTabs.push('meet');
    if (canViewModule('templates')) allowedTabs.push('tpl');
  }
  let tab = UI.tab[t.id] || 'seg';
  if (!allowedTabs.includes(tab)) tab = 'seg';
  UI.tab[t.id] = tab;
  const T = (k, icon, label) => `<button class="${tab === k ? 'on' : ''}" data-act="ttab" data-id="${esc(t.id)}" data-k="${k}">${ic(icon, 15)}${label}</button>`;
  const ru = C.users[t.requesterId], ag = C.users[t.assigneeId];
  const body = ({ conv: convTab, slack: slackTab, seg: segTab, gantt: ganttTab, meet: meetTab, tpl: tplTab, req: requirementTab, access: ticketAccessTab, history: ticketHistoryTab })[tab](t);

  const canManage = isAdmin() || (canEditModule('ticket') && ticketAllowedBySlack(t.id));
  const aiCollapsed = !!UI.aiPanelCollapsed;
  const aiAside = isAdmin() ? (aiCollapsed
    ? `<aside class="tk-right ai-collapsed"><button class="ai-restore" data-act="aiPanelToggle" title="Mostrar Asistente IA privado">${ic('spark',18)}<span>IA</span></button></aside>`
    : `<aside class="tk-right">${aiPanel(t)}</aside>`) : '';
  return `<div class="crumbs"><span>${esc(t.client || 'Sin cliente')}</span><span>${esc(ru ? ru.name : contactName(t) || 'Solicitante')}</span><span>${tagOf(t)} <b>Ticket ${esc(tRef(t))}</b></span><span class="grow" style="flex:1"></span>
      ${!slackOnly && zdLink(t) ? `<a href="${zdLink(t)}" target="_blank" rel="noopener">${ic('ext', 14)} Abrir en Zendesk</a>` : ''}${slLink(t) ? `<a href="${slLink(t)}" target="_blank" rel="noopener">${ic('hash', 14)} Abrir canal de Slack</a>` : ''}</div>
    ${slackOnly && !canEditModule('ticket') ? '<div class="notice-manual-ai" style="margin:10px 0">Modo consulta: puedes revisar el requerimiento y su Gantt; la edición depende de los permisos asignados por la administradora.</div>' : ''}<div class="tk ${isAdmin() ? (aiCollapsed ? 'tk-ai-collapsed' : '') : 'tk-no-ai'}"><aside class="tk-left">${propsHTML(t, ru, ag)}</aside>
    <section class="tk-center"><div class="tk-head"><div><h2>${esc(t.subject)}</h2><div class="muted sm">${esc(slackOnly ? kindName(t) + ' gestionado en Slack' : t.formName || kindName(t))} · creado ${fmtTS(t.createdAt)} · actividad ${ago(lastActivity(t))}</div></div>
      <div class="row"><button class="btn" data-act="refreshOne" data-id="${t.id}" title="${slackOnly ? 'Traer lo último de Slack' : 'Traer lo último de Zendesk y Slack'}">${ic('refresh', 14)} Actualizar</button>${canEditModule('status') ? `<button class="btn" data-act="timeEntryAdd" data-id="${t.id}" title="Registrar tiempo trabajado">${ic('clock',14)} Horas</button>` : ''}${canManage ? `<button class="btn" data-act="archiveOnly" data-id="${t.id}" title="Archiva el ticket sin generar resumen">${ic('archive', 14)} Archivar</button><button class="btn pri" data-act="closeTicket" data-id="${t.id}" ${UI.busy['close' + t.id] ? 'disabled' : ''} title="Arma el resumen final para revisarlo y firmarlo antes de archivar">${ic('archive', 14)} ${UI.busy['close' + t.id] ? 'Generando…' : 'Cerrar con resumen'}</button>` : ''}</div></div>
      <div class="tk-tabs">${T('seg', 'check', 'Seguimiento')}${allowedTabs.includes('gantt') ? T('gantt', 'chart', 'Gantt y plan') : ''}${slackOnly ? '' : T('conv', 'mail', 'Zendesk')}${allowedTabs.includes('slack') ? T('slack', 'hash', 'Slack') : ''}${allowedTabs.includes('meet') ? T('meet', 'mic', 'Reuniones') : ''}${allowedTabs.includes('access') ? T('access', 'users', 'Involucrados') : ''}${T('history', 'clock', 'Historial')}${allowedTabs.includes('tpl') ? T('tpl', 'file', 'Plantillas') : ''}</div>
      <div class="tk-body">${body}</div></section>
    ${aiAside}</div>`;
}
function propsHTML(t, ru, ag) {
  if (isSlackOnlyRecord(t)) return slackOnlyPropsHTML(t);
  const ns = nextStep(t);
  const sug = slackSuggestions(t).slice(0, 60);
  const slackBlock = t.slackId
    ? `<div class="field row sp"><span>${ic('hash', 14)} ${esc(t.slackName)}${t.slackAuto ? ` <span class="muted sm">(auto${t.slackMatch && t.slackMatch !== t.id ? ' por ' + esc(t.slackMatch) : ''})</span>` : ''}</span>${isAdmin() ? `<button class="ibtn" data-act="unlinkSlack" data-id="${t.id}" title="Desvincular">${ic('x', 14)}</button>` : ''}</div>${t.slackArchived ? '<div class="sm" style="color:var(--amber);margin-top:4px">Canal archivado</div>' : t.slackUnreadable ? '<div class="sm" style="color:var(--amber);margin-top:4px">Invita al bot de PM Hub al canal para leer la actividad</div>' : ''}`
    : (isAdmin() && C.channels.length ? `<select data-ch="linkSlack" data-id="${t.id}"><option value="">Vincular canal…</option>${sug.filter(c => c.is_member !== false).map(c => `<option value="${c.id}">#${esc(c.name)}${c.archived ? ' (archivado)' : ''}</option>`).join('')}</select>` : `<div class="field ro muted">${!isAdmin() ? 'Canal pendiente de vinculación por el administrador' : C.health && !C.health.slack ? 'Slack no configurado en el Worker' : UI.slackErr ? 'Error de Slack (ver pestaña Slack)' : 'Sin canales (aún)'}</div>`);
  const zf = zdFields(t), dv = deliveryOf(t);
  return `<div class="fgrid"><label class="lb">Solicitante</label><div class="field ro">${esc(ru ? ru.name : '—')}<div class="muted sm">${esc(ru ? ru.email : '')}</div></div>
    <label class="lb">Agente asignado</label><div class="field ro">${esc(ag ? ag.name : '—')}</div>
    <label class="lb">Responsable técnico</label><div class="field ro">${techCell(t)}</div>
    <label class="lb">Estado en Zendesk</label><div class="field ro">${stDot(t.zdStatus)}${esc(t.zdStatus)}</div>
    <label class="lb">Estado general PM Hub</label>${canEditModule('ticket')?`<select data-ch="internal" data-id="${t.id}"><option value="">Automático (${esc(derivedStatus(t))})</option>${ticketStatusOptions().map(s => `<option ${t.internal === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`:`<div class="field ro">${esc(statusOf(t))}</div>`}${sigLine(t, 'estado')}${(t.statusHistory||[]).length ? `<div class="muted sm">Último cambio: ${esc(prettyUser((t.statusHistory||[]).slice(-1)[0].by))} · ${esc(fmtTS((t.statusHistory||[]).slice(-1)[0].at))}</div>` : ''}
    <label class="lb">Tipo</label><div class="field ro">${tagOf(t)} ${esc(t.formName)}</div>
    <label class="lb">Cliente</label><div class="field ro">${esc(t.client || '—')}</div>
    ${ticketHoursBox(t)}
    <label class="lb">Fecha de cierre</label>${canEditModule('ticket')?`<input type="date" data-ch="delivery" data-id="${t.id}" value="${esc(dv ? dv.date : '')}">`:`<div class="field ro">${esc(dv?fmtDue(dv.date):'Sin fecha registrada')}</div>`}<div class="muted sm" style="margin-top:3px">${dv ? (dv.src === 'zendesk' ? 'Desde Zendesk: ' + esc(norm(dv.title)==='fecha de entrega'?'Fecha de cierre':dv.title) : 'Puesta a mano (solo en esta web)') : 'Sin fecha de cierre registrada'}</div>
    <label class="lb">Canal de Slack</label>${slackBlock}
    <label class="lb">Etiquetas</label><div class="field ro ztags">${(t.tags || []).map(x => `<span class="ztag">${esc(x)}</span>`).join('') || '—'}</div>
    <label class="lb">Siguiente paso</label><div class="field ro">${ns ? `${esc(ns.text)}<div style="margin-top:6px">${ownP(ns.owner)} <span class="muted sm">${ns.due ? 'vence ' + fmtDue(ns.due) : ''}</span></div>` : '<span class="muted">Sin pasos pendientes</span>'}</div>
    ${zf.length ? `<details style="margin-top:14px"><summary>Campos de Zendesk (${zf.length})</summary>${zf.map(x => `<label class="lb">${esc(norm(x.title)==='fecha de entrega'?'Fecha de cierre':x.title)}</label><div class="field ro">${esc(x.value)}</div>`).join('')}</details>` : ''}</div>`;
}
function convTab(t) {
  const cs = (C.comments[t.id] || []).filter(c => canViewModule('ticket') || c.public === true);
  if (!cs.length) return '<div class="empty">Sin comentarios cargados. Pulsa actualizar.</div>';
  return cs.map(c => `<div class="msg"><div class="av ${c.side === 'inference' ? 'inf' : ''}">${esc(initials(c.author))}</div><div style="min-width:0"><div class="mh"><b>${esc(c.author)}</b> <span class="muted">· ${fmtTS(c.at)}</span> ${ownP(c.side)}${c.public ? '' : ' <span class="pill p-grey">nota interna</span>'}</div><div class="bub ${c.public ? (c.side === 'cliente' ? '' : 'inf') : 'note'}">${esc(c.body) || '<span class="muted">(sin texto)</span>'}${c.att.length ? `<div class="muted sm" style="margin-top:8px">Adjuntos: ${esc(c.att.join(', '))}</div>` : ''}</div></div></div>`).join('');
}
function slackWhy(t) {
  if (UI.slackErr) return `<b>Motivo:</b> ${esc(UI.slackErr)}`;
  if (!C.channels.length) return '<b>Motivo:</b> todavía no se han leído los canales de Slack. Pulsa «Actualizar canales» y espera unos segundos.';
  if (!C.channels.some(c => c.is_member !== false)) return '<b>Motivo:</b> el bot de PM Hub no es miembro de los canales visibles. Invítalo a los canales que deban vincularse y vuelve a actualizar.';
  return `<b>Motivo:</b> no se encontró una coincidencia inequívoca para los números <b>${esc(ticketNums(t).join(', '))}</b> en el nombre, tema o propósito de los canales accesibles. Si el canal tiene otro nombre, vincúlalo manualmente desde el panel del ticket.`;
}
function slackTab(t) {
  if (!t.slackId) return `<div class="empty">Este ticket no tiene canal de Slack vinculado.<div style="margin-top:12px;color:var(--ink)">${slackWhy(t)}</div></div>`;
  const ms = C.slack[t.id] || [];
  if (!ms.length) return `<div class="empty">No hay mensajes cargados todavía.<div style="margin-top:12px"><button class="btn pri" data-act="${isSlackOnlyRecord(t) ? 'slackOnlyRefresh' : 'refreshOne'}" data-id="${esc(t.id)}">${ic('refresh',14)} Actualizar ${isSlackOnlyRecord(t) ? 'Slack' : 'ticket'}</button></div></div>`;
  return `${C.slackUsers[t.id]?.__namesUnavailable ? '<div class="notice-manual-ai">Slack no devolvió nombres de usuarios. Habilita users:read en la aplicación de Slack y vuelve a autorizarla.</div>' : ''}<div class="sl">${ms.map(m => { const author = slackDisplayName(t.id, m.user); return `<div class="msg"><div class="av inf">${esc(initials(author))}</div><div style="min-width:0"><div class="mh"><b>${esc(author)}</b> <span class="muted">· ${fmtTS(m.at)}${m.thread ? ' · en hilo' : ''}</span></div><div class="bub">${esc(slackText(m.text, C.slackUsers[t.id] || {}))}</div></div></div>`; }).join('')}</div>`;
}

/* --- seguimiento --- */
function segTab(t) {
  const canEditFollowup = isAdmin() || canEditModule('ticket');
  const disabled = canEditFollowup ? '' : 'disabled';
  const viewNotice = canEditFollowup ? '' : '<div class="notice-manual-ai" style="margin-bottom:12px">Modo consulta: puedes revisar el seguimiento, pero no modificar pasos ni recordatorios con este perfil.</div>';
  const steps = (t.steps || []).slice().sort((a, b) => (a.done - b.done) || (a.due ? (b.due ? a.due.localeCompare(b.due) : -1) : (b.due ? 1 : 0)));
  const rows = steps.map(s => `<tr class="${s.done ? 'done' : ''}"><td><input type="checkbox" data-ch="stepDone" data-id="${t.id}" data-sid="${s.id}" ${disabled} ${s.done ? 'checked' : ''}></td><td style="white-space:nowrap">${s.type === 'pendiente' ? 'Pendiente' : 'Siguiente'}</td><td style="min-width:230px"><input type="text" class="mini" style="width:100%" data-ch="stepField" data-k="text" data-id="${t.id}" data-sid="${s.id}" ${disabled} value="${esc(s.text)}" title="Puedes corregir el texto a mano">${s.by ? `<div class="muted sm">${s.by === 'IA' ? (isAdmin() ? (s.ok ? `✦ IA · validado por ${esc(prettyUser(s.ok))}` : '✦ detectado por IA ' + (canEdit() ? `<button class="btn sm" data-act="stepOk" data-id="${t.id}" data-sid="${s.id}" title="Dar por bueno este punto (queda con tu firma)">${ic('check', 11)} Validar</button>` : '')) : 'registrado por el administrador') : 'por ' + esc(prettyUser(s.by))}${s.doneBy === 'IA' && isAdmin() ? ' · cerrado por IA' : ''}</div>` : ''}</td><td>${ownP(s.owner)}</td><td><select class="mini" data-ch="stepField" data-k="area" data-id="${t.id}" data-sid="${s.id}" ${disabled}>${areaOpts(s.area)}</select></td><td><input type="text" class="mini" list="dl_who" data-ch="stepField" data-k="who" data-id="${t.id}" data-sid="${s.id}" ${disabled} value="${esc(s.who || '')}" placeholder="Encargado"></td><td class="num" ${!s.done && s.due && parseDue(s.due) < new Date() ? 'style="color:var(--red);font-weight:600"' : ''}><input type="date" class="mini" data-ch="stepField" data-k="end" data-id="${t.id}" data-sid="${s.id}" ${disabled} value="${esc(dueSplit(s.due).date)}" aria-label="Vence">${dueSplit(s.due).time ? `<input type="time" class="mini" data-ch="stepField" data-k="time" data-id="${t.id}" data-sid="${s.id}" ${disabled} value="${esc(dueSplit(s.due).time)}" aria-label="Hora">` : ''}</td><td><button class="ibtn" data-act="delStep" data-id="${t.id}" data-sid="${s.id}" ${disabled}>${ic('trash', 14)}</button></td></tr>`).join('');
  const rem = (t.reminders || []).slice().sort((a, b) => (a.done - b.done) || String(a.due).localeCompare(String(b.due)));
  const rrows = rem.map(r => `<tr class="${r.done ? 'done' : ''}"><td><input type="checkbox" data-ch="remDone" data-id="${t.id}" data-rid="${r.id}" ${disabled} ${r.done ? 'checked' : ''}></td><td>${esc(r.text)}</td><td class="num" ${!r.done && parseDue(r.due) < new Date() ? 'style="color:var(--red);font-weight:600"' : ''}><input type="date" class="mini" data-ch="remField" data-k="date" data-id="${t.id}" data-rid="${r.id}" ${disabled} value="${esc(dueSplit(r.due).date)}" aria-label="Fecha"><input type="time" class="mini" data-ch="remField" data-k="time" data-id="${t.id}" data-rid="${r.id}" ${disabled} value="${esc(dueSplit(r.due).time)}" aria-label="Hora"></td><td class="muted sm">${esc(r.source || '')}</td><td><button class="ibtn" data-act="delRem" data-id="${t.id}" data-rid="${r.id}" ${disabled}>${ic('trash', 14)}</button></td></tr>`).join('');
  const det = detectedFor(t);
  return viewNotice + (canViewModule('ticket') ? autoBox(t) : '') + `<div class="sec"><h3>Siguientes pasos y pendientes</h3>
    ${steps.length ? `<table class="tb"><thead><tr><th></th><th>Tipo</th><th>Descripción</th><th>Resp.</th><th>Área</th><th>Encargado</th><th>Vence</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : (isSlackOnlyRecord(t) ? '<div class="muted">Nada registrado todavía. Agrega manualmente el siguiente paso o pendiente.</div>' : '<div class="muted">Nada registrado. Usa la IA (panel derecho) o agrega manualmente.</div>')}
    <div class="step-form"><label class="wide">¿Qué hay que hacer?<input type="text" id="ns_text" placeholder="Ej. Enviar propuesta corregida" ${disabled}></label>
      <label>Tipo<select id="ns_type" ${disabled}><option value="siguiente">Siguiente paso</option><option value="pendiente">Pendiente</option></select></label><label>Le toca a<select id="ns_owner" ${disabled}><option value="cliente">Cliente</option><option value="inference">Inference</option></select></label><label>Encargado<input type="text" id="ns_who" list="dl_who" placeholder="Nombre" ${disabled}></label><label>Área<select id="ns_area" ${disabled}>${areaOpts('')}</select></label>
      <label>Inicio (opcional)<input type="date" id="ns_start" ${disabled}></label><label>Vence<input type="date" id="ns_date" ${disabled}></label><label>Hora<input type="time" id="ns_time" ${disabled}></label><button class="btn pri" data-act="addStep" data-id="${t.id}" ${disabled}>${ic('plus', 14)} Agregar</button></div>${whoDatalist()}
    <div class="muted sm" style="margin-top:6px">Los pasos con fecha de vencimiento salen en el Gantt y en el Calendario con su área y encargado.</div></div>
  <div class="sec"><h3>Recordatorios</h3>
    ${rem.length ? `<table class="tb"><thead><tr><th></th><th>Recordatorio</th><th>Fecha</th><th>Origen</th><th></th></tr></thead><tbody>${rrows}</tbody></table>` : '<div class="muted">Sin recordatorios.</div>'}
    <div class="addrow2"><input type="text" id="rm_text" placeholder="Qué debo recordar" ${disabled}><input type="date" id="rm_date" ${disabled}><input type="time" id="rm_time" ${disabled}><button class="btn pri" data-act="addRem" data-id="${t.id}" ${disabled}>${ic('plus', 14)} Agregar</button></div></div>
  <div class="sec"><h3>${isSlackOnlyRecord(t) ? 'Fechas detectadas en Slack' : 'Fechas detectadas en Zendesk y Slack'}</h3>
    ${det.length ? `<table class="tb"><tbody>${det.map((d, i) => `<tr><td class="num" style="white-space:nowrap"><b>${fmtDue(d.date)}</b> ${esc(d.time)}</td><td>${esc(d.snip)}<div class="muted sm">${d.src} · ${esc(d.who)} · ${fmtTS(d.at)}</div></td><td><button class="btn sm" data-act="remFromDate" data-id="${t.id}" data-i="${i}" ${disabled}>${ic('bell', 13)} Recordar</button></td></tr>`).join('')}</tbody></table>` : '<div class="muted">No se detectaron fechas próximas en los mensajes.</div>'}</div>
  ${canViewModule('ticket') ? `<div class="sec"><h3>Notas personales</h3><textarea data-ch="notes" data-id="${t.id}" ${disabled} placeholder="Solo para ti: contexto, acuerdos informales, ideas…" style="min-height:110px">${esc(t.notes || '')}</textarea></div>` : ''}`;
}

/* --- reuniones --- */
function meetTab(t) {
  const ms = (t.meetings || []).slice().reverse();
  return `<div class="row sp" style="margin-bottom:14px"><div class="muted">Graba o sube el audio, registra acuerdos y prepara la minuta. El audio se conserva localmente en este equipo; la transcripción y minuta compartidas se guardan en PM Hub.</div>${canEditModule(isSlackOnlyRecord(t) ? 'meetings' : 'ticket') ? `<button class="btn pri" data-act="newMeeting" data-id="${t.id}">${ic('plus', 14)} Nueva reunión</button>` : ''}</div>
    ${ms.length ? ms.map(m => meetCard(t, m)).join('') : '<div class="empty">Aún no hay reuniones para este ticket.</div>'}`;
}
function meetCard(t, m) {
  const rec = REC.on && REC.mid === m.id;
  const s = m.summary, audio = (C.audioMeta || {})[meetingAudioKey(t.id, m.id)];
  const list = (a, f) => (a && a.length) ? `<ul class="clean">${a.map(f).join('')}</ul>` : '<div class="muted">—</div>';
  const it = x => `<li>${esc(x.texto)} ${x.responsable ? ownP(x.responsable) : ''} ${x.vence && x.vence !== 'null' ? `<span class="muted sm">· ${fmtDue(x.vence)}</span>` : ''}</li>`;
  const canEditMeeting = canEditModule(isSlackOnlyRecord(t) ? 'meetings' : moduleForRoute());
  return `<div class="meet"><div class="row sp">${canEditMeeting ? `<input type="text" style="max-width:340px;font-weight:600" data-ch="meetTitle" data-id="${t.id}" data-mid="${m.id}" value="${esc(m.title)}">` : `<b>${esc(m.title)}</b>`}<div class="row"><span class="muted sm">${esc(m.date)}</span>${canEditMeeting ? `<button class="ibtn" data-act="delMeeting" data-id="${t.id}" data-mid="${m.id}">${ic('trash', 15)}</button>` : ''}</div></div>
    ${canEditMeeting ? `<div class="row wrap" style="margin:12px 0">${rec ? `<span class="rec"><span class="recdot"></span><b id="recClock">${clock(Date.now() - REC.t0)}</b><button class="btn danger" data-act="recStop">${ic('stop', 14)} Detener y guardar audio</button></span>` :
      `<button class="btn" data-act="recStart" data-id="${t.id}" data-mid="${m.id}" data-tab="0" ${REC.on || m.busy ? 'disabled' : ''}>${ic('mic', 14)} Grabar micrófono</button>
       <button class="btn" data-act="recStart" data-id="${t.id}" data-mid="${m.id}" data-tab="1" ${REC.on || m.busy ? 'disabled' : ''} title="Elige la pestaña de Meet/Teams/Zoom web y marca «Compartir audio»">${ic('mic', 14)} Grabar pestaña + micrófono</button>
       <label class="btn ${m.busy ? '' : ''}">${ic('up', 14)} Subir audio<input type="file" accept="audio/*,video/*,.webm,.mp3,.m4a,.wav,.mp4" style="display:none" data-ch="audioFile" data-id="${t.id}" data-mid="${m.id}"></label>`}
      ${m.busy ? `<span class="muted"><span class="spin" style="display:inline-block">${ic('refresh', 14)}</span> ${esc(m.busy)}</span>` : ''}</div>` : ''}
    <details ${m.summary ? '' : 'open'}><summary>Transcripción / notas (${m.transcript.length} caracteres)</summary><textarea ${canEditMeeting ? `data-ch="meetText"` : 'readonly'} data-id="${t.id}" data-mid="${m.id}" placeholder="Pega aquí la transcripción o tus apuntes de la reunión (también sirve el texto de Meet/Teams)." style="min-height:140px;margin-top:8px">${esc(m.transcript)}</textarea></details>
    ${audio ? `<div class="audio-saved"><span>${ic('file', 14)} Audio local en este equipo · ${(audio.bytes / 1048576).toFixed(1)} MB</span><button class="btn sm" data-act="downloadMeetingAudio" data-id="${t.id}" data-mid="${m.id}">Descargar audio</button>${isAdmin() ? `<button class="btn sm" data-act="transcribeSaved" data-id="${t.id}" data-mid="${m.id}" ${m.busy || aiQuotaRemaining()===0 ? 'disabled' : ''}>Transcribir con IA</button>` : ''}</div>` : ''}
    ${isAdmin() ? `<div class="row" style="margin-top:10px"><button class="btn pri" data-act="summarize" data-id="${t.id}" data-mid="${m.id}" ${m.busy || aiQuotaRemaining()===0 ? 'disabled' : ''}>${ic('spark', 14)} ${s ? 'Resumir de nuevo' : 'Resumir con IA'}</button></div>` : `<div class="notice-manual-ai" style="margin-top:10px">Puedes grabar y registrar notas. La transcripción y el resumen con IA son exclusivos del administrador.</div>`}
    ${s ? `<div class="stack" style="margin-top:14px"><div class="aibox"><h4>Resumen</h4><p>${esc(s.resumen)}</p></div>
      <div class="aibox"><h4>Decisiones</h4>${list(s.decisiones, x => `<li>${esc(x)}</li>`)}</div>
      <div class="aibox"><h4>Pendientes</h4>${list(s.pendientes, it)}</div>
      <div class="aibox"><h4>Siguientes pasos</h4>${list(s.siguientes_pasos, it)}${s.proxima_reunion ? `<div class="muted sm" style="margin-top:6px">Próxima reunión: ${esc(s.proxima_reunion)}</div>` : ''}</div>
      <div class="aibox"><h4>Mensaje para compartir</h4><pre class="pre" id="mail_${m.id}">${esc(s.message_to_participants || s.correo || '')}</pre><div class="row" style="margin-top:8px"><button class="btn sm" data-act="copyEl" data-el="mail_${m.id}">${ic('copy', 13)} Copiar</button>${String(t.id).startsWith('client:') ? '' : `<button class="btn sm" data-act="meetToSteps" data-id="${t.id}" data-mid="${m.id}">${ic('check', 13)} Pasar pendientes y pasos a Seguimiento</button>`}</div></div>${isAdmin() && s.admin_recommendation ? `<div class="private-recommendation"><h4>✦ Recomendación privada para ti</h4>${s.admin_recommendation.decision?`<p>${esc(s.admin_recommendation.decision)}</p>`:''}${s.admin_recommendation.next_action?`<p><b>Siguiente acción:</b> ${esc(s.admin_recommendation.next_action)}</p>`:''}${(s.admin_recommendation.risks||[]).length?`<ul>${s.admin_recommendation.risks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}</div>`:''}</div>` : ''}</div>`;
}

/* ---------- PM Assistant: evaluación manual de requerimientos ---------- */
const TRIAGE_SCHEMA = `Devuelve SOLO JSON válido con esta estructura: {
  "classification":"proyecto_nuevo|evolutivo|deuda_tecnica|incidencia_soporte|consulta|otro",
  "confidence":"alta|media|baja",
  "classification_reason":"razón breve basada en evidencia",
  "executive_summary":"resumen ejecutivo en 3 líneas",
  "objective":"objetivo confirmado o vacío",
  "current_situation":"situación actual confirmada o vacío",
  "scope_in":["..."], "scope_out":["..."], "business_rules":["..."],
  "requirement_template":{
    "objective":"objetivo del cliente, sin confundirlo con la solución propuesta",
    "current_situation":"situación actual confirmada",
    "problem_need":"problema o necesidad que origina el requerimiento",
    "current_flow":"flujo actual paso a paso, o vacío si no está descrito",
    "expected_flow":"flujo esperado paso a paso, o vacío si no está descrito",
    "scope_in":["funcionalidades y cambios incluidos"],
    "scope_out":["elementos explícitamente excluidos o por definir"],
    "business_rules":["reglas, condiciones y decisiones de negocio"],
    "alternative_scenarios":["excepciones, errores y escenarios alternativos"],
    "platforms":["plataformas y sistemas identificados"],
    "integrations":["integraciones, APIs y datos que se intercambian"],
    "data_involved":"datos involucrados, origen y destino; no inventar detalles",
    "dependencies":["dependencias y responsables por confirmar"],
    "risks":["riesgos y limitaciones identificados"],
    "acceptance_criteria":["criterios verificables; si no están definidos, dejarlo explícito"],
    "test_scenarios":["escenarios positivos, negativos y excepciones por validar"],
    "pending_info":["información faltante y quién debería confirmarla"],
    "references":["adjuntos, enlaces o tickets mencionados en el texto"],
    "formatted_text":"DOCUMENTO FINAL COMPLETO Y YA REDACTADO, listo para revisar y compartir; NO devuelvas una plantilla vacía, un esquema, instrucciones para llenar ni campos en blanco. Completa cada sección con los datos concretos del mensaje original y del ticket. Nunca uses marcadores como [cliente], [describir], [completar], ni numeraciones vacías como 1. o 2. Si un dato realmente falta, escribe Pendiente de confirmar con el cliente y formula la pregunta concreta en la sección de pendientes. Conserva el detalle funcional, no lo reduzcas a un resumen. Estructura como mensaje profesional: saludo y contexto con el cliente y el asunto; 🎯 Objetivo redactado; 📋 ¿Qué se necesita evaluar? con apartados numerados y subapartados para cambios, validaciones, reglas y escenarios; 🔄 Flujo esperado paso a paso con bifurcaciones y resultados; 📌 Información por confirmar con preguntas concretas; ⚠️ Riesgos, dependencias e integraciones; 🧪 Criterios de aceptación verificables o pendientes de definición; 📎 Documentación, adjuntos y tickets relacionados. Mantén nombres, números, plataformas, audios, mensajes, enlaces y reglas del texto original. Diferencia hechos confirmados, propuestas del cliente y preguntas pendientes. No inventes datos técnicos, esfuerzo, fechas, aprobaciones ni factibilidad."
  },
  "quality":{"score":0,"status":"completo|parcial|insuficiente","checks":[{"item":"objetivo|situación actual|alcance|flujo actual|flujo esperado|reglas de negocio|criterios de aceptación|plataforma|integraciones|datos y seguridad|aprobador|pruebas","status":"ok|missing|unclear","evidence":"..."}],"missing":["..."],"questions":["pregunta concreta y a quién dirigirla"]},
  "route":{"decision":"coordinar_cliente|solicitar_informacion|analisis_funcional|evaluacion_tecnica|soporte|priorizacion","reason":"...","next_owner":"Cliente|Project Manager|Analista funcional|Tecnología|QA|Soporte","ready_for_technology":false,"prerequisites":["..."]},
  "technical_considerations":["..."],"dependencies":["..."],"risks":["..."],
  "admin_recommendation":{"priority":"alta|media|baja|por_definir","decision":"recomendación privada para el administrador","why":"fundamento breve","next_action":"acción concreta que debe realizar el PM","questions_to_ask":["..."],"risks_to_watch":["..."],"learning_candidate":"criterio reutilizable, solo si realmente aporta; de lo contrario vacío"},
  "message_to_team":"mensaje breve para Slack en primera persona, como si lo escribiera el PM responsable; 70-110 palabras, directo y profesional, sin mencionar IA, con objetivo, evaluación requerida, dudas clave y ruta sugerida",
  "message_to_client":"mensaje breve en primera persona para el cliente, si corresponde; no asumir compromisos, plazos ni factibilidad"
}. Usa el texto original como fuente principal cuando exista. Conserva nombres, números, sistemas, reglas, mensajes, escenarios, enlaces y referencias. No confundas una solución propuesta por el cliente con una necesidad confirmada. No inventes datos ni factibilidad técnica, arquitectura, horas, fechas, aprobaciones o responsables. Separa hechos confirmados, propuestas e información pendiente. Si un adjunto solo se menciona y no se ha proporcionado su contenido, indícalo como pendiente de revisión. La clasificación y la ruta son recomendaciones, no decisiones automáticas. Si falta información, recomienda coordinar o solicitarla antes de derivar a Tecnología. El mensaje para compartir debe sonar como escrito por el PM, en primera persona y conciso. La recomendación para el administrador es privada y nunca debe incluirse en el mensaje compartible.`;
function triageRouteModal(id) {
  const t=T_(id), x=t?.triage?.data; if(!t||!x)return toast('Primero debes evaluar el requerimiento con IA.','err');
  const current=t.triage?.decision||{}, suggested=x.route?.decision||'solicitar_informacion';
  const options=[['coordinar_cliente','Coordinar con el cliente'],['solicitar_informacion','Solicitar información'],['analisis_funcional','Análisis funcional'],['evaluacion_tecnica','Evaluación técnica por Tecnología'],['soporte','Derivar a soporte'],['priorizacion','Enviar a priorización']];
  openModal(`<div class="row sp"><div><h2>Decisión del Project Manager</h2><p class="muted sm">La IA recomienda una ruta; tú registras la decisión final. La derivación formal a Tecnología se habilita solo cuando la evaluación identifica condiciones preliminares suficientes.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <div class="notice-manual-ai"><b>Recomendación IA:</b> ${esc(ROUTE_LABEL[suggested]||suggested)} · ${esc(x.route?.reason||'Sin fundamento registrado')}<br><b>¿Listo para evaluación técnica?</b> ${x.route?.ready_for_technology?'Sí':'No'}</div>
    <label class="lb">Ruta que decides<select id="triage_pm_route">${options.map(([v,l])=>`<option value="${v}" ${String(current.routeCode||suggested)===v?'selected':''} ${v==='evaluacion_tecnica'&&!x.route?.ready_for_technology?'disabled':''}>${l}</option>`).join('')}</select></label>
    <label class="lb">Responsable siguiente<input id="triage_pm_owner" value="${esc(current.owner||x.route?.next_owner||'Project Manager')}" maxlength="120"></label>
    <label class="lb">Justificación de la decisión<textarea id="triage_pm_reason" rows="3" maxlength="1000">${esc(current.reason||x.route?.reason||'')}</textarea></label>
    ${!x.route?.ready_for_technology?'<div class="muted sm">La IA indica que aún falta información o validación. No se habilitará la derivación formal a Tecnología.</div>':''}
    <div class="row sp" style="margin-top:14px"><span class="muted sm">Quedará firmado con tu usuario y fecha.</span><button class="btn pri" data-act="triageRouteSave" data-id="${esc(id)}">Guardar decisión PM</button></div>`);
}
function triageValueText(value) {
  if (Array.isArray(value)) return value.map(x => String(x ?? '').trim()).filter(Boolean).join('\n');
  if (value === null || value === undefined) return '';
  return String(value).trim();
}
function requirementDocValues(value) {
  if (Array.isArray(value)) return value.map(x => String(x ?? '').trim()).filter(Boolean);
  const text = String(value ?? '').trim();
  return text ? text.split(/\r?\n/).map(x => x.trim()).filter(Boolean) : [];
}
function requirementDocPlaceholder(text) {
  const s = String(text || '').trim();
  if (!s) return true;
  if (/\[(?:cliente|describir|completar|indicar|pendiente|nombre|sistema|dato)[^\]]*\]/i.test(s)) return true;
  if (/Objetivo\s*:\s*(?:\r?\n\s*){1,2}(?:📋|¿Qué se necesita evaluar)/i.test(s)) return true;
  if (/¿Qué se necesita evaluar\??\s*:?\s*\r?\n\s*1\.\s*\r?\n\s*2\./i.test(s)) return true;
  return false;
}
function buildRequirementDocumentText(t, data = t?.triage?.data || {}) {
  const tpl = data?.requirement_template || {};
  const client = String(t?.client || 'cliente').trim();
  const subject = String(t?.subject || '').trim();
  const lines = [];
  lines.push(`Buenas tardes, se recibe el requerimiento de ${client} para evaluar su factibilidad técnica y alcance${subject ? `: ${subject}` : '.'}`);
  const context = requirementDocValues(tpl.current_situation || data.current_situation);
  const need = requirementDocValues(tpl.problem_need);
  if (context.length) lines.push('', `**Situación actual:** ${context.join(' ')}`);
  if (need.length) lines.push(`**Necesidad identificada:** ${need.join(' ')}`);

  lines.push('', '🎯 Objetivo');
  const objective = requirementDocValues(tpl.objective || data.objective);
  lines.push(objective.length ? objective.join(' ') : 'Pendiente de confirmar con el cliente.');

  lines.push('', '📋 ¿Qué se necesita evaluar?');
  const scope = requirementDocValues(tpl.scope_in || data.scope_in);
  const rules = requirementDocValues(tpl.business_rules || data.business_rules);
  const scenarios = requirementDocValues(tpl.alternative_scenarios);
  const platforms = requirementDocValues(tpl.platforms);
  const integrations = requirementDocValues(tpl.integrations);
  const dataInvolved = requirementDocValues(tpl.data_involved);
  const scopeOut = requirementDocValues(tpl.scope_out || data.scope_out);
  const evaluationItems = [];
  const addItem = (label, values) => { if (values.length) evaluationItems.push(`**${label}:** ${values.join('; ')}`); };
  addItem('Alcance funcional', scope);
  addItem('Reglas de negocio y validaciones', rules);
  addItem('Escenarios alternativos', scenarios);
  addItem('Plataformas involucradas', platforms);
  addItem('Integraciones y datos', [...integrations, ...dataInvolved]);
  addItem('Fuera de alcance / por definir', scopeOut);
  if (evaluationItems.length) evaluationItems.forEach((item, i) => lines.push(`${i + 1}. ${item}`));
  else lines.push('1. El alcance funcional, las reglas y las validaciones deben precisarse con el cliente.');

  lines.push('', '🔄 Flujo esperado');
  const flow = requirementDocValues(tpl.expected_flow || data.expected_flow);
  if (flow.length) flow.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
  else lines.push('Pendiente de detallar con el cliente, incluyendo las condiciones, excepciones y resultado de cada escenario.');

  lines.push('', '📌 Información que debe confirmarse');
  const pending = [...requirementDocValues(tpl.pending_info), ...requirementDocValues(data.quality?.missing), ...requirementDocValues(data.quality?.questions)];
  const uniquePending = [...new Set(pending)];
  if (uniquePending.length) uniquePending.forEach((item, i) => lines.push(`${i + 1}. ${item}`));
  else lines.push('No se identificaron preguntas explícitas en el análisis. El PM debe confirmar que el alcance y las reglas estén completos antes de avanzar.');

  lines.push('', '⚠️ Riesgos, dependencias e integraciones');
  const riskItems = [
    ...requirementDocValues(tpl.risks || data.risks),
    ...requirementDocValues(tpl.dependencies || data.dependencies),
    ...requirementDocValues(data.technical_considerations)
  ];
  if (riskItems.length) riskItems.forEach((item, i) => lines.push(`${i + 1}. ${item}`));
  else lines.push('Pendiente de evaluación técnica y de confirmación de dependencias externas.');

  lines.push('', '🧪 Criterios de aceptación');
  const criteria = requirementDocValues(tpl.acceptance_criteria);
  if (criteria.length) criteria.forEach((item, i) => lines.push(`${i + 1}. ${item}`));
  else lines.push('Pendiente de definir con el cliente. Los criterios deberán ser verificables y acordarse antes de iniciar las pruebas.');

  lines.push('', '📎 Documentación y referencias');
  const refs = requirementDocValues(tpl.references);
  if (refs.length) refs.forEach((item, i) => lines.push(`${i + 1}. ${item}`));
  else lines.push('Revisar los adjuntos y antecedentes mencionados en el ticket antes de cerrar la evaluación.');
  if (t?.id) lines.push(`Ticket relacionado: ${esc(tRef(t))}${subject ? ` · ${subject}` : ''}`);
  return lines.join('\n');
}
function requirementInlineHTML(value) {
  return esc(value)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}
function requirementLinesHTML(lines) {
  let html = '';
  let i = 0;
  while (i < lines.length) {
    if (!String(lines[i] || '').trim()) { i++; continue; }
    const line = String(lines[i]).trim();
    const ordered = /^(\d+)[.)]\s+/.test(line);
    const bullet = /^[-*•]\s+/.test(line);
    if (ordered || bullet) {
      const tag = ordered ? 'ol' : 'ul';
      const items = [];
      while (i < lines.length) {
        const current = String(lines[i] || '').trim();
        const matches = ordered ? /^(\d+)[.)]\s+(.+)$/.exec(current) : /^[-*•]\s+(.+)$/.exec(current);
        if (!matches) break;
        items.push(`<li>${requirementInlineHTML(ordered ? matches[2] : matches[1])}</li>`);
        i++;
      }
      html += `<${tag}>${items.join('')}</${tag}>`;
      continue;
    }
    const paragraph = [];
    while (i < lines.length && String(lines[i] || '').trim() &&
      !/^(\d+)[.)]\s+/.test(String(lines[i]).trim()) &&
      !/^[-*•]\s+/.test(String(lines[i]).trim())) {
      paragraph.push(String(lines[i]).trim());
      i++;
    }
    if (paragraph.length) html += `<p>${paragraph.map(requirementInlineHTML).join(' ')}</p>`;
  }
  return html;
}
function requirementDocumentHTML(t, text) {
  const normalized = String(text || '').replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');
  const sections = [];
  let current = { title: 'Contexto del requerimiento', lines: [] };
  const headingPattern = /^(🎯|📋|🔄|📌|⚠️|🧪|📎)\s*(.+)$/;
  const plainHeadings = /^(objetivo|¿qué se necesita evaluar\??|flujo esperado|información (?:que|por) confirmar|información pendiente|riesgos(?:, dependencias e integraciones)?|criterios de aceptación|documentación y (?:adjuntos|referencias))\s*:?\s*$/i;
  const flush = () => {
    if (current.lines.some(x => String(x).trim())) sections.push(current);
  };
  lines.forEach(raw => {
    const line = String(raw || '').trim();
    const clean = line.replace(/^\*\*(.+)\*\*:?$/, '$1').replace(/:$/, '').trim();
    const emojiHeading = headingPattern.exec(clean);
    const plainHeading = plainHeadings.test(clean);
    if (emojiHeading || plainHeading) {
      flush();
      current = { title: clean, lines: [] };
    } else {
      current.lines.push(raw);
    }
  });
  flush();
  const body = sections.map(section => {
    const heading = section.title === 'Contexto del requerimiento' ? '' : `<h4>${esc(section.title)}</h4>`;
    return `<section class="req-doc-section">${heading}${requirementLinesHTML(section.lines)}</section>`;
  }).join('');
  const r = t?.requirement || {};
  return `<article class="req-document">
    <header class="req-document-header">
      <div><span class="req-document-kicker">DOCUMENTO DE REQUERIMIENTO</span><h3>${esc(r.title || t?.subject || 'Requerimiento')}</h3><p>${esc(t?.client || 'Cliente sin identificar')} · Ticket #${esc(t?.id || '')}</p></div>
      <span class="req-document-status">Generado con PM Assistant</span>
    </header>
    <div class="req-document-body">${body || '<section class="req-doc-section"><p>El documento se generará al organizar el texto con IA.</p></section>'}</div>
    <footer class="req-document-footer">Documento elaborado a partir del texto original y del contexto disponible del ticket. Los puntos pendientes se mantienen identificados para validación del PM.</footer>
  </article>`;
}

function applyTriageTemplateToRequirement(t, { onlyEmpty = true } = {}) {
  const data = t?.triage?.data;
  if (!t || !data) return 0;
  const r = t.requirement = t.requirement || defaultRequirement(t);
  const tpl = data.requirement_template || {};
  let changed = 0;
  const put = (key, value, always = false) => {
    const text = triageValueText(value);
    if (!text) return;
    if (onlyEmpty && !always && String(r[key] || '').trim()) return;
    r[key] = text;
    changed++;
  };
  put('currentSituation', tpl.current_situation || data.current_situation);
  put('problemNeed', tpl.problem_need);
  put('objective', tpl.objective || data.objective);
  put('currentFlow', tpl.current_flow);
  put('expectedFlow', tpl.expected_flow);
  put('functionalScope', tpl.scope_in?.length ? tpl.scope_in : data.scope_in);
  put('exclusions', tpl.scope_out?.length ? tpl.scope_out : data.scope_out);
  put('businessRules', tpl.business_rules?.length ? tpl.business_rules : data.business_rules);
  put('alternativeScenarios', tpl.alternative_scenarios);
  put('platforms', tpl.platforms);
  put('integrations', tpl.integrations);
  put('dataInvolved', tpl.data_involved);
  put('dependencies', tpl.dependencies?.length ? tpl.dependencies : data.dependencies);
  put('risks', tpl.risks?.length ? tpl.risks : data.risks);
  put('acceptanceCriteria', tpl.acceptance_criteria);
  put('testScenarios', tpl.test_scenarios);
  put('pendingInfo', tpl.pending_info?.length ? tpl.pending_info : data.quality?.missing);
  put('references', tpl.references);
  put('blockers', data.quality?.questions);
  put('serviceType', TRIAGE_LABEL[data.classification] || '');
  put('classificationEvaluated', TRIAGE_LABEL[data.classification] || data.classification);
  put('qualityStatus', data.quality?.status);
  put('reviewOutcome', ROUTE_LABEL[data.route?.decision] || data.route?.decision);
  put('routeDecision', ROUTE_LABEL[data.route?.decision] || data.route?.decision);
  put('routeReason', data.route?.reason);
  put('nextOwner', data.route?.next_owner);
  put('readyForTechnology', data.route?.ready_for_technology ? 'Sí' : 'No');
  const aiFormatted = triageValueText(tpl.formatted_text || data.formatted_requirement);
  put('formattedRequest', requirementDocPlaceholder(aiFormatted) ? buildRequirementDocumentText(t, data) : aiFormatted, true);
  return changed;
}
async function evaluateRequirement(t, options = {}) {
  if (!isAdmin()) return toast('Solo el administrador principal puede evaluar requerimientos con IA.', 'err');
  if (!t) return toast('No se encontró el requerimiento que deseas evaluar.', 'err');
  const wr = t.requirement || {};
  if (UI.busy['triage' + t.id]) return false;
  if (!options.force && t.triage && t.triage.ticketUpdatedAt === (t.updatedAt || '') && t.triage.slackTs === (t.lastSlackTs || '0') && !confirm('Este ticket no registra novedades en Zendesk ni Slack desde la última evaluación. Repetirla consumirá una consulta de IA. ¿Deseas continuar?')) return false;
  UI.busy['triage' + t.id] = true; render();
  try {
    const req = t.requirement || {};
    const originalRequest = String(req.originalRequest || '').trim().slice(0, 24000);
    const reqContext = { ...req };
    delete reqContext.originalRequest;
    delete reqContext.formattedRequest;
    const readableFields = zdFields(t).map(x => `${x.title}: ${x.value}`).join('\n').slice(0, 4200);
    const playbook = String(S.settings.pmPlaybook || '').trim().slice(0, 2500);
    const user = `Fecha actual: ${todayStr()}\nTicket: ${esc(tRef(t))}\nCliente: ${t.client || 'No identificado'}\nFormulario Zendesk: ${t.formName || ''}\nTipo detectado por formulario (orientativo): ${kindName(t) || t.type}\nAsunto: ${t.subject}\n\nTEXTO ORIGINAL DEL REQUERIMIENTO PEGADO POR EL PM (fuente principal; respeta su contenido):\n${originalRequest || '(No se pegó texto adicional; utiliza el contexto del ticket y los campos existentes.)'}\n\nCampos de Zendesk con sus nombres:\n${readableFields || '(sin campos personalizados legibles)'}\nContexto reciente de Zendesk y Slack:\n${ctxTicket(t, 5200, 3200)}\nContexto manual añadido por el PM:\n${(UI.extra[t.id] || '').slice(0, 2200)}\nEstado de recepción: ${wr.receivedAt ? 'formato recibido' : 'formato aún no marcado como recibido'}.\nConfirmación humana de comprensión: ${wr.understoodAt ? 'confirmada por el PM' : 'pendiente de confirmación del PM'}.\nFormato de requerimientos registrado:\n${JSON.stringify(reqContext).slice(0, 4200)}${playbook ? '\n\nCriterios internos aprobados por el administrador:\n' + playbook : ''}\n\nAnaliza la necesidad y organiza el texto original en la plantilla solicitada. Conserva la estructura y los datos concretos del mensaje, incluidos nombres de clientes, números, plataformas, reglas, audios, rutas y referencias. No omitas detalles funcionales por resumir. Distingue explícitamente lo confirmado, lo propuesto por el cliente y lo que debe confirmarse. Si se menciona un archivo adjunto cuyo contenido no está disponible, no supongas qué contiene: registra que debe revisarse. Completa los campos estructurados solo con evidencia del texto o del contexto del ticket. Si no hay evidencia, deja el campo vacío y añade una pregunta concreta a información pendiente.\n\nEvalúa si la información alcanza para coordinar, solicitar datos, hacer análisis funcional o pasar a evaluación técnica. Comprueba la calidad del formato de requerimientos. Aplica el procedimiento interno documentado y alineado al SGSI basado en ISO/IEC 27001: recepción del formato, comprensión humana del requerimiento, evaluación de riesgos y recomendación previa a la derivación. No afirmes que la norma prescribe exactamente estas etapas ni que el flujo garantiza certificación. Si el formato no está marcado como recibido o la comprensión humana sigue pendiente, indícalo como brecha y recomienda qué confirmar. No bloquees la evaluación por esos campos. No apliques ningún cambio a clasificación, estado, responsables, tareas, fechas o derivación; solo recomienda y genera un borrador editable.\n\n${TRIAGE_SCHEMA}`;
    const data = parseJSON(await ai('Eres PM Assistant, asesor privado del administrador de Inference Labs 9. Evalúas y estructuras requerimientos para que el Project Manager pueda comprenderlos, confirmar su alcance y decidir el siguiente paso. Cuando recibas texto pegado, trátalo como fuente principal; conserva sus datos y no inventes información. Genera el documento final ya redactado y completado, con una plantilla profesional parecida a un mensaje de levantamiento de requerimiento para Slack. Nunca devuelvas una plantilla vacía, un ejemplo con campos en blanco, instrucciones para completar ni marcadores como [cliente]. Usa los datos reales del texto original y del ticket; cuando falte un dato, escribe Pendiente de confirmar con el cliente y formula la pregunta concreta. Evita derivaciones prematuras y compromisos no validados. El mensaje compartible debe estar redactado como si lo enviara el propio Project Manager, en primera persona. La recomendación para el administrador es independiente y privada.', user, { json: true, tries: 2, module: 'intake' }));
    t.triage = { at: Date.now(), ticketUpdatedAt: t.updatedAt || '', slackTs: t.lastSlackTs || '0', status: 'evaluado', data };
    t.requirement = t.requirement || defaultRequirement(t);
    t.requirement.workflowStage = 'evaluated';
    t.requirement.evaluatedAt = Date.now();
    t.requirement.evaluatedBy = meName();
    if (options.applyTemplate) applyTriageTemplateToRequirement(t, { onlyEmpty: true });
    auditTicket(t, 'Evaluó requerimiento con IA', options.applyTemplate ? 'Analizó el texto original y generó un borrador estructurado; pendiente de revisión y decisión del PM' : 'Recomendación generada; pendiente de revisión y decisión del PM');
    save();
    toast(options.applyTemplate
      ? 'Requerimiento organizado. Se generó una plantilla editable y se conservaron los campos que ya tenían información.'
      : C.aiLast?.fallback
        ? `Evaluación lista con respaldo ${C.aiLast.provider}/${C.aiLast.model}. Revisa la recomendación; nada se aplicó automáticamente.`
        : `Evaluación terminada con ${C.aiLast?.provider || 'IA'} · ${C.aiLast?.model || 'modelo disponible'}. Revisa y confirma las decisiones; nada se aplicó automáticamente.`);
    return true;
  } catch (e) {
    console.error('PM Assistant intake evaluation:', e);
    const detail = String(e.message || '');
    const friendly = /429|quota|rate.?limit|límite/i.test(detail)
      ? 'La IA alcanzó temporalmente su límite. Espera un momento y vuelve a pulsar Evaluar; el texto original se conserva.'
      : /high demand|overloaded|unavailable|503|502|504/i.test(detail)
        ? 'Los modelos de IA están temporalmente ocupados. PM Hub intentó las alternativas disponibles; vuelve a intentarlo en unos minutos. El texto original se conserva.'
        : 'No se pudo completar el análisis con los proveedores configurados. Comprueba la conexión de IA en Ajustes. El texto original se conserva.';
    toast(friendly, 'err');
    return false;
  } finally {
    UI.busy['triage' + t.id] = false;
    render();
  }
}
const TRIAGE_LABEL = { proyecto_nuevo: 'Proyecto nuevo', evolutivo: 'Proyecto evolutivo', deuda_tecnica: 'Deuda técnica', incidencia_soporte: 'Incidencia / soporte', consulta: 'Consulta', otro: 'Otro' };
const ROUTE_LABEL = { coordinar_cliente: 'Coordinar con el cliente', solicitar_informacion: 'Solicitar información', analisis_funcional: 'Análisis funcional', evaluacion_tecnica: 'Evaluación de Tecnología', soporte: 'Derivar a Soporte', priorizacion: 'Priorización / decisión PM' };
function requirementComposerHTML(t) {
  const r = { ...defaultRequirement(t), ...(t.requirement || {}) };
  const d = t.triage?.data || null;
  const editable = canEditModule('ticket');
  const busy = !!UI.busy['triage' + t.id];
  const missing = d?.quality?.missing || [];
  const route = d?.route || {};
  let generated = String(r.formattedRequest || '').trim();
  if (generated && requirementDocPlaceholder(generated)) generated = buildRequirementDocumentText(t, d || {});
  if (!generated && d) generated = buildRequirementDocumentText(t, d);
  const originalId = `reqComposerOriginal_${esc(t.id)}`;
  const outputId = `reqComposerFormatted_${esc(t.id)}`;
  return `<div class="req-composer-modal">
    <header class="req-composer-header">
      <div><span class="req-intake-kicker">FORMATO DE REQUERIMIENTO · PM ASSISTANT</span><h2>Completar formato</h2><p>Ticket <b>${esc(tRef(t))}</b> · ${esc(t.client || 'Cliente sin identificar')} · ${esc(t.subject || '')}</p></div>
      <button class="btn" data-act="closeModal">Cerrar</button>
    </header>
    <div class="req-composer-steps"><span><b>1</b> Pega el mensaje original</span><span><b>2</b> Organiza con IA</span><span><b>3</b> Revisa y guarda</span></div>
    <section class="req-composer-source">
      <div class="req-composer-section-head"><div><h3>1. Texto original del cliente</h3><p>Pega el mensaje tal como lo recibiste por Slack, correo, Zendesk o documento. Este texto se conserva como fuente y no será reemplazado por la plantilla.</p></div><span class="pill p-inference">Fuente original</span></div>
      <label class="req-field"><span>Mensaje original recibido</span><textarea id="${originalId}" rows="9" ${editable ? '' : 'readonly'} maxlength="30000" placeholder="Pega aquí el mensaje original completo del cliente. No lo conviertas en plantilla ni completes estos campos; PM Assistant lo organizará por ti.">${esc(r.originalRequest || '')}</textarea></label>
      <div class="req-composer-actions"><span class="muted sm">La IA interpretará el mensaje y el contexto del ticket. El resultado será un documento ya redactado; no una plantilla vacía.</span><div class="row wrap">${editable ? `<button class="btn" data-act="reqComposerSave" data-id="${esc(t.id)}">Guardar texto original</button>` : ''}${isAdmin() ? `<button class="btn pri" data-act="reqAnalyzeText" data-id="${esc(t.id)}" ${busy || aiQuotaRemaining() === 0 ? 'disabled' : ''}>${ic('spark',14)} ${busy ? 'Generando documento…' : 'Generar requerimiento con IA · 1 consulta'}</button>` : ''}</div></div>
    </section>
    ${d ? `<section class="req-composer-ai-summary"><div class="row wrap"><span class="pill p-inference">${esc(TRIAGE_LABEL[d.classification] || d.classification || 'Evaluación disponible')}</span><span class="pill ${d.confidence === 'alta' ? 'p-green' : d.confidence === 'baja' ? 'p-red' : 'p-cliente'}">Confianza ${esc(d.confidence || '—')}</span><span class="pill ${d.quality?.status === 'completo' ? 'p-green' : d.quality?.status === 'insuficiente' ? 'p-red' : 'p-cliente'}">Información ${esc(d.quality?.status || 'por revisar')} · ${Number(d.quality?.score || 0)}%</span></div><div class="req-composer-route"><b>Ruta sugerida: ${esc(ROUTE_LABEL[route.decision] || route.decision || 'Por definir')}</b><span>${esc(route.reason || '')}</span><small>Es una recomendación para el PM; no ejecuta una derivación.</small></div>${missing.length ? `<div class="req-composer-missing"><b>Información que falta confirmar</b><ul>${missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</section>` : ''}
    ${generated ? `<section class="req-composer-result">
      <div class="req-composer-section-head"><div><span class="req-intake-kicker">2. RESULTADO GENERADO</span><h3>Requerimiento estructurado y redactado</h3><p>Este es el documento completo, organizado con los datos del cliente. Ya no se muestra como texto pegado: puedes revisarlo visualmente y editar el contenido si lo necesitas.</p></div><button class="btn sm" data-act="copyEl" data-el="${outputId}">${ic('copy',13)} Copiar documento</button></div>
      ${requirementDocumentHTML(t, generated)}
      <details class="req-composer-edit"><summary>Editar el texto del documento generado</summary><p class="muted sm">Edita el contenido completo si necesitas ajustar la redacción. Guarda los cambios para actualizar el documento del ticket.</p><textarea id="${outputId}" rows="18" ${editable ? '' : 'readonly'} maxlength="30000">${esc(generated)}</textarea></details>
      <div class="req-composer-actions"><span class="muted sm">El documento final y el mensaje original se guardan por separado en el ticket.</span><div class="row wrap">${editable ? `<button class="btn pri" data-act="reqComposerSave" data-id="${esc(t.id)}">Guardar documento en el ticket</button>` : ''}<button class="btn" data-act="reqComposerOpenTicket" data-id="${esc(t.id)}">Abrir ficha completa</button></div></div>
    </section>` : `<section class="req-composer-template-preview"><span class="req-intake-kicker">3. DOCUMENTO FINAL</span><h3>La IA redactará el requerimiento completo</h3><p>Después de pulsar «Generar requerimiento con IA», aquí aparecerá un documento listo para revisar y compartir, con el contenido real del ticket y del mensaje original.</p><div class="req-template-grid"><div><b>🎯 Objetivo</b><span>Redactado con la necesidad real del cliente.</span></div><div><b>📋 Alcance funcional</b><span>Cambios, validaciones, reglas y escenarios explicados.</span></div><div><b>🔄 Flujo esperado</b><span>Pasos y bifurcaciones del proceso.</span></div><div><b>📌 Información por confirmar</b><span>Preguntas concretas, no campos vacíos.</span></div><div><b>⚠️ Riesgos y dependencias</b><span>Sistemas, integraciones y limitaciones identificadas.</span></div><div><b>🧪 Criterios de aceptación</b><span>Resultados verificables o pendientes explícitos.</span></div><div><b>📎 Documentación</b><span>Adjuntos, enlaces y tickets relacionados.</span></div></div></section>`}
    <footer class="req-composer-bottom"><span class="muted sm">La IA prepara el documento. La evaluación, la confirmación de comprensión y la decisión de derivar a Tecnología siguen bajo tu control.</span><button class="btn" data-act="closeModal">Cerrar</button></footer>
  </div>`;
}

function intakeView() {
  const all = filterTickets({}).filter(t => !t.zdClosed), done = all.filter(t => t.triage && t.triage.data), todo = all.filter(t => !t.triage || !t.triage.data);
  const rows = all.slice().sort((a,b) => (a.triage ? 1 : 0) - (b.triage ? 1 : 0) || new Date(b.updatedAt) - new Date(a.updatedAt));
  const playbook = String(S.settings.pmPlaybook || '');
  const intakeQ = norm(UI.intakeSearch || '');
  const intakeFilter = UI.intakeFilter || 'all';
  const visibleRows = rows.filter(t => {
    const evaluated = !!(t.triage && t.triage.data);
    const stateOk = intakeFilter === 'all' || (intakeFilter === 'evaluated' ? evaluated : !evaluated);
    const queryOk = !intakeQ || norm(`${t.id} ${t.client || ''} ${t.subject || ''} ${t.formName || ''}`).includes(intakeQ);
    return stateOk && queryOk;
  });
  return `<div class="page wide-page"><div class="section-head"><div><h1>Evaluación de requerimientos</h1><p class="lead">Flujo asistido: la IA ayuda a comprender la necesidad, detectar información faltante y recomendar el siguiente paso. El PM confirma la comprensión y registra la decisión antes de derivar a Tecnología si corresponde.</p></div><span class="pill p-inference">IA privada · solo administrador</span></div>
    <div class="kpis triage-kpis"><div class="kpi"><b>${all.length}</b><span>Tickets abiertos</span></div><div class="kpi"><b>${todo.length}</b><span>Pendientes de evaluación</span></div><div class="kpi"><b>${done.length}</b><span>Evaluados</span></div><div class="kpi"><b>${all.filter(t=>t.triage && t.triage.data && t.triage.data.route && t.triage.data.route.ready_for_technology).length}</b><span>Con condiciones para Tecnología</span></div></div>
    <div class="notice-manual-ai"><b>Control de IA:</b> recibir y sincronizar tickets no consume IA. Cada análisis se ejecuta solo al pulsar el botón. La IA ayuda a entender el objetivo, los datos faltantes, riesgos y siguiente paso. No cambia clasificación, estado, responsables, tareas ni fechas por su cuenta.</div>
    <div class="req-intake-callout"><div class="req-intake-callout-icon">${ic('file-text',22)}</div><div><b>Nuevo flujo: pega el requerimiento del cliente y genera su formato</b><p>En el ticket correspondiente, pulsa <b>Completar formato</b>. Se abrirá un espacio para pegar el mensaje completo, organizarlo con IA y editar la plantilla antes de guardarla.</p></div><span class="req-intake-callout-tag">Editable · Guardado en el ticket</span></div>
    <details class="req-section playbook-panel"><summary>Criterios de gestión que debe respetar PM Assistant</summary><p class="muted sm">Aquí puedes registrar cómo clasificas evolutivos, proyectos y deuda técnica, cuándo coordinas con el cliente y cuándo derivas a Tecnología. La IA usa estos criterios en los siguientes análisis. No aprende ni cambia estas reglas automáticamente.</p><textarea id="pmPlaybookDraft" data-ch="pmPlaybookDraft" rows="5" placeholder="Ej. Antes de derivar a Tecnología, confirmar objetivo, flujo esperado, reglas, integración, criterios de aceptación y aprobador. Una consulta técnica preliminar no equivale a una estimación.">${esc(playbook)}</textarea><div class="row wrap"><button class="btn pri" data-act="pmPlaybookSave">Guardar criterios para futuras evaluaciones</button><span class="muted sm">Se guardan solo cuando tú lo confirmas.</span></div></details>
    <div class="slack-list-toolbar"><input type="search" data-ch="intakeSearch" value="${esc(UI.intakeSearch || '')}" placeholder="Buscar ticket, cliente, asunto o formulario…" aria-label="Buscar evaluación de requerimientos"><select data-ch="intakeFilter"><option value="all" ${intakeFilter==='all'?'selected':''}>Todos los requerimientos</option><option value="pending" ${intakeFilter==='pending'?'selected':''}>Pendientes de evaluación</option><option value="evaluated" ${intakeFilter==='evaluated'?'selected':''}>Evaluados</option></select><span class="muted sm">${visibleRows.length} de ${rows.length}</span></div>
    ${visibleRows.length ? `<div class="triage-list">${visibleRows.map(t => { const d=t.triage&&t.triage.data, busy=UI.busy['triage'+t.id], stale=!!(d && (t.triage.ticketUpdatedAt !== (t.updatedAt || '') || t.triage.slackTs !== (t.lastSlackTs || '0'))); const rec=d&&d.admin_recommendation||{}; const share=d&&(d.message_to_team||d.slack_message)||''; return `<article class="triage-card" data-triage-search="${esc(norm(`${t.id} ${t.client || ''} ${t.subject || ''} ${t.formName || ''}`))}"><div class="triage-card-head"><div><div class="row wrap">${tagOf(t)} <b>${esc(tRef(t))}</b> <span class="muted">${esc(t.client||'Sin cliente')}</span></div><h3>${esc(t.subject)}</h3><div class="muted sm">${esc(t.formName||'Formulario sin identificar')} · actualizado ${ago(t.updatedAt)} ${t.requirement?.originalRequest ? '<span class="pill p-green">Texto original agregado</span>' : '<span class="pill p-cliente">Falta pegar requerimiento</span>'} ${stale?'<span class="pill p-cliente">El ticket cambió desde el análisis</span>':''}</div></div><div class="row wrap"><button class="btn" data-act="openTicket" data-id="${t.id}">Abrir ticket</button><button class="btn pri req-complete-btn" data-act="reqComposer" data-id="${t.id}">Completar formato</button><button class="btn sm" data-act="reqStage" data-stage="received" data-id="${t.id}">${t.requirement?.receivedAt ? 'Formato recibido ✓' : '1. Registrar formato recibido'}</button><button class="btn sm" data-act="reqStage" data-stage="understood" data-id="${t.id}" ${t.requirement?.receivedAt ? '' : 'disabled'}>${t.requirement?.understoodAt ? 'Comprensión confirmada ✓' : '2. Confirmar comprensión'}</button><button class="btn pri" data-act="triageEval" data-id="${t.id}" ${busy || aiQuotaRemaining()===0?'disabled':''}>${ic('spark',14)} ${busy?'Evaluando…':aiQuotaRemaining()===0?'Límite por hora':d?'Reevaluar · 1 consulta':'3. Evaluar con IA · 1 consulta'}</button></div></div>
      ${d ? `<div class="triage-result"><div class="row wrap"><span class="pill p-inference">${esc(TRIAGE_LABEL[d.classification]||d.classification||'Sin clasificar')}</span><span class="pill ${d.confidence==='alta'?'p-green':d.confidence==='baja'?'p-red':'p-cliente'}">Confianza ${esc(d.confidence||'—')}</span><span class="pill ${d.quality?.status==='completo'?'p-green':d.quality?.status==='insuficiente'?'p-red':'p-cliente'}">Información ${esc(d.quality?.status||'por revisar')} · ${Number(d.quality?.score||0)}%</span></div><p>${esc(d.executive_summary||'')}</p>
      <div class="triage-route"><b>Ruta sugerida: ${esc(ROUTE_LABEL[d.route?.decision]||d.route?.decision||'Por definir')}</b><span>${esc(d.route?.reason||'')}</span><small>Siguiente responsable: ${esc(d.route?.next_owner||'Por definir')} · ${d.route?.ready_for_technology?'Cumple condiciones preliminares para evaluación técnica':'No derivar todavía como solicitud de estimación'}</small></div>
      ${rec.decision||rec.next_action?`<div class="private-recommendation"><div class="row sp"><h4>✦ Recomendación privada para ti</h4><span class="pill p-inference">Solo tú</span></div>${rec.priority?`<p><b>Prioridad sugerida:</b> ${esc(rec.priority)}</p>`:''}${rec.decision?`<p><b>Qué haría:</b> ${esc(rec.decision)}</p>`:''}${rec.why?`<p><b>Por qué:</b> ${esc(rec.why)}</p>`:''}${rec.next_action?`<p><b>Tu siguiente acción:</b> ${esc(rec.next_action)}</p>`:''}${(rec.questions_to_ask||[]).length?`<b>Preguntas que conviene resolver</b><ul>${rec.questions_to_ask.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${(rec.risks_to_watch||[]).length?`<b>Riesgos a vigilar</b><ul>${rec.risks_to_watch.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${rec.learning_candidate?`<div class="row wrap"><span class="muted sm">La IA detectó un criterio que podría servir para próximos casos.</span><button class="btn sm" data-act="triageAddRule" data-id="${t.id}">Guardar como criterio</button></div>`:''}</div>`:''}
      ${(d.quality?.missing||[]).length?`<div class="triage-missing"><b>Información pendiente</b><ul>${d.quality.missing.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
      ${share?`<div class="share-message"><div class="row sp"><h4>Mensaje listo para compartir</h4><button class="btn sm" data-act="triageCopy" data-id="${t.id}">${ic('copy',13)} Copiar</button></div><pre id="triage_msg_${t.id}">${esc(share)}</pre><p class="muted sm">Redactado en primera persona, como si lo enviaras tú. Revísalo antes de publicarlo.</p></div>`:''}
      ${d.message_to_client?`<div class="share-message"><div class="row sp"><h4>Borrador breve para el cliente</h4><button class="btn sm" data-act="copyEl" data-el="triage_client_${t.id}">${ic('copy',13)} Copiar</button></div><pre id="triage_client_${t.id}">${esc(d.message_to_client)}</pre><p class="muted sm">No incluye compromisos de fecha ni factibilidad que no estén aprobados.</p></div>`:''}
      <div class="row wrap"><button class="btn sm" data-act="triageApply" data-id="${t.id}">Confirmar clasificación</button><button class="btn sm" data-act="triageRoute" data-id="${t.id}">4. Registrar decisión PM</button>${t.triage?.decision?.routeCode === 'evaluacion_tecnica' && t.triage?.decision?.readyForTechnology ? `<button class="btn pri sm" data-act="triageDeriveTech" data-id="${t.id}">5. Derivar a Tecnología</button>` : ''}<button class="btn pri req-complete-btn" data-act="reqComposer" data-id="${t.id}">Completar formato</button></div></div>` : `<div class="muted sm">Pendiente de evaluación. El tipo del formulario Zendesk es orientativo; la IA puede ayudar a revisar la calidad del requerimiento y proponer la ruta.</div>`}</article>`; }).join('')}</div>` : '<div class="empty">No hay tickets abiertos para evaluar. Pulsa Actualizar para consultar Zendesk.</div>'}</div>`;
}
function defaultRequirement(t) {
  const ru = C.users[t.requesterId] || {};
  return {
    ticketId: String(t.id || ''), externalRef: '', documentStatus: 'Borrador', workflowStage: 'pending', receivedAt: 0, receivedBy: '', understoodAt: 0, understoodBy: '', evaluatedAt: 0, evaluatedBy: '', derivedAt: 0, derivedBy: '',
    originalRequest: '', formattedRequest: '',
    client: t.client || '', platform: '', costCenter: '', clientManager: '', inferenceManager: '', projectManager: meName(),
    title: t.subject || '', requestDate: t.createdAt ? String(t.createdAt).slice(0,10) : isoDay(new Date()), expectedDate: '', priority: 'Por definir', serviceType: TRIAGE_LABEL[t.triage?.data?.classification] || kindName(t) || '',
    requesterArea: '', requesterName: ru.name || '', requesterEmail: ru.email || '', approvalArea: '', approvalName: '', approvalEmail: '', tiArea: '', tiName: '', tiEmail: '', technicalContact: '', businessOwner: '',
    currentSituation: '', problemNeed: '', objective: '', affectedUsers: '', impactNoAction: '', currentFlow: '', expectedFlow: '', functionalScope: '', exclusions: '', businessRules: '', alternativeScenarios: '', inputsOutputs: '', functionalRequirements: '', acceptanceCriteria: '',
    platforms: '', integrations: '', dataInvolved: '', dataSecurity: '', performance: '', availability: '', audit: '', compatibility: '',
    businessValue: '', kpi: '', beneficiaries: '', operationalImpact: '', userBenefit: '',
    dependencies: '', assumptions: '', risks: '', restrictions: '',
    testScenarios: '', testData: '', qaOwner: '', uatOwner: '', evidence: '', rollout: '', rollback: '', monitoring: '',
    classificationEvaluated: '', qualityStatus: '', reviewOutcome: '', routeDecision: '', routeReason: '', nextOwner: '', readyForTechnology: 'No', blockers: '', pmDecision: '', decisionDate: '', pendingInfo: '',
    techOwner: '', technicalSolution: '', feasibility: 'Pendiente', effort: 'Por evaluar', cost: 'Por definir', technicalDependencies: '', tiApproval: '', clientApproval: '',
    deliverables: '', docsUpdated: '', training: '', clientValidation: '', closeDate: '', comments: '', references: ''
  };
}
function requirementTab(t) {
  const r = { ...defaultRequirement(t), ...(t.requirement || {}) }, editable = canEditModule('ticket');
  const field = (k, label, ph = '', type = 'text') => `<label class="req-field"><span>${label}</span><input type="${type}" ${editable ? 'data-ch="reqField"' : 'readonly'} data-id="${t.id}" data-k="${k}" value="${esc(r[k] || '')}" placeholder="${esc(ph)}"></label>`;
  const area = (k, label, ph = '', rows = 3) => `<label class="req-field req-area"><span>${label}</span><textarea rows="${rows}" ${editable ? 'data-ch="reqField"' : 'readonly'} data-id="${t.id}" data-k="${k}" placeholder="${esc(ph)}">${esc(r[k] || '')}</textarea></label>`;
  const sec = (title, body, open = false) => `<details class="req-section" ${open ? 'open' : ''}><summary>${title}</summary><div class="req-grid">${body}</div></details>`;
  return `<div class="req-workspace"><div class="section-head"><div><h2>Formato de requerimientos</h2><p class="muted sm">Pega el mensaje completo recibido del cliente y PM Assistant lo organizará en esta plantilla. El texto original se conserva y el resultado queda editable antes de cualquier decisión.</p></div><div class="row wrap">${isAdmin() ? `<button class="btn" data-act="reqFromTriage" data-id="${t.id}" ${t.triage?.data ? '' : 'disabled'}>Traer datos de evaluación</button>` : ''}<button class="btn pri" data-act="reqExport" data-id="${t.id}">${ic('down',14)} Descargar Word</button></div></div>
  <section class="req-intake-panel">
    <div class="req-intake-top"><div><span class="req-intake-kicker">ENTRADA DEL REQUERIMIENTO</span><h3>Texto original del cliente</h3><p>Slack, correo, Zendesk o documento de levantamiento. Pega el contenido completo, sin resumirlo.</p></div><span class="pill p-inference">Fuente original conservada</span></div>
    <label class="req-field req-original-field"><span>Mensaje completo del requerimiento</span><textarea id="reqOriginalRequest_${esc(t.id)}" rows="9" ${editable ? 'data-ch="reqField"' : 'readonly'} data-id="${esc(t.id)}" data-k="originalRequest" placeholder="Pega aquí el mensaje completo del cliente, incluyendo objetivo, numeración, reglas, escenarios, enlaces y referencias…">${esc(r.originalRequest || '')}</textarea></label>
    <div class="req-intake-footer"><span class="muted sm">La IA utilizará este texto como fuente principal y lo contrastará con el contexto del ticket. No inventará los datos faltantes.</span>${isAdmin() ? `<button class="btn pri" data-act="reqAnalyzeText" data-id="${esc(t.id)}" ${UI.busy['triage' + t.id] || aiQuotaRemaining() === 0 ? 'disabled' : ''}>${ic('spark',14)} ${UI.busy['triage' + t.id] ? 'Organizando…' : 'Organizar con IA · 1 consulta'}</button>` : '<span class="muted sm">La organización con IA está disponible para el administrador.</span>'}</div>
    ${r.formattedRequest ? `<div class="req-generated"><div class="req-generated-head"><div><b>Formato estructurado por PM Assistant</b><span class="muted sm">Puedes editar este borrador antes de copiarlo o descargarlo.</span></div><button class="btn sm" data-act="copyEl" data-el="reqFormattedText_${esc(t.id)}">${ic('copy',13)} Copiar formato</button></div><textarea id="reqFormattedText_${esc(t.id)}" rows="15" data-ch="reqField" data-id="${esc(t.id)}" data-k="formattedRequest">${esc(r.formattedRequest)}</textarea></div>` : ''}
  </section>
  ${sec('01 · Control y datos generales', field('ticketId','Ticket Zendesk') + field('externalRef','Referencia externa / Ivanti') + field('documentStatus','Estado del documento','Borrador / En levantamiento / Para evaluación técnica / Aprobado') + field('client','Cliente') + field('platform','Plataforma / servicio') + field('costCenter','Centro de costo del cliente') + field('clientManager','Gestor del cliente') + field('inferenceManager','Gestor de Inference Labs 9') + field('projectManager','Project Manager responsable') + field('title','Título del requerimiento') + field('requestDate','Fecha de recepción','', 'date') + field('expectedDate','Fecha esperada de atención','', 'date') + field('priority','Prioridad solicitada y sustento','Alta / media / baja / por definir') + field('serviceType','Tipo de servicio / contrato','Bolsa de horas / proyecto / garantía / por definir') + field('classificationEvaluated','Clasificación preliminar','Proyecto nuevo / evolutivo / deuda técnica / incidencia / consulta'), true)}
  ${sec('02 · Contactos y aprobaciones', field('requesterArea','Área solicitante') + field('requesterName','Nombre del solicitante') + field('requesterEmail','Correo del solicitante') + field('approvalArea','Área que aprueba') + field('approvalName','Aprobador del cliente') + field('approvalEmail','Correo del aprobador') + field('tiArea','Área de TI del cliente') + field('tiName','Aprobador / referente de TI') + field('tiEmail','Correo de TI') + field('technicalContact','Referente técnico del cliente') + field('businessOwner','Responsable de negocio / usuario clave'))}
  ${sec('03 · Contexto, problema y objetivo', area('currentSituation','Situación actual','Cómo funciona hoy. Incluir ejemplos, limitaciones y evidencia.',4) + area('problemNeed','Problema o necesidad','Qué no funciona, qué demora, qué riesgo existe o qué oportunidad se busca atender.',3) + area('objective','Objetivo del requerimiento','Resultado que el cliente necesita obtener, no solo la solución que propone.',3) + area('affectedUsers','Usuarios y áreas impactadas','Perfiles, áreas, canales y volumen aproximado.',3) + area('impactNoAction','Impacto de no atenderlo','Consecuencias operativas, comerciales, de servicio o cumplimiento.',3))}
  ${sec('04 · Descripción funcional y alcance', area('currentFlow','Flujo actual','Paso a paso actual, decisiones, transferencias y validaciones.',4) + area('expectedFlow','Flujo esperado','Comportamiento deseado desde el inicio hasta el resultado final.',5) + area('functionalScope','Alcance incluido','Funcionalidades, plataformas, canales, pantallas, reportes y procesos incluidos.',4) + area('exclusions','Fuera de alcance','Qué no será parte de esta solicitud.',3) + area('businessRules','Reglas de negocio y excepciones','Condiciones, validaciones, restricciones, mensajes y responsables.',4) + area('alternativeScenarios','Escenarios alternativos','Datos inválidos, ausencia de respuesta, timeout, indisponibilidad, duplicados y reintentos.',4) + area('inputsOutputs','Entradas y salidas','Datos que ingresan, resultados esperados, formatos, responsables y destinos.',3))}
  ${sec('05 · Requisitos funcionales y criterios de aceptación', area('functionalRequirements','Requisitos funcionales (RF)','Usa un requisito por línea: RF-01 | comportamiento esperado | prioridad.',5) + area('acceptanceCriteria','Criterios de aceptación verificables','Qué debe cumplirse para aceptar cada requisito y quién lo valida.',5))}
  ${sec('06 · Integraciones y requisitos no funcionales', area('platforms','Plataformas involucradas','IVR, Five9, Zendesk, CRM, telefonía, base de datos, aplicativos internos.',3) + area('integrations','Integraciones / APIs','Sistema origen y destino, endpoint/servicio, autenticación, responsable y documentación.',4) + area('dataInvolved','Datos involucrados','Tipo, formato, volumen, frecuencia, origen, destino y tratamiento.',3) + area('dataSecurity','Seguridad y privacidad','Autenticación, autorización, datos personales, cifrado, retención y restricciones.',4) + area('performance','Rendimiento y capacidad','Volumen esperado, concurrencia, tiempos de respuesta, horarios y límites.',3) + area('availability','Disponibilidad y continuidad','Ventanas de servicio, tolerancia a fallas, contingencia y recuperación.',3) + area('audit','Trazabilidad y auditoría','Eventos, consultas, decisiones, errores y evidencias que deben registrarse.',3) + area('compatibility','Compatibilidad y restricciones técnicas','Versiones, licencias, ambientes, dependencias de proveedores y limitaciones.',3))}
  ${sec('07 · Valor de negocio e impacto esperado', area('businessValue','Beneficio esperado','Ahorro de tiempo, reducción de transferencias, mejora de atención, control o cumplimiento.',3) + field('kpi','Indicador / KPI','Métrica, línea base, meta y forma de medición') + area('beneficiaries','Áreas beneficiadas','Áreas o grupos que obtendrán el beneficio.',2) + area('operationalImpact','Impacto operativo / comercial','Impacto medible o esperado.',3) + area('userBenefit','Beneficio para el usuario final','Cómo mejora la experiencia o el proceso.',3))}
  ${sec('08 · Dependencias, supuestos, riesgos y restricciones', area('dependencies','Dependencias','Accesos, licencias, ambientes, proveedores, API, listas y aprobaciones.',3) + area('assumptions','Supuestos','Indicar quién debe confirmar cada supuesto.',3) + area('risks','Riesgos','Riesgo, probabilidad, impacto y posible mitigación.',3) + area('restrictions','Restricciones','Limitaciones de alcance, contrato, plataforma, seguridad o fechas.',3))}
  ${sec('09 · Pruebas, aceptación y salida a producción', area('testScenarios','Escenarios de prueba','Casos positivos, negativos, límites, indisponibilidad y recuperación.',4) + area('testData','Datos de prueba','Origen, responsable, autorización y tratamiento de datos sensibles.',3) + field('qaOwner','Responsable de QA') + field('uatOwner','Responsable de UAT / aceptación') + area('evidence','Evidencias requeridas','Capturas, logs, reportes, grabaciones, trazas o acta.',3) + area('rollout','Plan de despliegue','Ambiente, ventana, responsables, comunicaciones y autorizaciones.',3) + area('rollback','Plan de reversa','Condición, procedimiento y responsable.',3) + area('monitoring','Monitoreo y soporte','Alertas, indicadores, mesa de ayuda, documentación y transferencia.',3))}
  ${sec('10 · Evaluación de Proyectos y decisión de ruta', field('classificationEvaluated','Clasificación evaluada','Proyecto nuevo / evolutivo / deuda técnica / incidencia / consulta') + field('qualityStatus','Calidad de información','Completa / parcial / insuficiente') + field('reviewOutcome','Resultado de revisión','Listo para análisis funcional / requiere coordinación / requiere información / consulta técnica') + field('routeDecision','Ruta recomendada / decidida','Coordinar cliente / solicitar información / análisis funcional / Tecnología / soporte / priorización') + area('routeReason','Justificación de la decisión','Basada en hechos confirmados.',3) + field('nextOwner','Siguiente responsable','Cliente / PM / Analista funcional / Tecnología / QA / Soporte') + field('readyForTechnology','¿Listo para Tecnología?','Sí / No / Solo consulta preliminar') + area('blockers','Bloqueos y preguntas abiertas','Qué falta, responsable y fecha objetivo.',3) + field('pmDecision','Decisión del PM','Aprobada / devuelta para completar / en espera / derivada') + field('decisionDate','Fecha y responsable de decisión','', 'date') + area('pendingInfo','Información pendiente','Pregunta concreta · quién responde · fecha objetivo.',3))}
  ${sec('11 · Estimación y aprobación técnica', field('techOwner','Responsable de evaluación técnica') + area('technicalSolution','Alternativa técnica propuesta','Completar únicamente después de la revisión técnica.',4) + field('feasibility','Factibilidad técnica','Viable / viable con condiciones / no viable / pendiente') + field('effort','Esfuerzo estimado','Horas / días / puntos + sustento') + field('cost','Costo / modalidad','Por definir / bolsa de horas / proyecto') + area('technicalDependencies','Dependencias técnicas confirmadas','Accesos, proveedor, ambientes, API, licencias.',3) + area('tiApproval','Aprobación de Tecnología','Nombre, área, correo, fecha y decisión.',3) + area('clientApproval','Aprobación del cliente','Nombre, área, correo, fecha y decisión.',3))}
  ${sec('12 · Cierre, entrega y comentarios adicionales', area('deliverables','Entregables','Funcionalidades, documentación, código, reportes u otros.',3) + area('docsUpdated','Documentación actualizada','Manuales, diagramas, especificaciones y evidencias.',3) + area('training','Capacitación / transferencia','Audiencia, responsable y fecha.',3) + area('clientValidation','Validación final del cliente','Resultado, aprobador y evidencia.',3) + field('closeDate','Fecha de cierre','', 'date') + area('comments','Comentarios adicionales','Acuerdos, observaciones y notas.',3) + area('references','Enlaces y adjuntos de referencia','Nombre del archivo, versión, enlace y fecha.',3))}
  <div class="req-footer-note"><b>Regla de derivación:</b> no enviar a Tecnología como solicitud de estimación o compromiso hasta definir problema, objetivo, alcance, reglas de negocio, integraciones, dependencias y criterios de aceptación. Si falta información, devolver al cliente con preguntas concretas y un responsable. Se permite una consulta técnica preliminar si se formula una pregunta puntual y se aclara que no aprueba alcance ni estima esfuerzo.</div></div>`;
}
function requirementDocHTML(t) {
  const r = { ...defaultRequirement(t), ...(t.requirement || {}) };
  const fields = [
    ['00. Texto original y formato organizado', [['Mensaje original del cliente / Slack / correo',r.originalRequest],['Formato estructurado por PM Assistant (borrador)',r.formattedRequest]]],
    ['01. Control y datos generales', [['Ticket Zendesk',r.ticketId],['Referencia externa',r.externalRef],['Estado del documento',r.documentStatus],['Etapa del procedimiento',r.workflowStage||'Pendiente'],['Formato recibido el',r.receivedAt?fmtTS(r.receivedAt):'Pendiente'],['Recibido por',r.receivedBy||'Pendiente'],['Comprensión confirmada el',r.understoodAt?fmtTS(r.understoodAt):'Pendiente'],['Comprendido por',r.understoodBy||'Pendiente'],['Evaluación IA',r.evaluatedAt?fmtTS(r.evaluatedAt):'Pendiente'],['Evaluado por',r.evaluatedBy||'Pendiente'],['Cliente',r.client],['Plataforma / servicio',r.platform],['Centro de costo',r.costCenter],['Gestor del cliente',r.clientManager],['Gestor de Inference Labs 9',r.inferenceManager],['Project Manager',r.projectManager],['Título',r.title],['Fecha de recepción',r.requestDate],['Fecha esperada',r.expectedDate],['Prioridad',r.priority],['Tipo de servicio',r.serviceType],['Clasificación preliminar',r.classificationEvaluated]]],
    ['02. Contactos y aprobaciones', [['Solicitante',`${r.requesterName} · ${r.requesterArea} · ${r.requesterEmail}`],['Aprobador del cliente',`${r.approvalName} · ${r.approvalArea} · ${r.approvalEmail}`],['Aprobación TI',`${r.tiName} · ${r.tiArea} · ${r.tiEmail}`],['Referente técnico',r.technicalContact],['Responsable de negocio',r.businessOwner]]],
    ['03. Contexto, problema y objetivo', [['Situación actual',r.currentSituation],['Problema o necesidad',r.problemNeed],['Objetivo',r.objective],['Usuarios y áreas impactadas',r.affectedUsers],['Impacto de no atender',r.impactNoAction]]],
    ['04. Descripción funcional y alcance', [['Flujo actual',r.currentFlow],['Flujo esperado',r.expectedFlow],['Alcance incluido',r.functionalScope],['Fuera de alcance',r.exclusions],['Reglas de negocio',r.businessRules],['Escenarios alternativos',r.alternativeScenarios],['Entradas y salidas',r.inputsOutputs]]],
    ['05. Requisitos funcionales y aceptación', [['Requisitos funcionales',r.functionalRequirements],['Criterios de aceptación',r.acceptanceCriteria]]],
    ['06. Integraciones y no funcionales', [['Plataformas',r.platforms],['Integraciones / APIs',r.integrations],['Datos',r.dataInvolved],['Seguridad y privacidad',r.dataSecurity],['Rendimiento',r.performance],['Disponibilidad',r.availability],['Trazabilidad',r.audit],['Compatibilidad',r.compatibility]]],
    ['07. Valor de negocio', [['Beneficio esperado',r.businessValue],['KPI',r.kpi],['Áreas beneficiadas',r.beneficiaries],['Impacto operativo / comercial',r.operationalImpact],['Beneficio usuario final',r.userBenefit]]],
    ['08. Dependencias, supuestos y riesgos', [['Dependencias',r.dependencies],['Supuestos',r.assumptions],['Riesgos',r.risks],['Restricciones',r.restrictions]]],
    ['09. Pruebas y salida a producción', [['Escenarios de prueba',r.testScenarios],['Datos de prueba',r.testData],['Responsable QA',r.qaOwner],['Responsable UAT',r.uatOwner],['Evidencias',r.evidence],['Despliegue',r.rollout],['Reversa',r.rollback],['Monitoreo y soporte',r.monitoring]]],
    ['10. Evaluación de Proyectos y decisión', [['Clasificación evaluada',r.classificationEvaluated],['Calidad de información',r.qualityStatus],['Resultado de revisión',r.reviewOutcome],['Ruta',r.routeDecision],['Justificación',r.routeReason],['Siguiente responsable',r.nextOwner],['¿Listo para Tecnología?',r.readyForTechnology],['Bloqueos',r.blockers],['Decisión PM',r.pmDecision],['Fecha de decisión',r.decisionDate],['Derivación a Tecnología',r.derivedAt?fmtTS(r.derivedAt):'No registrada'],['Derivado por',r.derivedBy||'No aplica'],['Información pendiente',r.pendingInfo]]],
    ['11. Estimación y aprobación técnica', [['Responsable técnico',r.techOwner],['Alternativa técnica',r.technicalSolution],['Factibilidad',r.feasibility],['Esfuerzo estimado',r.effort],['Costo / modalidad',r.cost],['Dependencias técnicas',r.technicalDependencies],['Aprobación TI',r.tiApproval],['Aprobación cliente',r.clientApproval]]],
    ['12. Cierre y entrega', [['Entregables',r.deliverables],['Documentación',r.docsUpdated],['Capacitación',r.training],['Validación del cliente',r.clientValidation],['Fecha de cierre',r.closeDate],['Comentarios',r.comments],['Referencias y adjuntos',r.references]]]
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><title>Requerimiento ${esc(t.id)}</title><style>body{font-family:Arial,sans-serif;color:#1f2937;font-size:10pt;line-height:1.4}h1{color:#155b8a;font-size:18pt;margin-bottom:4px}h2{font-size:12pt;color:#155b8a;border-bottom:1px solid #8bb7d7;padding-bottom:4px;margin-top:22px}table{width:100%;border-collapse:collapse;margin:8px 0 18px;page-break-inside:auto}tr{page-break-inside:avoid}td{border:1px solid #b7cddd;padding:7px;vertical-align:top}td:first-child{width:28%;font-weight:bold;background:#e8f1f8}p{white-space:pre-wrap;min-height:16px;margin:0}.meta{color:#667085;font-size:9pt}.rule{border:1px solid #d4a63a;background:#fff8e7;padding:10px}</style></head><body><h1>INFERENCE LABS 9 · FORMATO DE REQUERIMIENTOS</h1><p class="meta">Ticket Zendesk ${esc(tRef(t))} · Cliente ${esc(r.client || 'Por completar')} · Generado ${esc(todayStr())} · </p>${fields.map(([title,rows])=>`<h2>${title}</h2><table>${rows.map(([k,v])=>`<tr><td>${esc(k)}</td><td><p>${esc(v || 'Pendiente de confirmar')}</p></td></tr>`).join('')}</table>`).join('')}<p class="rule"><b>Regla de derivación:</b> no enviar a Tecnología como solicitud de estimación o compromiso hasta definir problema, objetivo, alcance, reglas de negocio, integraciones, dependencias y criterios de aceptación. Se permite una consulta técnica preliminar si se formula una pregunta puntual y se aclara que no aprueba alcance ni estima esfuerzo.</p><p class="meta">Documento de trabajo. La factibilidad, estimación, priorización y aprobación deben ser confirmadas por los responsables correspondientes. Una recomendación de IA no constituye aprobación.</p></body></html>`;
}
function ticketAccessTab(t) {
  if (isSlackOnlyRecord(t)) {
    const members = C.slackMembers[t.id] || [];
    const rows = members.map(m => { const name = slackDisplayName(t.id, m.id, { members }); return `<div class="acl-user"><span class="avatar">${esc(inits(name))}</span><span><b>${esc(name)}</b><small>${esc(m.email || 'Sin correo disponible')}</small></span><span class="pill ${m.accountUser ? 'p-green' : 'p-grey'}">${m.accountUser ? 'PM Hub: ' + esc(m.accountDisplayName || prettyUser(m.accountUser)) : 'Miembro Slack'}</span></div>`; }).join('');
    return `<div class="req-workspace"><div class="section-head"><div><h2>Personas involucradas</h2><p class="muted sm">Integrantes reales del canal Slack asociado. La membresía de Slack determina quién puede abrir este ticket.</p></div><button class="btn" data-act="slackOnlyRefresh" data-id="${esc(t.id)}">${ic('refresh',13)} Actualizar integrantes</button></div>
      <div class="notice-manual-ai">Canal: <b>#${esc(t.slackName || 'Slack')}</b> · Cliente: <b>${esc(t.client || 'Sin cliente')}</b></div>
      ${C.slackUsers[t.id]?.__namesUnavailable ? '<div class="notice-manual-ai">No se pudieron recuperar nombres desde Slack. Habilita users:read y vuelve a autorizar la aplicación de Slack.</div>' : ''}
      <div class="acl-list">${rows || '<div class="empty">No se pudieron recuperar los integrantes del canal. Comprueba que el bot pueda consultar la lista de miembros.</div>'}</div>
    </div>`;
  }
  if (!canOpenTicket(t.id)) return '<div class="empty">No tienes acceso a los involucrados de este ticket.</div>';
  if (!isAdmin()) {
    const members = C.slackMembers[t.id] || [];
    const rows = members.map(m => {
      const name = slackDisplayName(t.id, m.id, { members });
      return `<div class="acl-user"><span class="avatar">${esc(inits(name))}</span><span><b>${esc(name)}</b><small>${esc(m.email || 'Integrante del canal Slack')}</small></span><span class="pill ${m.accountUser ? 'p-green' : 'p-grey'}">${m.accountUser ? 'Cuenta PM Hub vinculada' : 'Miembro Slack'}</span></div>`;
    }).join('');
    return `<div class="req-workspace"><div class="section-head"><div><h2>Personas involucradas</h2><p class="muted sm">Integrantes reales del canal Slack asociado. La membresía del canal y el cliente autorizado determinan el acceso a este ticket.</p></div><button class="btn" data-act="refreshOne" data-id="${esc(t.id)}">${ic('refresh',13)} Actualizar integrantes</button></div><div class="acl-list">${rows || '<div class="empty">Actualiza el ticket para recuperar los nombres de los integrantes.</div>'}</div></div>`;
  }
  const owner = isAdmin(), a=UI.ticketAcl[t.id];
  if (!a) return `<div class="empty"><span class="spin">${ic('refresh',20)}</span><p>Cargando integrantes del canal y usuarios de PM Hub…</p><button class="btn pri" data-act="ticketAclLoad" data-id="${t.id}">Actualizar involucrados</button></div>`;
  const users=a.users||[], members=a.channelMembers||[];
  const accountMembers = users.slice().sort((a,b)=>String(a.user||'').localeCompare(String(b.user||''),'es'));
  const slackRows = members.map(m=>{const name=slackDisplayName(t.id,m.id,{members});return `<div class="acl-user"><span class="avatar">${esc(inits(name))}</span><span><b>${esc(name)}</b><small>${esc(m.email||'Sin correo disponible')}</small></span><span class="pill ${m.accountUser?'p-green':'p-grey'}">${m.accountUser?'Usuario PM Hub vinculado':'Miembro Slack'}</span></div>`;}).join('');
  const accountRows = accountMembers.map(u=>`<div class="acl-user"><span class="avatar">${esc(inits(prettyUser(u.user)))}</span><span><b>${esc(u.displayName || prettyUser(u.user))}</b><small>${esc(u.email||'Sin correo')} · ${esc(u.roleName||u.role||'Usuario')} · ${u.inSlackGroup?'<em class="acl-in">En el canal</em>':'<em class="acl-out">Fuera del canal</em>'}</small></span><span class="pill ${u.canAccess?'p-green':'p-grey'}">${u.canAccess?'Puede visualizar':'Sin acceso'}</span></div>`).join('');
  const channel = C.channels.find(c=>String(c.id)===String(a.channelId||t.slackId));
  return `<div class="req-workspace"><div class="section-head"><div><h2>Personas involucradas</h2><p class="muted sm">El acceso se concede exclusivamente a las cuentas vinculadas a Slack que sean miembros reales del canal asociado. La asignación de un cliente o un permiso manual no sustituye la membresía del canal.</p></div><button class="btn" data-act="ticketAclLoad" data-id="${t.id}">${ic('refresh',13)} Actualizar</button></div>
    ${owner?`<label class="req-field"><span>Canal de Slack asociado</span><select id="acl_channel"><option value="">Sin canal · no visible para colaboradores</option>${C.channels.filter(c=>c.is_member!==false).map(c=>`<option value="${esc(c.id)}" ${c.id===(a.channelId||t.slackId)?'selected':''}>#${esc(c.name)}</option>`).join('')}</select></label>`:`<div class="notice-manual-ai">Canal asociado: <b>${esc(channel?'#'+channel.name:'No vinculado')}</b></div>`}
    <div class="acl-two-col"><section><h3>Integrantes de Slack (${members.length})</h3><div class="acl-list">${slackRows||'<div class="muted">No se recuperaron integrantes del canal. Verifica que el bot tenga acceso.</div>'}</div></section><section><h3>Cuentas de PM Hub (${accountMembers.length})</h3><div class="acl-list">${accountRows||'<div class="muted">No hay cuentas de PM Hub vinculadas a este ticket.</div>'}</div></section></div>
    ${a.history?.length ? `<h3 style="margin-top:18px">Historial de cambios del canal</h3><div class="audit-list">${a.history.slice().reverse().slice(0,15).map(h=>`<div><b>${esc(prettyUser(h.by||''))}</b><span>${esc(h.action||'Actualizó el canal')} · ${esc(fmtTS(h.at))}</span></div>`).join('')}</div>` : ''}
    ${owner?`<div class="row wrap"><button class="btn pri" data-act="ticketAclSave" data-id="${t.id}">Guardar canal de Slack</button><span class="muted sm">La membresía real del canal determina quién puede ver el ticket.</span></div>`:''}</div>`;
}
function ticketHistoryTab(t) {
  const items = (t.audit || []).map((x,i)=>({...x,_source:'ticket',_index:i})).sort((a,b)=>(b.at||0)-(a.at||0));
  const logs = (S.log || []).filter(x=>String(x.tid)===String(t.id)).map((x,i)=>({...x,_source:'log',_index:i})).sort((a,b)=>(b.at||0)-(a.at||0));
  const all = [...items, ...logs].sort((a,b)=>(b.at||0)-(a.at||0));
  return `<div class="sec"><div class="row sp"><h3>Historial de cambios · ${isSlackOnlyRecord(t) ? 'Slack · #' + esc(t.slackName || '') : '#' + esc(t.id)}</h3><span class="muted sm">Cada cambio registra usuario y fecha</span>${isAdmin()&&hasDb()?`<button class="btn sm" data-act="versions" data-id="${esc(t.id)}">${ic('clock',13)} Versiones</button>`:''}</div>${all.length?`<div class="audit-list">${all.map(x=>`<article><div class="audit-avatar">${esc(inits(prettyUser(x.by||'Sistema')))}</div><div class="audit-entry-content"><b>${esc(prettyUser(x.by||'Sistema'))}</b><span>${esc(x.action||'Actualización')} · ${esc(fmtTS(x.at))}</span>${x.detail||x.txt?`<p>${esc(x.detail||x.txt)}</p>`:''}</div>${isAdmin()?`<button class="ibtn audit-delete" data-act="historyDelete" data-tid="${esc(t.id)}" data-source="${x._source}" data-hid="${esc(x.id||'')}" data-hat="${Number(x.at||0)}" title="Eliminar esta entrada del historial">${ic('trash',13)}</button>`:''}</article>`).join('')}</div>`:'<div class="empty">Aún no hay modificaciones registradas.</div>'}</div>`;
}

/* ---------- reuniones generales por cliente ---------- */
function clientMeetingsView() {
  const clients=clientOptions().filter(clientOk), c=UI.clientMeetings.client && clients.some(x=>cmp(x)===cmp(UI.clientMeetings.client))?UI.clientMeetings.client:(clients[0]||'');
  if (c && UI.clientMeetings.client!==c) UI.clientMeetings.client=c;
  const cfg=c?cfgGet(c):{}, ms=(cfg.meetings||[]).slice().reverse(), fake={id:'client:'+encodeURIComponent(c),client:c};
  return `<div class="page wide-page"><div class="section-head"><div><h1>Reuniones de clientes</h1><p class="lead">Registra reuniones semanales, acuerdos y pendientes por cliente, aunque no correspondan a un único ticket.</p></div></div>
    <div class="client-meeting-toolbar"><label class="req-field"><span>Cliente</span><select data-ch="clientMeetingsSel">${clients.map(x=>`<option value="${esc(x)}" ${cmp(x)===cmp(c)?'selected':''}>${esc(x)}</option>`).join('')}</select></label>${canEditModule('meetings') ? `<button class="btn pri" data-act="newMeeting" data-id="${fake.id}" ${!c?'disabled':''}>${ic('plus',14)} Nueva reunión</button>` : ''}</div>
    ${c?`<div class="client-meeting-context"><b>${esc(c)}</b><span>${Object.values(S.tickets).filter(t=>cmp(t.client)===cmp(c)).length} ticket(s) del cliente en tu espacio</span></div>${ms.length?ms.map(m=>meetCard(fake,m)).join(''):'<div class="empty">Todavía no hay reuniones registradas para este cliente.</div>'}`:'<div class="empty">No hay clientes asignados para mostrar.</div>'}</div>`;
}

/* --- plantillas del ticket --- */
function tplTab(t) {
  const cur = UI.tpl[t.id] || (UI.tpl[t.id] = { id: S.templates[0] && S.templates[0].id, text: null, edited: false });
  if (cur.text === null || !cur.edited) { const tp = S.templates.find(x => x.id === cur.id); cur.text = tp ? renderTpl(tp.body, t) : ''; }
  return `<div class="row" style="margin-bottom:10px"><select style="max-width:340px" data-ch="tplPick" data-id="${t.id}">${S.templates.map(x => `<option value="${x.id}" ${x.id === cur.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="btn" data-act="tplRegen" data-id="${t.id}" title="Volver a rellenar con los datos actuales">${ic('refresh', 14)} Rellenar de nuevo</button></div>
    <textarea id="tplText" data-ch="tplText" data-id="${t.id}" style="min-height:360px">${esc(cur.text)}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn pri" data-act="copyEl" data-el="tplText">${ic('copy', 14)} Copiar</button><button class="btn" data-act="tplMail" data-id="${t.id}">${ic('mail', 14)} Abrir en correo</button>${isAdmin() ? `<button class="btn" data-act="tplPolish" data-id="${t.id}" ${UI.busy['pol' + t.id] ? 'disabled' : ''}>${ic('spark', 14)} ${UI.busy['pol' + t.id] ? 'Puliendo…' : 'Pulir redacción con IA'}</button>` : ''}</div>
    <p class="muted sm">Se rellena con tus pendientes, siguientes pasos, estado, resumen y minuta de la última reunión. Edita el texto antes de enviarlo.</p>`;
}

/* --- panel IA --- */
function aiPanel(t) {
  const a = t.ai && t.ai.data, b = UI.busy['ai' + t.id];
  const items = (arr, kind) => (arr || []).map((x, i) => `<div class="aiitem"><div class="tx">${esc(x.texto)}<div>${x.responsable ? ownP(x.responsable) : ''} <span class="muted sm">${x.vence && x.vence !== 'null' ? 'vence ' + fmtDue(x.vence) : ''}</span></div></div><button class="btn sm" data-act="aiAdd" data-id="${t.id}" data-kind="${kind}" data-i="${i}" title="Agregar a Seguimiento">${ic('plus', 13)}</button></div>`).join('');
  return `<div class="row sp ai-panel-heading" style="margin-bottom:10px"><h3>${ic('spark', 16)} Asistente IA privado</h3><span class="muted sm">${t.ai ? ago(t.ai.ts) : ''}</span><button class="ibtn" data-act="aiPanelToggle" title="Ocultar el panel y ampliar el ticket">${ic('chev',14)}</button></div>
    <button class="btn pri" style="width:100%;justify-content:center" data-act="analyze" data-id="${t.id}" ${b || !canAI() || aiQuotaRemaining()===0 ? 'disabled' : ''}>${b ? '<span class="spin" style="display:inline-block">' + ic('refresh', 14) + '</span> Analizando…' : aiQuotaRemaining()===0 ? 'Límite de IA por hora' : ic('spark', 14) + (isSlackOnlyRecord(t) ? ' Analizar ticket (Slack)' : ' Analizar ticket (Zendesk + Slack)')}</button>
    ${canAssignTech() ? `<button class="btn" style="width:100%;justify-content:center;margin-top:6px" data-act="techEdit" data-id="${t.id}">${ic('hash', 14)} Asignar responsable técnico${techOf(t).name ? ': ' + esc(trunc(techOf(t).name, 22)) : ''}</button>` : ''}
    <details style="margin:10px 0"><summary>Agregar contexto o instrucción</summary><textarea data-ch="extra" data-id="${t.id}" placeholder="Pega correos, notas de llamada, algo que no esté en Zendesk/Slack…" style="margin-top:8px">${esc(UI.extra[t.id] || '')}</textarea><input type="text" id="aiInstr" placeholder="Instrucción para las respuestas (ej: tono más firme)" style="margin-top:6px"><button class="btn sm" style="margin-top:6px" data-act="analyze" data-id="${t.id}" data-instr="1">Regenerar con instrucción</button></details>
    ${a ? `${a.admin_recommendation ? `<div class="private-recommendation"><h4>✦ Recomendación privada para ti</h4>${a.admin_recommendation.decision ? `<p>${esc(a.admin_recommendation.decision)}</p>` : ''}${a.admin_recommendation.next_action ? `<p><b>Siguiente acción:</b> ${esc(a.admin_recommendation.next_action)}</p>` : ''}${(a.admin_recommendation.questions || []).length ? `<ul>${a.admin_recommendation.questions.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : ''}${a.message_to_share ? `<div class="share-message"><div class="row sp"><h4>Mensaje para compartir</h4><button class="btn sm" data-act="copyEl" data-el="ai_share_${t.id}">${ic('copy',13)} Copiar</button></div><pre id="ai_share_${t.id}">${esc(a.message_to_share)}</pre></div>` : ''}<div class="aibox"><h4>En qué estamos</h4><p>${esc(sumOf(t).text || '—')}</p>${sumActions(t)}${a.ultimo_avance ? `<h4 style="margin-top:8px">Último avance</h4><p>${esc(a.ultimo_avance)}</p>` : ''}${a.estado ? `<div class="row" style="margin-top:8px"><span class="muted sm">Estado sugerido:</span><span class="pill p-inference">${esc(a.estado)}</span>${ticketStatusOptions().includes(a.estado) && statusOf(t) !== a.estado ? `<button class="btn sm" data-act="aiState" data-id="${t.id}">Aplicar</button>` : ''}</div>` : ''}</div>
      ${allGaps(t).length ? `<div class="aibox" style="border-color:#f3d28a;background:var(--amber-bg)"><h4 style="color:var(--amber)">Falta</h4><ul class="clean">${allGaps(t).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${(a.alertas || []).length ? `<div class="aibox" style="border-color:#f1b9bf;background:var(--red-bg)"><h4 style="color:var(--red)">Atención</h4><ul class="clean">${a.alertas.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="aibox"><div class="row sp"><h4>Siguientes pasos</h4>${((a.siguientes_pasos || []).length + (a.pendientes || []).length) ? `<button class="btn sm" data-act="aiAddAll" data-id="${t.id}">Agregar todo</button>` : ''}</div>${items(a.siguientes_pasos, 'siguiente') || '<div class="muted">—</div>'}</div>
      <div class="aibox"><h4>Pendientes</h4>${items(a.pendientes, 'pendiente') || '<div class="muted">—</div>'}</div>
      ${(a.fechas || []).length ? `<div class="aibox"><h4>Fechas detectadas por IA</h4>${a.fechas.map((f, i) => `<div class="aiitem"><div class="tx"><b>${fmtDue(f.fecha)}</b> ${esc(f.hora && f.hora !== 'null' ? f.hora : '')} — ${esc(f.texto)}</div><button class="btn sm" data-act="aiRemind" data-id="${t.id}" data-i="${i}" title="Crear recordatorio">${ic('bell', 13)}</button></div>`).join('')}</div>` : ''}
      ${(a.respuestas || []).length ? `<div class="aibox"><h4>Respuestas sugeridas</h4>${a.respuestas.map((r, i) => `<div class="reply"><b>${esc(r.titulo)}</b><pre id="rp_${t.id}_${i}">${esc(r.texto)}</pre><div class="row"><button class="btn sm" data-act="copyEl" data-el="rp_${t.id}_${i}">${ic('copy', 13)} Copiar</button><button class="btn sm" data-act="aiToTpl" data-id="${t.id}" data-i="${i}">Llevar a Plantillas</button></div></div>`).join('')}</div>` : ''}` :
    `<div class="empty" style="padding:24px 4px">${b ? 'Analizando…' : 'Pulsa «Analizar» para recibir recomendaciones. Nada se aplica hasta que confirmes cada acción con sus botones.'}</div>`}`;
}

/* ---------- pendientes globales ---------- */
function allSteps() {
  const out = [];
  for (const t of Object.values(S.tickets)) for (const s of (t.steps || [])) if (!s.done) out.push({ t, s });
  return out.sort((a, b) => (a.s.due ? (b.s.due ? a.s.due.localeCompare(b.s.due) : -1) : (b.s.due ? 1 : 0)));
}
function pendingView() {
  const f = UI.pend;
  const list = allSteps().filter(({ t, s }) => (!f.owner || s.owner === f.owner) && (!f.type || s.type === f.type) && (!f.overdue || (s.due && parseDue(s.due) < new Date())));
  const ch = (k, v, l) => `<button class="chip ${f[k] === v ? 'on' : ''}" data-act="pendF" data-k="${k}" data-v="${v}">${l}</button>`;
  return `<div class="page"><h1>Pendientes y siguientes pasos</h1><p class="lead">Todo lo abierto en tus tickets, con responsable (cliente o Inference).</p>
    <div class="fbar" style="margin-bottom:14px">${ch('owner', '', 'Todos')}${ch('owner', 'cliente', 'Del cliente')}${ch('owner', 'inference', 'De Inference')}<span class="muted">|</span>${ch('type', '', 'Todo tipo')}${ch('type', 'siguiente', 'Siguientes pasos')}${ch('type', 'pendiente', 'Pendientes')}<span class="muted">|</span><label class="row sm"><input type="checkbox" data-ch="pendOver" ${f.overdue ? 'checked' : ''}> Solo vencidos</label></div>
    ${list.length ? `<table class="tb"><thead><tr><th></th><th>Ticket</th><th>Cliente</th><th>Tipo</th><th>Descripción</th><th>Resp.</th><th>Vence</th></tr></thead><tbody>${list.map(({ t, s }) => `<tr><td><input type="checkbox" data-ch="stepDone" data-id="${t.id}" data-sid="${s.id}"></td><td style="white-space:nowrap">${tagOf(t)} <a href="#" data-act="openTicket" data-id="${t.id}"><b>${esc(tRef(t))}</b></a></td><td>${esc(t.client || '—')}</td><td>${s.type === 'pendiente' ? 'Pendiente' : 'Siguiente paso'}</td><td>${esc(s.text)}</td><td>${ownP(s.owner)}</td><td class="num" ${s.due && parseDue(s.due) < new Date() ? 'style="color:var(--red);font-weight:600"' : ''}>${editBtn(t.id, s.id, s.due ? fmtDue(s.due) : 'sin fecha', 'Cambiar la fecha')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No hay pendientes con estos filtros.</div>'}</div>`;
}

/* ---------- update del día ---------- */
function dailyRows() {
  let list = Object.values(S.tickets).filter(t => !t.zdClosed);
  if (UI.daily.scope !== 'all') { const d = findDash(UI.daily.scope); if (d) { const ids = new Set(filterTickets(d.filters).map(t => t.id)); list = list.filter(t => ids.has(t.id)); } }
  return list.sort((a, b) => String(a.client || '').localeCompare(String(b.client || '')) || String(a.id).localeCompare(String(b.id), 'es', { numeric: true })).map(t => {
    const ns = nextStep(t), o = openSteps(t);
    return { t, st: statusOf(t), ns, lp: lastPublic(t), nc: o.filter(s => s.owner === 'cliente').length, ni: o.filter(s => s.owner === 'inference').length };
  });
}
const lastMove = r => isSlackOnlyRecord(r.t) ? (lastActivity(r.t) ? `Slack ${ago(lastActivity(r.t))}` : 'sin movimientos') : r.lp ? `${r.lp.side === 'cliente' ? 'Cliente' : 'Inference'} ${ago(r.lp.at)}` : 'sin movimientos';
const dailyLine = r => `Ticket ${esc(tRef(r.t))} | ${kindOf(r.t).toUpperCase()} | ${r.t.client || '-'} | Estado: ${r.st} | Siguiente: ${r.ns ? r.ns.text + ' (' + OWN[r.ns.owner] + ')' : 'sin definir (último: ' + lastMove(r) + ')'}${r.ns && r.ns.due ? ' | Vence: ' + fmtDue(r.ns.due) : ''}`;
function dailyView() {
  const rows = dailyRows();
  const scopes = [['all', 'Todos los tickets abiertos'], ...S.folders.flatMap(f => f.dashboards.map(d => [d.id, f.name + ' / ' + d.name]))];
  return `<div class="page"><h1>Resumen del día</h1><p class="lead">Una línea por ticket: estado, siguiente paso y de quién es. Se avisa a la hora configurada (${esc(S.settings.dailyTime)}) o cuando tú quieras.</p>
    <div class="row wrap" style="margin-bottom:14px"><select style="max-width:360px" data-ch="dailyScope">${scopes.map(s => `<option value="${esc(s[0])}" ${UI.daily.scope === s[0] ? 'selected' : ''}>${esc(s[1])}</option>`).join('')}</select>
      <button class="btn pri" data-act="dailyCopy">${ic('copy', 14)} Copiar texto</button><button class="btn" data-act="dailyCopyHTML">${ic('copy', 14)} Copiar tabla</button>${isAdmin() ? `<button class="btn" data-act="dailyAI" ${UI.busy.daily ? 'disabled' : ''}>${ic('spark', 14)} ${UI.busy.daily ? 'Redactando…' : 'Resumen con IA'}</button>` : ''}</div>
    ${isAdmin() && UI.dailyText ? `<div class="aibox"><h4>Resumen del día (IA)</h4><pre class="pre" id="dailyAI">${esc(UI.dailyText)}</pre><button class="btn sm" style="margin-top:8px" data-act="copyEl" data-el="dailyAI">${ic('copy', 13)} Copiar</button></div>` : ''}
    ${rows.length ? `<table class="tb"><thead><tr><th>Ticket</th><th>Tipo</th><th>Cliente</th><th>Estado</th><th>Siguiente paso</th><th>Resp.</th><th>Vence</th><th>Último movimiento</th><th>Abiertos (cliente / Inference)</th></tr></thead><tbody>${rows.map(r => `<tr class="click" data-act="openTicket" data-id="${r.t.id}"><td class="num"><b>${esc(tRef(r.t))}</b></td><td>${tagOf(r.t)}</td><td>${esc(r.t.client || '—')}</td><td><span class="pill ${r.st === 'Esperando cliente' ? 'p-cliente' : 'p-inference'}">${esc(r.st)}</span></td><td>${r.ns ? esc(r.ns.text) : '<span class="muted">sin definir</span>'}</td><td>${r.ns ? ownP(r.ns.owner) : ''}</td><td class="num">${r.ns ? fmtDue(r.ns.due) : ''}</td><td class="muted sm">${esc(lastMove(r))}</td><td class="num">${r.nc} / ${r.ni}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No hay tickets abiertos.</div>'}</div>`;
}

/* ---------- plantillas globales ---------- */
function templatesView() {
  const cur = S.templates.find(t => t.id === UI.tplEdit) || S.templates[0];
  return `<div class="page"><h1>Plantillas</h1><p class="lead">Se rellenan solas con los datos de cada ticket. Variables disponibles: ${TPL_VARS.map(v => `<code>{{${v}}}</code>`).join(' ')}</p>
    <div class="split" style="height:auto;gap:18px"><div style="width:260px;flex:none">${S.templates.map(t => `<div class="tn ${cur && cur.id === t.id ? 'on' : ''}" data-act="tplSel" data-id="${t.id}"><span>${esc(t.name)}</span></div>`).join('')}<button class="btn sm" style="margin-top:10px" data-act="tplNew">${ic('plus', 13)} Nueva plantilla</button></div>
    ${cur ? `<div style="flex:1;min-width:0"><label class="lb" style="margin-top:0">Nombre</label><input type="text" data-ch="tplName" data-id="${cur.id}" value="${esc(cur.name)}"><label class="lb">Contenido</label><textarea data-ch="tplBody" data-id="${cur.id}" style="min-height:360px">${esc(cur.body)}</textarea><div class="row" style="margin-top:10px"><button class="btn danger" data-act="tplDel" data-id="${cur.id}">${ic('trash', 14)} Eliminar</button><button class="btn" data-act="tplReset">Restaurar las de fábrica</button></div></div>` : ''}</div></div>`;
}

/* ---------- archivo ---------- */
function archiveView() {
  return `<div class="page"><h1>Archivo de cierres</h1><p class="lead">De los tickets de Zendesk se conserva solo el resumen final. Los de Slack guardan su ficha y se pueden reabrir.</p>
    ${S.archive.length ? S.archive.map((a, i) => `<div class="card" style="margin-bottom:12px"><div class="row sp"><div>${tagT(a.type || 'pry')} <b>${esc(a.code || '#' + a.id)}</b> ${esc(a.subject)} <span class="muted sm">· ${esc(a.client || '')} · cerrado ${esc((a.closedAt || '').slice(0, 10))}</span></div><div class="row">${isAdmin() && slackDone(S.tickets[a.id]) && S.archive.findIndex(x => x.id === a.id) === i ? `<button class="btn sm" data-act="slackReopen" data-id="${esc(a.id)}">Reabrir ticket</button>` : ''}<button class="btn sm" data-act="archCopy" data-i="${i}">${ic('copy', 13)}</button><button class="btn sm" data-act="archDl" data-i="${i}">${ic('down', 13)} .md</button><button class="btn sm danger" data-act="archDel" data-i="${i}">${ic('trash', 13)}</button></div></div><details><summary>Ver resumen</summary><pre class="pre" style="margin-top:8px">${esc(a.summary)}</pre></details></div>`).join('') : '<div class="empty">Aún no has archivado tickets.</div>'}</div>`;
}

/* ---------- modelo de IA ---------- */
function aiModelCard() {
  const s = S.settings, M = C.aiModels, pv = s.aiProvider || 'auto', h = C.health;
  const opt = (v, cur, label) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label || v)}</option>`;
  const list = (arr, cur, def) => [opt('', cur, 'Automático (' + (def || 'el mejor disponible') + ')'), ...(arr || []).map(m => opt(m, cur))].join('') + (cur && !(arr || []).includes(cur) ? opt(cur, cur, cur + ' (no listado)') : '');
  const gem = pv === 'gemini', grq = pv === 'groq';
  return `<div class="card stack" style="margin-bottom:16px"><h3>Modelo de IA</h3>
    <div class="muted sm">Solo se ofrecen modelos Gemini Flash / Flash-Lite y los modelos de Groq disponibles para tu llave. Se usa primero el que elijas. Si no responde o se quedó sin cupo, contesta otro proveedor y aquí ves cuál fue. Repetir una consulta con los mismos datos no gasta cupo.</div>
    <div class="row wrap" style="gap:16px;align-items:flex-end">
      <div style="min-width:180px"><label class="lb">Proveedor</label><select data-ch="aiProv"><option value="auto" ${pv === 'auto' ? 'selected' : ''}>Automático (recomendado)</option><option value="groq" ${grq ? 'selected' : ''}>Groq primero</option><option value="gemini" ${gem ? 'selected' : ''}>Gemini primero</option></select></div>
      ${gem ? `<div style="min-width:240px"><label class="lb">Modelo Gemini</label><select data-ch="aiModel" data-k="geminiModel">${list(M && M.gemini, s.geminiModel, M && M.defaults.gemini)}</select></div>` : ''}
      ${grq ? `<div style="min-width:240px"><label class="lb">Modelo Groq</label><select data-ch="aiModel" data-k="groqModel">${list(M && M.groq, s.groqModel, M && M.defaults.groq)}</select></div>` : ''}
      <button class="btn" data-act="aiModels">${ic('refresh', 14)} Ver modelos disponibles</button><button class="btn pri" data-act="aiTest">Probar IA</button>
    </div>
    ${M && (M.groqError || M.geminiError) ? `<div class="login-err">${esc(M.groqError ? 'Groq: ' + M.groqError : '')} ${esc(M.geminiError ? 'Gemini: ' + M.geminiError : '')}</div>` : ''}
    <div class="muted sm">${C.aiLast ? `Última respuesta: <b>${esc(C.aiLast.provider)}</b> · ${esc(C.aiLast.model || '')} (${ago(C.aiLast.at)}).` : h && h.ai ? `Configurado: ${esc(h.provider || '')}.` : 'La IA no está configurada en el Worker.'} ${gem || pv === 'auto' ? 'Para que Gemini no genere cobros, crea la llave en Google AI Studio con un proyecto sin facturación activada.' : ''}</div></div>`;
}

/* ---------- ajustes ---------- */
function totalsCard() {
  if (!isAdmin()) return '';
  const month = isoDay(new Date()).slice(0, 7);
  const cl = [...new Set([...statusClients(), ...Object.keys(S.clientCfg || {})])].sort((a, b) => a.localeCompare(b)), byClient = hoursByClient(month);
  return `<div class="card" style="margin-bottom:16px"><h3>Control de bolsas de horas por cliente</h3>
    <div class="muted sm" style="margin:4px 0 10px">Conserva el total estimado de requerimientos y configura las horas contratadas por mes y el umbral de aviso. El consumo se calcula sumando los registros de tiempo y los ajustes manuales de todos los tickets y requerimientos del cliente, incluso si están cerrados. Periodo actual: <b>${esc(month)}</b>.</div>
    ${cl.length ? `<div class="table-scroll"><table class="tb"><thead><tr><th>Cliente</th><th>Horas estimadas de requerimientos</th><th>Bolsa mensual contratada</th><th>Avisar cuando queden (h)</th><th>Horas consumidas</th><th>Saldo</th><th>Estado</th><th>Plataforma</th><th>Logo para el cliente (URL)</th></tr></thead><tbody>${cl.map(c => { const info = hourPackInfo(c, month, byClient); const cls = info.tone === 'bad' ? 'p-red' : info.tone === 'warning' ? 'p-cliente' : info.tone === 'good' ? 'p-green' : 'p-grey'; const estimated = Object.values(S.tickets).filter(t => norm(t.client) === norm(c) && zdOpen(t)).reduce((sum, t) => sum + (parseFloat(repHoursEst(t)) || 0), 0); return `<tr><td><b>${esc(c)}</b></td><td><input type="number" step="0.5" min="0" style="width:125px" data-ch="cfgField" data-c="${esc(c)}" data-k="totalEst" value="${esc(cfgGet(c).totalEst)}" placeholder="${esc(fmtH(estimated))}"></td><td><input type="number" step="0.25" min="0" style="width:125px" data-ch="cfgField" data-c="${esc(c)}" data-k="bolsa" value="${esc(cfgGet(c).bolsa)}" placeholder="Sin bolsa"></td><td><input type="number" step="0.25" min="0" style="width:105px" data-ch="cfgField" data-c="${esc(c)}" data-k="alertAt" value="${esc(cfgGet(c).alertAt)}"></td><td class="num">${fmtH(info.used)}</td><td class="num">${info.bag > 0 ? fmtH(info.remaining) : '—'}</td><td><span class="pill ${cls}">${esc(info.label)}</span></td><td><input type="text" style="width:170px" data-ch="cfgField" data-c="${esc(c)}" data-k="plataforma" value="${esc(cfgGet(c).plataforma)}" placeholder="Ej. Zendesk con Five9"></td><td><input type="url" style="width:170px" data-ch="cfgField" data-c="${esc(c)}" data-k="image" value="${esc(cfgGet(c).image || '')}" placeholder="https://…"></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="muted">Aún no hay clientes cargados.</div>'}
    <div class="muted sm" style="margin-top:9px">Los avisos se generan una vez por cliente, por periodo y por etapa: próximo al límite, límite alcanzado y bolsa excedida.</div></div>`;
}

function ticketStatusesCard() {
  const custom = Array.isArray(S.customTicketStatuses) ? S.customTicketStatuses : [];
  return `<div class="card ticket-status-settings" style="margin-bottom:16px">
    <div class="section-head"><div><h3>Estados generales de los tickets</h3><p class="muted sm">Los estados base se conservan para mantener las reglas automáticas. Puedes añadir estados propios, renombrarlos y retirar los que ya no estén en uso.</p></div><span class="pill p-inference">${ticketStatusOptions().length} estados</span></div>
    <div class="ticket-status-grid">${STATUSES.map(s=>`<div class="ticket-status-row"><span class="pill p-grey">${esc(s)}</span><small>Estado base · protegido</small></div>`).join('')}
      ${custom.map((s,i)=>`<div class="ticket-status-row"><span class="pill p-green">${esc(s)}</span><small>Personalizado</small><span class="row"><button class="ibtn" data-act="ticketStatusRename" data-index="${i}" title="Renombrar">${ic('edit',13)}</button><button class="ibtn" data-act="ticketStatusDelete" data-index="${i}" title="Quitar">${ic('trash',13)}</button></span></div>`).join('')}
    </div>
    <div class="row wrap" style="margin-top:12px"><input id="ticketStatusNew" type="text" placeholder="Nuevo estado (ej. En validación)" maxlength="48" style="max-width:320px"><button class="btn pri" data-act="ticketStatusAdd">${ic('plus',14)} Añadir estado</button></div>
  </div>`;
}

function settingsView() {
  const s = S.settings, h = C.health;
  const inp = (k, label, type = 'text', hint = '') => `<label class="lb">${label}</label><input type="${type}" data-ch="set" data-k="${k}" ${type === 'number' ? 'data-n="1"' : ''} value="${esc(s[k])}">${hint ? `<div class="muted sm" style="margin-top:3px">${hint}</div>` : ''}`;
  const chk = (k, label) => `<label class="row" style="margin-top:10px"><input type="checkbox" data-ch="setChk" data-k="${k}" ${s[k] ? 'checked' : ''}> ${label}</label>`;
  const unl = C.channels.filter(c => !c.archived && !Object.values(S.tickets).some(t => t.slackId === c.id));
  return `<div class="page"><h1>Ajustes</h1><p class="lead">Los datos del equipo se guardan en el servidor; estos ajustes son de este navegador. Las llaves viven en el Worker, no aquí. Versión ${VERSION}.</p>
    <div class="card stack" style="margin-bottom:16px"><h3>Conexión</h3>${DEFAULT_WORKER_URL ? `<div class="notice-manual-ai">Worker central configurado para todos los usuarios. La dirección ya no se solicita en cada inicio de sesión.</div>` : inp('workerUrl', 'URL del Worker', 'url', 'Este campo solo aplica a este navegador; para todos los usuarios configura config.js.')}
      <div class="muted sm">Sesión iniciada como <b>${esc((session() || {}).user || '')}</b>, vence ${esc(fmtTS((session() || {}).exp))}.</div>
      <div class="row"><button class="btn pri" data-act="testConn">Probar conexión</button><button class="btn" data-act="logout">${ic('logout', 14)} Cerrar sesión</button>${h ? `<span class="pill ${h.zendesk ? 'p-green' : 'p-red'}">Zendesk</span><span class="pill ${h.slack ? 'p-green' : 'p-red'}">Slack</span><span class="pill ${h.ai ? 'p-green' : 'p-red'}">IA</span><span class="pill ${h.kv ? 'p-green' : 'p-grey'}">Datos compartidos</span><span class="pill p-grey">Worker ${esc(h.version || 'sin versión')}</span><span class="muted sm">${esc(h.model || '')}</span>` : ''}</div></div>
    ${healthCard()}
    ${aiModelCard()}
    <div class="card" style="margin-bottom:16px"><div style="width:260px">${inp('aiPerHour', 'Consultas de IA por hora (freno contra clics repetidos)', 'number')}</div></div>
    ${ticketStatusesCard()}
    <div class="card" style="margin-bottom:16px"><h3>Equipo y accesos</h3><p class="muted sm">La administración de integrantes, contraseñas, roles y permisos tiene su propio espacio.</p><button class="btn pri" data-act="nav" data-v="team">${ic('users',14)} Administrar equipo y accesos</button></div>
    <div class="card" style="margin-bottom:16px"><h3>Qué tickets entran</h3>${inp('keywords', 'Palabras clave del Formulario de Zendesk', 'text', 'Entran los tickets cuyo «Formulario» contenga alguna (separadas por coma): evolutivo, deuda técnica, proyecto. Escribe * para traer los de todos los formularios.')}
      ${inp('internalDomains', 'Dominios del equipo Inference', 'text', 'Sirve para distinguir quién escribió: cliente o Inference.')}${chk('includeSolved', 'Incluir tickets resueltos al sincronizar')}${chk('autoDates', 'Detectar fechas mencionadas en Zendesk y Slack para proponer recordatorios (no usa IA)')}
      ${inp('dateOwner', 'Quién confirma la fecha de cierre', 'text', 'Se usa en el Calendario y en los avisos cuando falta una fecha.')}
      <div class="notice-manual-ai"><b>IA bajo demanda:</b> no se ejecuta en segundo plano ni al recibir tickets. Solo se consume cuando el administrador pulsa un botón de análisis.</div>
      ${chk('purgeClosed', 'Mostrar solo tickets abiertos: quitar de la plataforma los que ya no están abiertos en Zendesk (si tienen notas o reuniones tuyas, se guarda una ficha en el archivo). Sus horas se conservan en «Horas por cliente»')}
      ${(() => { const n = Object.values(S.tickets).filter(t => !zdOpen(t)).length; return `<div class="row" style="margin:4px 0 10px"><button class="btn sm" data-act="purgeNow" ${n ? '' : 'disabled'}>${ic('trash', 13)} Limpiar ahora los cerrados (${n})</button><span class="muted sm">Quita ya mismo de la plataforma los tickets cerrados en Zendesk.</span></div>`; })()}
      ${chk('autoClose', 'Cerrar y archivar solos los tickets que ya terminaron: Zendesk resuelto/cerrado y canal de Slack archivado (sin IA, no gasta tokens)')}${chk('autoCloseSummary', 'Al cerrar solo, generar también el resumen final (sin IA). Si lo desmarcas, solo archiva')}<div style="width:220px">${inp('autoCloseMin', 'Esperar antes de archivar (minutos)', 'number', '0 = al instante. Da margen por si reabren el ticket.')}</div>
      ${inp('areas', 'Áreas del equipo (separadas por coma)', 'text', 'Aparecen al asignar área a hitos, entregables y tareas.')}${inp('provider', 'Nombre del proveedor (para el Status)', 'text', 'Sale en el encabezado del reporte de Status.')}
      <div class="muted sm" style="margin-top:10px">Formularios detectados: ${C.forms.length ? C.forms.map(f => `<span class="ztag">${esc(f.name)}</span>`).join(' ') : '—'}</div></div>
    <div class="card" style="margin-bottom:16px"><h3>Frecuencia y alertas</h3><div class="row wrap" style="gap:18px;align-items:flex-start"><div style="width:180px">${inp('pollSec', 'Zendesk cada (seg)', 'number')}</div><div style="width:180px"><div class="muted sm">Slack: actualización manual al pulsar «Actualizar» en la barra superior.</div></div><div style="width:180px">${inp('leadMin', 'Avisar antes (min)', 'number')}</div><div style="width:180px">${inp('staleDays', 'Seguimiento tras (días)', 'number', 'Sin respuesta del cliente')}</div><div style="width:180px">${inp('replyHours', 'Responder en (horas)', 'number', 'Cliente esperando')}</div><div style="width:180px">${inp('dailyTime', 'Resumen del día a las', 'time')}</div></div>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="askNotif">Activar avisos del navegador</button><span class="muted sm">Estado: ${'Notification' in window ? Notification.permission : 'no disponible'}. Los avisos funcionan mientras la pestaña esté abierta (fíjala).</span></div>${inp('myName', 'Tu nombre (firma de plantillas)')}</div>
    ${totalsCard()}
    <div class="card" style="margin-bottom:16px"><h3>Datos</h3><div class="row wrap"><button class="btn" data-act="exportData">${ic('down', 14)} Exportar copia</button><label class="btn">${ic('up', 14)} Importar copia<input type="file" accept=".json" style="display:none" data-ch="importData"></label>
      <span class="muted sm">La sincronización se activa automáticamente cuando el Worker dispone de almacenamiento compartido.</span><button class="btn" data-act="syncNow">${ic('refresh', 14)} Sincronizar ahora</button></div>
      <div class="muted sm" style="margin-top:8px">${SH.err ? `<span style="color:var(--red)">${esc(SH.err)}</span>` : SH.last ? `Sincronizado ${ago(SH.last)} (versión ${SH.rev}). Lo que tú o tu equipo cambien en pasos, plan, reuniones, notas, status y dashboards se comparte solo.` : 'Aún no se ha sincronizado.'}</div></div>
    <div class="card"><h3>Canales de Slack detectados sin ticket (${unl.length})</h3>${UI.slackErr ? `<div class="login-err" style="margin:8px 0">Slack: ${esc(UI.slackErr)}</div>` : ''}<div class="muted sm" style="margin:6px 0 10px">Se muestran los canales disponibles para el usuario del token. Para verlos en detalle, abre «Slack sin ticket» en el menú principal.</div><div class="ztags">${unl.slice(0, 80).map(c => `<span class="ztag">#${esc(c.name)}${c.archived ? ' ✓' : ''}</span>`).join('') || '<span class="muted">—</span>'}</div></div></div>`;
}

/* ---------- toasts y modal ---------- */
function toast(msg, type) {
  const el = document.createElement('div'); el.className = 'toast ' + (type === 'err' ? 'err' : ''); el.textContent = msg;
  el.onclick = () => el.remove(); $('#toasts').appendChild(el); setTimeout(() => el.remove(), type === 'err' ? 9000 : 6000);
}
function openModal(html) { $('#modal').innerHTML = `<div class="mbox">${html}</div>`; }
function closeModal() { $('#modal').innerHTML = ''; if (pendingRender) render(); }

/* =====================================================================
   v1.5 — Vistas: Status, Gantt, plan, calendario y dashboards editables
   ===================================================================== */
function areaOpts(sel) {
  const list = allAreas(); if (sel && !list.includes(sel)) list.push(sel);
  return `<option value="">Área…</option>${list.map(a => `<option ${a === sel ? 'selected' : ''}>${esc(a)}</option>`).join('')}`;
}
const whoDatalist = () => `<datalist id="dl_who">${whoSuggestions().map(w => `<option value="${esc(w)}">`).join('')}</datalist>`;
const statePill = s => `<span class="pill ${({ Vencido: 'p-red', Hecho: 'p-green', Pasado: 'p-grey', Hoy: 'p-cliente', 'En curso': 'p-inference', 'Próximo': 'p-grey' })[s] || 'p-grey'}">${s}</span>`;

/* Registro de horas por ticket: el consumo mensual se suma automáticamente por cliente. */
function timeEntryModal(id, forMonth) {
  if (!canEditModule('status')) return toast('No tienes permiso para registrar horas.', 'err');
  const t = statusRecordById(id);
  if (!t) return toast('No se encontró el ticket o requerimiento.', 'err');
  if (t.closedRec && !isAdmin()) return toast('Solo la cuenta administradora puede cambiar las horas de un ticket ya cerrado.', 'err');
  // Desde «Horas por cliente» se abre en el mes que se está viendo; desde el ticket, en el mes actual.
  const month = UI.teMonth = forMonth || (UI.route.v === 'status' && UI.st.month) || isoDay(new Date()).slice(0, 7);
  const today = isoDay(new Date());
  const defaultDate = today.slice(0, 7) === month ? today : `${month}-01`;
  const by = hoursByMonth(t), all = sumHours(by), manual = Number((repOf(t).hours || {})[month]) || 0, months = [...by.keys()].sort().reverse();
  const entries = timeEntriesOf(t).filter(x => timeEntryMonth(x) === month).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const total = ticketHoursUsed(t, month);
  openModal(`<div class="hour-entry-modal">
    <div class="row sp"><div><h2>Registrar horas · ${esc(t.client || 'Sin cliente')}</h2><p class="muted sm">${esc(t.subject || ('Ticket #' + t.id))}</p></div><button class="ibtn" data-act="closeModal" aria-label="Cerrar">${ic('x',18)}</button></div>
    <div class="row wrap" style="margin-top:12px"><button class="ibtn" data-act="teMonth" data-id="${esc(id)}" data-m="${ymAdd(month, -1)}" title="Mes anterior">‹</button><b>${esc(monthName(month))}</b><button class="ibtn" data-act="teMonth" data-id="${esc(id)}" data-m="${ymAdd(month, 1)}" title="Mes siguiente">›</button>${months.map(m => `<button class="chip ${m === month ? 'on' : ''}" data-act="teMonth" data-id="${esc(id)}" data-m="${m}">${esc(monthName(m))} <b>${fmtH(by.get(m))}</b></button>`).join('')}</div>
    <div class="hour-entry-total"><span>Consumidas en ${esc(monthName(month))}</span><b>${fmtH(total)}</b></div><p class="muted sm">Total del requerimiento en todos los meses: <b>${fmtH(all)}</b></p>
    <div class="create-user-grid">
      <label class="lb">Fecha de inicio<input type="date" id="te_date" value="${esc(defaultDate)}" required></label>
      <label class="lb">Fecha fin<input type="date" id="te_date_end" value="${esc(defaultDate)}" min="${esc(defaultDate)}" required></label>
      <label class="lb" style="grid-column:1/-1">Horas de esfuerzo realizadas *<input type="number" id="te_hours" min="0" max="1000" step="0.25" inputmode="decimal" placeholder="Ej. 2.5" required><small class="muted">Escribe las horas reales que trabajaste; puede ser 0. Las fechas solo indican el periodo; no calculan ni modifican el esfuerzo.</small></label>
    </div>
    <label class="lb">Descripción del trabajo realizado<textarea id="te_description" rows="2" maxlength="500" placeholder="Ej. Reunión de coordinación, configuración, pruebas…"></textarea></label>
    <div class="row sp" style="margin-top:12px"><span class="muted sm">El registro quedará firmado con tu usuario.</span><button class="btn pri" data-act="timeEntrySave" data-id="${esc(id)}">${ic('check',14)} Registrar horas</button></div>
    <div class="hour-entry-history"><h3>Horas de ${esc(monthName(month))}</h3><div class="hour-entry-row"><div><b>Ajuste manual</b><div class="muted sm">El mismo que se edita con el lápiz en «Horas por cliente». Se suma a los registros.</div></div><span class="row"><input type="number" id="te_adj" min="0" step="0.25" style="width:90px" value="${manual || ''}" placeholder="0" aria-label="Ajuste manual de horas"><button class="btn sm" data-act="teAdjSave" data-id="${esc(id)}">Guardar</button></span></div>${entries.length ? entries.map(x => `<div class="hour-entry-row"><div><b>${esc(fmtDue(x.date))}${x.dateEnd && x.dateEnd !== x.date ? ' → ' + esc(fmtDue(x.dateEnd)) : ''} · ${fmtH(x.hours)}</b><div class="muted sm">${esc(x.description || 'Sin descripción')} · ${esc(prettyUser(x.by || ''))}</div></div>${(isAdmin() || norm(x.by) === norm(meName())) ? `<button class="ibtn" data-act="timeEntryDelete" data-id="${esc(id)}" data-entry="${esc(x.id)}" title="Eliminar registro">${ic('trash',14)}</button>` : ''}</div>`).join('') : '<div class="empty">No hay registros con fecha en este mes.</div>'}</div>
    <p class="muted xs">Son las mismas horas que ves en «Horas por cliente». No se calcula tiempo automáticamente a partir de mensajes de Slack o Zendesk.</p>
  </div>`);
}

const MANUAL_TYPES = ['pry', 'evo', 'dt', 'sop', 'plt', 'dm', 'otro'];
/* Formulario para incluir tickets que no llegaron desde Zendesk */
function statusManualModal(id = '', slack = null) {
  const t = id ? (S.statusManual || []).find(x => String(x.id) === String(id)) : null;
  if (id && !t) return toast('No se encontró el registro manual.', 'err');
  const ref = (t && t.slackRef) || slack;
  const r = t ? repOf(t) : { estado: 'En evaluación', area: '', resp: '', hEst: '', hours: {}, timeEntries: [], sit: '', next: '' };
  const currentClient = t ? t.client : (UI.st.client && !['*', '__none__'].includes(UI.st.client) ? UI.st.client : '');
  const assigned = myClients();
  const clients = [...new Set([...statusClients(), ...(Array.isArray(assigned) ? assigned : [])])].sort((a, b) => a.localeCompare(b, 'es'));
  const options = values => values.map(v => `<option value="${esc(v)}">`).join('');
  openModal(`<div class="status-manual-modal">
    <div class="row sp"><div><h2>${t ? 'Editar registro' : ref ? 'Registrar canal de Slack sin acceso' : 'Agregar requerimiento'}</h2><p class="muted sm">${ref ? 'Sus horas cuentan desde ahora, aunque PM Hub todavía no pueda leer el canal. Cuando haya acceso y actives el ticket, este registro se une solo.' : 'Registra un requerimiento aunque todavía no aparezca en Zendesk o no se haya sincronizado.'}</p></div><button class="ibtn" data-act="closeModal" aria-label="Cerrar">${ic('x', 18)}</button></div>
    <div class="status-manual-grid">
      <label class="lb">Cliente *<input type="text" id="sm_client" list="sm_clients" maxlength="100" value="${esc(currentClient)}" placeholder="Nombre del cliente" required><datalist id="sm_clients">${options(clients)}</datalist></label>
      ${ref ? `<label class="lb">Canal de Slack *<input type="text" id="sm_slack" maxlength="200" value="${esc(ref.name || ref.id || '')}" placeholder="Nombre o enlace del canal"></label>` : ''}
      <label class="lb">N° de ticket (opcional)<input type="text" id="sm_ticket_no" maxlength="40" value="${esc(t && t.ticketNo || '')}" placeholder="Ej. 12345"></label>
      <label class="lb status-manual-wide">Nombre del requerimiento *<input type="text" id="sm_subject" maxlength="240" value="${esc(t && t.subject || '')}" placeholder="Describe el requerimiento" required></label>
      <label class="lb">Tipo<select id="sm_type">${MANUAL_TYPES.map(v => [v, TYPES[v]]).map(([v,l]) => `<option value="${v}" ${(t && t.type || 'evo') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="lb">Estado<select id="sm_state">${REP_STATES.map(([v]) => `<option ${((r.estado || 'En evaluación') === v) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
      <label class="lb">Área / Impacto<input type="text" id="sm_area" maxlength="120" value="${esc(r.area || '')}" placeholder="Área responsable"></label>
      <label class="lb">Responsable<input type="text" id="sm_resp" maxlength="120" value="${esc(r.resp || '')}" placeholder="Nombre del responsable"></label>
      <label class="lb">Horas estimadas<input id="sm_est" type="number" min="0" step="0.5" value="${esc(r.hEst ?? '')}" placeholder="0"></label>
      <label class="lb">Ajuste manual de horas · ${esc(UI.st.month)}<input id="sm_hours" type="number" min="0" step="0.5" value="${esc(r.hours && r.hours[UI.st.month] != null ? r.hours[UI.st.month] : '')}" placeholder="0"></label>
      <label class="lb status-manual-wide">Situación actual<textarea id="sm_sit" rows="3" maxlength="2500" placeholder="Describe el avance actual">${esc(r.sit || '')}</textarea></label>
      <label class="lb status-manual-wide">Próxima acción<textarea id="sm_next" rows="3" maxlength="2500" placeholder="Indica el siguiente paso y quién lo realizará">${esc(r.next || '')}</textarea></label>
    </div>
    <div class="row sp status-manual-actions"><span class="muted sm">Los cambios se guardan localmente y se sincronizan con el equipo.</span><div class="row"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="statusManualSave" data-id="${esc(id)}" data-slack="${ref ? esc(ref.id || '-') : ''}">${ic('check',14)} Guardar registro</button></div></div>
  </div>`);
}

/* ================= HORAS POR CLIENTE ================= */
const hrNum = n => n ? fmtH(n) : '<span class="muted">0 h</span>';
const hrRef = t => {
  const ref = t.manualStatus ? (t.ticketNo ? '#' + t.ticketNo : t.slackRef ? '#' + (t.slackRef.name || t.slackRef.id) : 'Manual') : tRef(t), url = !t.manualStatus && !isSlackOnlyRecord(t) ? zdLink(t) : '';
  if (!t.closedRec && !t.manualStatus && canOpenTicket(t.id)) return `<a href="#" data-act="openTicket" data-id="${esc(t.id)}"><b>${esc(ref)}</b></a>`;
  return t.closedRec && url ? `<a href="${esc(url)}" target="_blank" rel="noopener" title="Abrir en Zendesk"><b>${esc(ref)}</b></a>` : `<b>${esc(ref)}</b>`;
};
/* «Se canceló»: solo se ofrece si el requerimiento no tiene horas en ningún mes. Con horas de esfuerzo cuenta como siempre. */
function cancelCell(t) {
  if (hoursByMonth(t).size) return '';
  const c = (t.rep && t.rep.cancel) || null, on = cancelOf(t), can = t.closedRec ? isAdmin() : canEditModule('status');
  if (!on && !can) return '';
  return `<div class="hr-cancel ${on ? '' : 'noprint'}">${can ? `<button class="btn sm ${on ? 'on' : ''}" data-act="cancelOpen" data-id="${esc(t.id)}" title="${on ? 'Ver o cambiar el motivo' : 'Marcar que se canceló y anotar el motivo'}">Se canceló</button>` : '<span class="pill p-red">Se canceló</span>'}${on && c && c.why ? `<div class="muted xs" title="${esc(prettyUser(c.by || ''))}${c.at ? ' · ' + esc(fmtTS(c.at)) : ''}">${esc(c.why)}</div>` : ''}</div>`;
}
function cancelModal(id) {
  const t = statusRecordById(id); if (!t) return toast('No se encontró el ticket o requerimiento.', 'err');
  const c = (t.rep && t.rep.cancel) || {}, mine = !!(t.rep && t.rep.estado === 'Cancelado');
  openModal(`<div class="row sp"><div><h2>Se canceló</h2><p class="muted sm">${esc(t.subject || '')} · ${esc(t.client || 'Sin cliente')}</p></div><button class="ibtn" data-act="closeModal" aria-label="Cerrar">${ic('x', 18)}</button></div>
    <label class="lb" style="margin-top:12px">¿Por qué se canceló? *<textarea id="cx_why" rows="3" maxlength="300" placeholder="Ej. El cliente ya no lo necesita">${esc(c.why || '')}</textarea></label>
    <div class="row sp" style="margin-top:14px">${mine ? `<button class="btn" data-act="cancelUndo" data-id="${esc(id)}">Quitar cancelación</button>` : '<span class="muted sm">Quedará firmado con tu usuario.</span>'}<button class="btn pri" data-act="cancelSave" data-id="${esc(id)}">${ic('check', 14)} Guardar</button></div>`);
}
/* Cambia el estado del reporte y deja la fecha de cierre coherente. */
function setRepEstado(t, v) {
  const r = repOf(t), done = REP_CLOSED.includes(v); r.estado = v;
  if (t.manualStatus) { if (done) t.closedAt = t.closedAt || Date.now(); else delete t.closedAt; }
  else if (done) r.closedOn = r.closedOn || isoDay(new Date()); else delete r.closedOn;
}
const CANCEL_ACT = {
  cancelOpen: d => canEditModule('status') ? cancelModal(d.id) : toast('No tienes permiso para cambiar este requerimiento.', 'err'),
  cancelSave: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para cambiar este requerimiento.', 'err');
    const why = String(($('#cx_why') || {}).value || '').trim(); if (!why) return toast('Escribe el motivo.', 'err');
    const t = statusRecordForEdit(d.id); if (!t) return;
    if (!cancelOf(t)) setRepEstado(t, 'Cancelado');
    repOf(t).cancel = { why: why.slice(0, 300), by: meName(), at: Date.now() };
    auditTicket(t, 'Marcó que se canceló', why.slice(0, 180)); save(900, 'status'); closeModal(); render(); toast('Quedó marcado como cancelado.');
  },
  cancelUndo: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para cambiar este requerimiento.', 'err');
    const t = statusRecordForEdit(d.id); if (!t) return;
    setRepEstado(t, t.manualStatus ? 'En evaluación' : ''); delete repOf(t).cancel;
    auditTicket(t, 'Quitó la cancelación', ''); save(900, 'status'); closeModal(); render(); toast('Se quitó la cancelación.');
  }
};
function hrFilters(clients, cl) {
  const s = UI.st, base = monthRecords(s.month).filter(hrFilter(cl, { ...s, types: [] })), types = Object.keys(TYPES).filter(k => s.types.includes(k) || base.some(x => x.type === k));
  const show = [['all', 'Abiertos y cerrados'], ['open', 'Abiertos'], ['closed', 'Cerrados'], ['cancel', 'Cancelados']];
  return `<div class="fbar noprint hr-filters">
    <select data-ch="stSel" data-k="client" aria-label="Cliente">${[...clients.map(c => [c, c]), ['__none__', 'Sin cliente'], ['*', 'Todos los clientes']].map(([v, l]) => `<option value="${esc(v)}" ${v === cl ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <span class="hr-month"><button class="ibtn" data-act="stMonth" data-n="-1" aria-label="Mes anterior">‹</button><input type="month" data-ch="stSel" data-k="month" value="${esc(s.month)}" aria-label="Mes"><button class="ibtn" data-act="stMonth" data-n="1" aria-label="Mes siguiente">›</button></span>
    <select data-ch="stSel" data-k="src" aria-label="Origen">${[['', 'Todos los orígenes'], ['zendesk', 'Zendesk'], ['slack', 'Solo Slack'], ['manual', 'Manual']].map(([v, l]) => `<option value="${v}" ${s.src === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${show.map(([k, l]) => `<button class="chip ${s.show === k ? 'on' : ''}" data-act="stShow" data-k="${k}">${l}</button>`).join('')}<span class="f-sep"></span>
    ${types.map(k => `<button class="chip ${s.types.includes(k) ? 'on' : ''}" data-act="stType" data-t="${k}">${TYPES[k]} <b>${base.filter(x => x.type === k).length}</b></button>`).join('')}</div>`;
}
function hrNote(m) {
  const z = UI.zdm.m[m];
  if (C.health && !C.health.zendesk) return '';
  if (C.zdStErr) return `<div class="login-err noprint row sp"><span>No se pudo comprobar en Zendesk qué tickets siguen abiertos: ${esc(C.zdStErr)}.</span><button class="btn sm" data-act="stReload">${ic('refresh', 12)} Volver a leer</button></div>`;
  const btn = `<button class="btn sm" data-act="stReload" ${z && z.busy ? 'disabled' : ''}>${ic('refresh', 12)} Volver a leer</button>`;
  if (z && z.err) return `<div class="login-err noprint row sp"><span>No se pudieron leer los tickets cerrados de Zendesk: ${esc(z.err)}. Se muestran los que PM Hub conserva.</span>${btn}</div>`;
  if (!z || z.busy || !z.at) return `<div class="muted sm noprint hr-note">Leyendo los tickets cerrados del mes en Zendesk…</div>`;
  return `<div class="muted sm noprint hr-note row sp"><span>Cerrados leídos de Zendesk ${esc(ago(z.at))}.${z.rec ? ` Se recuperaron las horas de ${z.rec} ticket(s) que ya se habían quitado.` : ''}${z.more ? ' <b>Zendesk entrega como máximo 1.000 resultados: podrían faltar los más antiguos.</b>' : ''}</span>${btn}</div>`;
}
function recActions(t) {
  const can = t.closedRec ? isAdmin() : canEditModule('status'); if (!can) return '';
  const b = (act, icon, l, x = '') => `<button class="ibtn" data-act="${act}" data-id="${esc(t.id)}" title="${l}" aria-label="${l}" ${x}>${ic(icon, 14)}</button>`;
  return b('timeEntryAdd', 'clock', 'Ver o registrar horas') + b(t.manualStatus ? 'statusManualEdit' : 'recEdit', 'edit', 'Editar datos del requerimiento')
    + (t.closedRec ? '' : b('clientUpdateEdit', 'eye', 'Preparar Status visible para el cliente'))
    + (t.manualStatus ? b('statusManualDelete', 'trash', 'Eliminar registro') : !t.closedRec && isAdmin() ? b('repAI', 'spark', 'Completar situación con IA', UI.busy['ai' + t.id] ? 'disabled' : '') : '');
}
/* Lo que antes se editaba en «Reporte de avance». */
function recEditModal(id) {
  const t = statusRecordById(id); if (!t) return toast('No se encontró el ticket o requerimiento.', 'err');
  const r = repOf(t), d = repDerived(t), zh = zdHours(t), m = UI.st.month;
  const txt = (k, l, x = '') => `<label class="lb">${l}<input type="text" id="re_${k}" maxlength="200" value="${esc(r[k] || '')}" placeholder="${esc(d[k] || x)}"></label>`;
  const area = (k, l) => `<label class="lb status-manual-wide">${l}<textarea id="re_${k}" rows="3" maxlength="1200" placeholder="${esc(d[k] || '')}">${esc(r[k] || '')}</textarea></label>`;
  openModal(`<div class="status-manual-modal"><div class="row sp"><div><h2>Editar requerimiento</h2><p class="muted sm">${esc(tRef(t))} · ${esc(t.subject || '')}</p></div><button class="ibtn" data-act="closeModal" aria-label="Cerrar">${ic('x', 18)}</button></div>
    <div class="status-manual-grid">
      <label class="lb">Estado<select id="re_estado"><option value="">Auto · ${esc(repEstado({ ...t, rep: { ...r, estado: '' } }))}</option>${REP_STATES.map(([n]) => `<option ${r.estado === n && repEstado(t) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${txt('area', 'Área / Impacto', 'Área responsable')}${txt('resp', 'Responsable', 'Nombre del responsable')}
      <label class="lb">Horas estimadas<input type="number" id="re_hEst" min="0" step="0.5" value="${esc(r.hEst ?? '')}" placeholder="${zh === null ? 'Por definir' : esc(zh)}"></label>
      <label class="lb">Ajuste manual de horas · ${esc(monthName(m))}<input type="number" id="re_hours" min="0" step="0.25" value="${esc(r.hours[m] ?? '')}" placeholder="0"></label>
      ${area('sit', 'Situación actual')}${area('next', 'Próxima acción')}
    </div>
    <div class="row sp" style="margin-top:14px"><span class="muted sm">Lo que dejes vacío se completa solo con los datos de Zendesk y Seguimiento.</span><button class="btn pri" data-act="recEditSave" data-id="${esc(id)}">${ic('check', 14)} Guardar</button></div></div>`);
}
const REC_ACT = {
  recEdit: d => canEditModule('status') ? recEditModal(d.id) : toast('No tienes permiso para editar este requerimiento.', 'err'),
  recEditSave: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para editar este requerimiento.', 'err');
    const v = k => String(($('#re_' + k) || {}).value || '').trim(), num = x => x === '' || (Number.isFinite(Number(x)) && Number(x) >= 0);
    if (!num(v('hEst')) || !num(v('hours'))) return toast('Las horas deben ser un número igual o mayor que cero.', 'err');
    const t = statusRecordForEdit(d.id); if (!t) return;
    const r = repOf(t), m = UI.st.month, shown = r.estado && repEstado(t) === r.estado ? r.estado : '', done = [];
    for (const [k, l] of [['area', 'área'], ['resp', 'responsable'], ['hEst', 'horas estimadas'], ['sit', 'situación'], ['next', 'próxima acción']]) if (v(k) !== String(r[k] ?? '').trim()) { r[k] = v(k); done.push(l); }
    if (v('estado') !== shown) { setRepEstado(t, v('estado')); done.push('estado'); }
    if (v('hours') !== String(r.hours[m] ?? '')) { if (v('hours') === '') delete r.hours[m]; else r.hours[m] = Number(v('hours')); done.push(`ajuste de horas ${m}`); }
    if (done.length) { auditTicket(t, 'Actualizó Status', done.join(', ')); save(900, 'status'); checkHourPackAlerts(); }
    closeModal(); render(); toast(done.length ? 'Cambios guardados.' : 'No había cambios.');
  }
};
function hoursData() {
  const s = UI.st, clients = statusClients(), cl = stClientSel(), rows = monthRecords(s.month).filter(hrFilter(cl)), byClient = hoursByClient(s.month);
  const sum = (a, k) => Math.round(a.reduce((n, x) => n + (x[k] || 0), 0) * 100) / 100, pure = s.show === 'all' && !s.src && !s.types.length;
  // En Ajustes se puede fijar el total estimado de un cliente: manda cuando no hay filtros.
  const estOf = (a, c) => { const f = pure && c ? cfgGet(c).totalEst : ''; return f !== '' && f != null && !isNaN(parseFloat(f)) ? parseFloat(f) : sum(a, 'est'); };
  const groups = new Map(); rows.forEach(x => { const k = norm(x.t.client); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
  const names = cl === '*' ? [...clients.filter(c => groups.has(norm(c)) || (pure && (Number(cfgGet(c).bolsa) > 0 || byClient.get(norm(c))))), ...(groups.has('') ? [''] : [])] : [cl === '__none__' ? '' : cl];
  const per = names.map(c => { const a = groups.get(norm(c)) || []; return { c, a, used: sum(a, 'used'), est: estOf(a, c), pack: c ? hourPackInfo(c, s.month, byClient) : null }; }).sort((a, b) => b.used - a.used || a.c.localeCompare(b.c, 'es'));
  return { cl, clients, rows, per, sum, pure, byClient, types: Object.keys(TYPES).filter(k => rows.some(x => x.type === k)) };
}
function hoursView() {
  const s = UI.st, m = s.month, { cl, clients, rows, per, sum, pure, types } = hoursData(), one = cl !== '*', edit = canEditModule('status');
  const used = sum(rows, 'used'), est = per.reduce((n, p) => n + p.est, 0), open = rows.filter(x => !x.closed).length, closed = rows.length - open;
  const bags = per.filter(p => p.pack && p.pack.bag > 0), bag = bags.reduce((n, p) => n + p.pack.bag, 0), bagUsed = bags.reduce((n, p) => n + p.pack.used, 0), left = bag - bagUsed;
  const mLabel = new Date(m + '-01T00:00:00').toLocaleDateString('es-PE', { month: 'long', year: 'numeric' }), title = cl === '*' ? 'Todos los clientes' : cl === '__none__' ? 'Sin cliente' : cl;
  const tile = (n, l, d = '', cls = '') => `<div class="hr-tile ${cls}"><span>${l}</span><b>${n}</b><small>${d}</small></div>`;
  const pct = n => used ? Math.round(n / used * 100) : 0;
  const typeRows = types.map(k => { const a = rows.filter(x => x.type === k), h = sum(a, 'used'), c = a.filter(x => x.closed).length, sl = a.filter(x => /^slack/.test(x.src)).length; return `<tr><td>${tagT(k)} ${esc(TYPES[k])}${sl ? `<div class="muted xs">${sl} solo en Slack</div>` : ''}</td><td class="num">${a.length - c}</td><td class="num">${c}</td><td class="num">${hrNum(sum(a, 'est'))}</td><td class="num"><b>${hrNum(h)}</b></td><td class="hr-share"><span class="hr-bar"><i class="t-${k}" style="width:${pct(h)}%"></i></span>${pct(h)} %</td></tr>`; }).join('');
  const packPill = p => !p.pack || !p.pack.bag ? '<span class="muted">Sin bolsa</span>' : `<span class="pill ${{ bad: 'p-red', warning: 'p-cliente', good: 'p-green' }[p.pack.tone] || 'p-grey'}">${esc(p.pack.label)}</span>`;
  const clientRows = per.map(p => `<tr class="click" data-act="stClient" data-c="${esc(p.c || '__none__')}"><td><b>${esc(p.c || 'Sin cliente')}</b><div class="muted xs">Abiertos: ${p.a.filter(x => !x.closed).length} · Cerrados: ${p.a.filter(x => x.closed).length}</div></td>${types.map(k => { const a = p.a.filter(x => x.type === k); return `<td class="num">${a.length ? `${hrNum(sum(a, 'used'))}<div class="muted xs">${a.length} req.</div>` : '<span class="muted">—</span>'}</td>`; }).join('')}<td class="num"><b>${hrNum(p.used)}</b></td><td class="num">${p.pack && p.pack.bag ? fmtH(p.pack.bag) : '—'}</td><td class="num">${p.pack && p.pack.bag ? `<span class="${p.pack.remaining < 0 ? 'hr-neg' : ''}">${fmtH(p.pack.remaining)}</span>` : '—'}</td><td>${packPill(p)}</td></tr>`).join('');
  const list = rows.slice().sort((a, b) => b.used - a.used || a.closed - b.closed || String(a.t.client || '').localeCompare(String(b.t.client || ''), 'es') || String(b.t.id).localeCompare(String(a.t.id), 'es', { numeric: true }));
  const detail = list.map(({ t, used: h, cancel, est: e, type, src, closed: c, end }) => `<tr><td class="nw">${hrRef(t)}<div class="muted xs">${SRC_LABEL[src]}</div></td><td>${esc(tplVars(t).asunto || t.subject)}${one ? '' : `<div class="muted xs">${esc(t.client || 'Sin cliente')}</div>`}</td><td>${tagT(type)}</td><td><span class="pill ${c ? 'p-grey' : 'p-green'}">${cancel ? 'Cancelado' : c ? 'Cerrado' : 'Abierto'}</span>${c ? (end ? `<div class="muted xs">${esc(end.split('-').reverse().join('/'))}</div>` : '') : `<div class="muted xs">${esc(repEstado(t))}</div>`}</td><td class="num">${e === null ? '<span class="muted">Por definir</span>' : fmtH(e)}</td><td class="num"><b>${hrNum(h)}</b>${shiftNote(t, m) ? `<div class="muted xs">${esc(shiftNote(t, m))}</div>` : ''}${cancelCell(t)}</td><td class="noprint nw">${recActions(t)}</td></tr>`).join('');
  return `<div class="page wide-page hr-page">
    <div class="section-head"><div><h1>Horas por cliente</h1><p class="lead">${esc(title)} · ${esc(mLabel)}${one && cfgGet(cl).plataforma ? ' · Plataforma: ' + esc(cfgGet(cl).plataforma) : ''}</p></div><div class="row wrap noprint">${edit ? `<button class="btn" data-act="statusManualAdd">${ic('plus', 14)} Agregar requerimiento</button><button class="btn" data-act="stFill" title="Completa área, responsable, situación y próxima acción con lo que ya está registrado">${ic('check', 14)} Autocompletar</button>` : ''}<button class="btn" data-act="hrCsv">${ic('down', 14)} Descargar CSV</button><button class="btn" data-act="stPrint">${ic('file', 14)} Imprimir / PDF</button></div></div>
    ${hrFilters(clients, cl)}${hrNote(m)}
    <div class="hr-tiles">${tile(fmtH(used), 'Horas consumidas', pure ? 'Todos los tipos' : 'Según los filtros elegidos')}${tile(bag ? fmtH(bag) : 'Sin configurar', 'Bolsa contratada', bag ? (one ? 'Definida en Ajustes' : `${bags.length} cliente(s) con bolsa`) : 'Se define en Ajustes')}${tile(bag ? fmtH(left) : '—', 'Saldo de la bolsa', bag ? (pure ? '' : 'Cuenta todas las horas, sin filtros') : '', bag && left < 0 ? 'bad' : '')}${tile(fmtH(est), 'Horas estimadas', 'De los requerimientos del mes')}${tile(rows.length, 'Requerimientos', `${open} abiertos · ${closed} cerrados`)}</div>
    ${rows.length || per.length ? '' : '<div class="empty">No hay requerimientos en este mes con estos filtros.</div>'}
    ${types.length ? `<h2>Por tipo</h2><div class="table-scroll"><table class="tb"><thead><tr><th>Tipo</th><th class="num">Abiertos</th><th class="num">Cerrados</th><th class="num">Estimadas</th><th class="num">Consumidas</th><th>Parte del total</th></tr></thead><tbody>${typeRows}</tbody></table></div>` : ''}
    ${!one && per.length ? `<h2>Por cliente</h2><div class="table-scroll"><table class="tb"><thead><tr><th>Cliente</th>${types.map(k => `<th class="num">${esc(TYPES[k])}</th>`).join('')}<th class="num">Total</th><th class="num">Bolsa</th><th class="num">Saldo</th><th>Estado de la bolsa</th></tr></thead><tbody>${clientRows}</tbody></table></div>` : ''}
    ${rows.length ? `<h2>Requerimientos</h2><div class="table-scroll"><table class="tb"><thead><tr><th>N°</th><th>Requerimiento</th><th>Tipo</th><th>Estado</th><th class="num">Estimadas</th><th class="num">Consumidas en el mes</th><th class="noprint"></th></tr></thead><tbody>${detail}</tbody></table></div>` : ''}</div>`;
}
function hrCsv() {
  const { rows } = hoursData(); if (!rows.length) return toast('No hay requerimientos para descargar.', 'err');
  const q = v => { let x = v == null ? '' : String(v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(x)) x = "'" + x; return `"${(typeof v === 'number' ? x.replace('.', ',') : x).replace(/"/g, '""')}"`; };
  const head = ['Cliente', 'N°', 'Requerimiento', 'Tipo', 'Origen', 'Estado', 'Fecha de cierre', 'Horas estimadas', 'Horas consumidas ' + UI.st.month, 'Motivo de cancelación', 'Horas de otros meses', 'Área / Impacto', 'Responsable', 'Situación actual', 'Próxima acción'];
  const body = rows.map(x => [x.t.client || 'Sin cliente', x.t.manualStatus ? x.t.ticketNo || '' : tRef(x.t).replace(/^#(?=\d)/, ''), x.t.subject, TYPES[x.type], SRC_LABEL[x.src], x.cancel ? 'Cancelado' : x.closed ? 'Cerrado' : 'Abierto', x.end, x.est ?? '', x.used, x.cancel ? ((x.t.rep || {}).cancel || {}).why || '' : '', shiftNote(x.t, UI.st.month), ...['area', 'resp', 'sit', 'next'].map(k => (x.t.rep || {})[k] || repDerived(x.t)[k] || '')]);
  download(`horas-${UI.st.month}.csv`, '\ufeff' + [head, ...body].map(r => r.map(q).join(';')).join('\r\n'), 'text/csv');
}

function statusView() {
  zdMonthLoad(UI.st.month);
  return hoursView();
}

/* ================= STATUS CLIENTE · vista pública controlada ================= */
function clientUpdateFor(t) { return (S.clientUpdates || []).find(x => String(x.recordId) === String(t.id)) || null; }
function clientStatusModal(id) {
  if (!canEditModule('status')) return toast('No tienes permiso para publicar el Status del cliente.', 'err');
  const t = statusRecordById(id); if (!t) return toast('No se encontró el requerimiento.', 'err');
  const current = clientUpdateFor(t), r = repOf(t), d = repDerived(t);
  openModal(`<div class="row sp"><div><h2>Status visible para el cliente</h2><p class="muted sm">Solo se publicarán los tres textos revisados aquí. Notas internas, horas, recomendaciones de IA, conversaciones y responsables internos no se muestran.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <div class="client-publish-meta"><b>${esc(t.client || 'Sin cliente')}</b><span>${esc(t.subject || '')}</span><small>${t.ticketNo ? 'Ticket #' + esc(t.ticketNo) : t.manualStatus ? 'Registro manual' : 'Ticket #' + esc(t.id)}</small></div>
    <label class="lb">Estado para el cliente<select id="cu_status">${REP_STATES.map(([v]) => `<option ${String(current?.status || repEstado(t)) === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    <label class="lb">Resumen ejecutivo *<textarea id="cu_summary" rows="3" maxlength="1200" placeholder="Resumen breve y claro para el cliente">${esc(current?.summary || r.sit || d.sit || '')}</textarea></label>
    <label class="lb">¿Dónde estamos? *<textarea id="cu_current" rows="3" maxlength="1200" placeholder="Etapa actual y avance confirmado">${esc(current?.current || r.sit || d.sit || '')}</textarea></label>
    <label class="lb">Siguientes pasos *<textarea id="cu_next" rows="3" maxlength="1200" placeholder="Próximas actividades que se pueden comunicar al cliente">${esc(current?.next || r.next || d.next || '')}</textarea></label>
    <label class="row" style="margin-top:12px"><input type="checkbox" id="cu_publish" ${current?.published ? 'checked' : ''}> Publicar / mantener visible para el cliente</label>
    <div class="row sp" style="margin-top:16px"><span class="muted sm">La publicación quedará firmada con tu usuario y fecha.</span><button class="btn pri" data-act="clientStatusSave" data-id="${esc(t.id)}">Guardar Status cliente</button></div>`);
}
function clientStatusView() {
  const allowed = isAdmin() ? statusClients() : (myClients() || []);
  const clients = allowed.filter(Boolean).sort((a,b)=>a.localeCompare(b,'es'));
  const selected = clients.some(c=>cmp(c)===cmp(UI.clientStatusClient)) ? UI.clientStatusClient : (clients[0] || '');
  UI.clientStatusClient = selected;
  let records = [];
  const canReadSource = isAdmin() || Object.keys(S.tickets || {}).length > 0 || (S.statusManual || []).length > 0;
  if (canReadSource) {
    const source = [...Object.values(S.tickets || {}), ...(S.statusManual || [])];
    records = source.filter(t => t && selected && cmp(t.client) === cmp(selected))
      .filter(t => { const u = clientUpdateFor(t); return (zdOpen(t) && !REP_CLOSED.includes(repEstado(t))) || !!(u && u.published); })
      .map(t => {
        const u = clientUpdateFor(t), published = !!(u && u.published === true);
        return {
          id: String(t.id), recordId: String(t.id), client: String(t.client || ''),
          ticketNo: String(t.ticketNo || (t.manualStatus ? '' : t.id || '')),
          subject: String(t.subject || 'Requerimiento'), type: String(kindOf(t) || ''),
          status: String(published && u.status || repEstado(t) || 'En seguimiento'),
          summary: published ? String(u.summary || '') : '',
          current: published ? String(u.current || '') : '',
          next: published ? String(u.next || '') : '',
          published, publishedAt: Number(published ? (u.publishedAt || u.updatedAt || 0) : 0),
          updatedAt: t.updatedAtAudit || t.updatedAt || t.createdAt || 0,
          image: String((cfgGet(t.client||selected)||{}).image || '')
        };
      });
  } else {
    records = (Array.isArray(S.clientStatuses) ? S.clientStatuses : [])
      .filter(x => x && selected && cmp(x.client) === cmp(selected));
    if (!records.length) records = (S.clientUpdates || []).filter(x => x && x.published && selected && cmp(x.client) === cmp(selected));
  }
  records.sort((a,b)=>(Number(b.publishedAt||b.updatedAt||0)-Number(a.publishedAt||a.updatedAt||0)) || String(a.subject||'').localeCompare(String(b.subject||''),'es'));
  const image = String((cfgGet(selected)||{}).image || records.find(x=>x.image)?.image || '');
  const cards = records.map(x => {
    const published = x.published === true;
    const ticket = x.ticketNo ? `Ticket #${esc(x.ticketNo)}` : 'Requerimiento';
    return `<article class="client-status-card">
      <div class="row sp"><span class="pill" style="background:${repColor(x.status)}18;color:${repColor(x.status)}">${esc(x.status || 'En seguimiento')}</span><span class="muted sm">${ticket}</span></div>
      <h2>${esc(x.subject || 'Requerimiento')}</h2>
      ${published ? `<div class="client-status-section"><b>Resumen</b><p>${esc(x.summary || 'Sin resumen publicado.')}</p></div><div class="client-status-section"><b>¿Dónde estamos?</b><p>${esc(x.current || 'Sin actualización publicada.')}</p></div><div class="client-status-section"><b>Siguientes pasos</b><p>${esc(x.next || 'Próximos pasos por comunicar.')}</p></div><footer>Actualizado el ${esc(fmtTS(x.publishedAt || x.updatedAt))}</footer>${canEditModule('status')?`<div class="client-status-update-action"><button class="btn sm" data-act="clientUpdateEdit" data-id="${esc(x.recordId||x.id)}">${ic('edit',13)} Actualizar publicación</button></div>`:''}` : `<div class="client-status-pending"><b>Actualización en preparación</b><p>El equipo está revisando la información que se compartirá con el cliente.</p></div>${canEditModule('status') ? `<div class="row" style="margin-top:12px"><button class="btn sm pri" data-act="clientUpdateEdit" data-id="${esc(x.recordId || x.id)}">Preparar publicación</button></div>` : `<footer>Seguimiento actualizado: ${esc(fmtTS(x.updatedAt))}</footer>`}`}
    </article>`;
  }).join('');
  const emptyMessage = !clients.length
    ? 'No tienes clientes asignados a esta cuenta. Solicita al administrador que configure tu alcance.'
    : 'No hay requerimientos registrados para este cliente en Horas por cliente.';
  return `<div class="page wide-page client-portal">
    <div class="client-portal-head ${image ? 'has-logo' : 'no-logo'}">
      ${image ? `<div class="client-portal-visual"><img class="client-portal-logo" src="${esc(image)}" alt="Logo de ${esc(selected)}"></div>` : ''}
      <div class="client-portal-head-copy"><span class="client-portal-kicker">PM HUB · SEGUIMIENTO</span><h1>${esc(selected||'Status de requerimientos')}</h1><p class="lead">Consulta el estado de tus requerimientos, el avance actual y los siguientes pasos comunicados por el equipo.</p><div class="client-portal-public-note">${ic('shield-check',14)} Información aprobada para el cliente</div>${isAdmin() ? `<div class="client-portal-admin-tools"><button class="btn sm" data-act="clientBrandEdit">${ic('image',13)} Configurar logo del cliente</button></div>` : ''}</div>
      <div class="client-portal-mark">${ic('eye',25)}<b>Vista cliente</b></div>
    </div>
    ${clients.length ? `<div class="client-portal-filter"><label class="req-field"><span>Cliente</span><select data-ch="clientStatusSel">${clients.map(c=>`<option value="${esc(c)}" ${cmp(c)===cmp(selected)?'selected':''}>${esc(c)}</option>`).join('')}</select></label><span class="muted sm">${records.length} requerimiento(s)</span></div>` : ''}
    ${records.length ? `<div class="client-status-grid">${cards}</div>` : `<div class="empty client-portal-empty"><div class="empty-icon">${ic('clipboard',28)}</div><b>${clients.length ? 'Todavía no hay requerimientos para mostrar' : 'No hay clientes asignados'}</b><p>${esc(emptyMessage)}</p></div>`}
  </div>`;
}

/* ================= SLACK · canales sin ticket Zendesk ================= */

function slackChannelDetailHTML() {
  // La vista previa puede incluir integrantes y actividad de canales aún no aprobados: solo el administrador la puede consultar.
  if (!isAdmin()) return '<div class="empty">La vista previa de canales no aprobados está reservada al administrador. Los canales autorizados aparecen en Mis tickets.</div>';
  const detail = UI.slackView.detail;
  const selected = detail && detail.channel ? C.channels.find(c => String(c.id) === String(detail.channel.id)) : null;
  if (UI.slackView.loading && !selected) return `<div class="empty slack-loading"><span class="spin">${ic('refresh',22)}</span><b>Cargando vista previa del canal…</b></div>`;
  if (!selected) return `<div class="empty">Selecciona un canal para ver su vista previa.</div>`;
  const members = detail.members || [];
  const messages = (detail.messages || []).slice(-100).reverse();
  const saved = (S.slackNoTicket || []).map(String).includes(String(selected.id)) || selected.approvedAsSlackTicket === true;
  const recordId = slackOnlyRecordId(selected.id);
  if (saved) return `<div class="card slack-preview-approved"><div class="row sp"><div><span class="muted xs">CANAL APROBADO · PM HUB</span><h2>#${esc(selected.name)}</h2><p class="muted sm">Este canal tiene una ficha de seguimiento unificada. Ábrela para acceder a Seguimiento, Gantt y plan, Slack, Reuniones, Involucrados, Historial y Plantillas.</p></div><span class="pill p-green">Activo</span></div><button class="btn pri" data-act="slackChannelOpen" data-id="${esc(selected.id)}">${ic('file',14)} Abrir seguimiento</button></div>`;
  const memberRows = members.map(m => { const name = slackDisplayName(recordId, m.id, { members }); return `<article class="slack-ticket-member"><span class="avatar">${esc(inits(name))}</span><div><b>${esc(name)}</b><small>${esc(m.email || 'Sin correo disponible')}</small></div><span class="pill ${m.accountUser ? 'p-green' : 'p-grey'}">${m.accountUser ? 'Cuenta PM Hub vinculada' : 'Miembro Slack'}</span></article>`; }).join('');
  const activityHTML = `${detail.userNamesAvailable === false ? '<div class="notice-manual-ai">Slack no devolvió todos los nombres. Revisa el permiso users:read y vuelve a autorizar la aplicación.</div>' : ''}<div class="slack-ticket-messages">${messages.map(m => `<article><div class="row sp"><b>${esc(slackDisplayName(recordId, m.user, { users: detail.users || {}, members, username: m.username }))}</b><small>${esc(fmtSlackTS(m.ts))}</small></div><p>${esc(slackText(m.text || '', detail.users || {}))}</p></article>`).join('') || '<div class="muted">No hay mensajes disponibles.</div>'}</div>`;
  const membersHTML = `${detail.userNamesAvailable === false ? '<div class="notice-manual-ai">No se pudieron recuperar todos los nombres de Slack. Revisa users:read y vuelve a autorizar la aplicación.</div>' : ''}<div class="slack-ticket-members">${memberRows || '<div class="empty">No se pudieron recuperar los integrantes.</div>'}</div>`;
  return `<div class="crumbs slack-ticket-crumbs"><span>Slack</span><span>Vista previa</span><span><b>#${esc(selected.name)}</b></span><span class="grow"></span><span class="pill ${selected.private ? 'p-cliente' : 'p-grey'}">${selected.private ? 'Privado' : 'Público'}</span></div>
    <div class="tk slack-ticket-shell">
      <aside class="tk-left slack-ticket-left"><div class="slack-channel-symbol">#</div><h2>#${esc(selected.name)}</h2><div class="slack-channel-meta"><span>${Number(selected.num_members || members.length)} integrantes</span><span>${selected.archived ? 'Archivado' : 'Activo'}</span><span>${selected.created ? 'Creado ' + new Date(selected.created * 1000).toLocaleDateString('es-PE') : 'Canal Slack'}</span></div><p class="muted sm">Esta es solo una vista previa. Todavía no es un ticket de seguimiento de PM Hub.</p></aside>
      <section class="tk-center slack-ticket-center"><div class="tk-head slack-ticket-head"><div><span class="muted xs">VISTA PREVIA · SLACK</span><h2>#${esc(selected.name)}</h2><div class="muted sm">Revisa la actividad y los integrantes antes de aprobar el canal.</div></div><div class="row"><button class="btn" data-act="slackChannelRefresh" data-id="${esc(selected.id)}">${ic('refresh',14)} Actualizar actividad</button><button class="btn" data-act="slackChannelClose">Volver a canales</button></div></div>
        <div class="tk-tabs slack-ticket-tabs"><button class="${UI.slackView.detailTab !== 'members' ? 'on' : ''}" data-act="slackDetailTab" data-tab="activity">${ic('mail',14)} Actividad</button><button class="${UI.slackView.detailTab === 'members' ? 'on' : ''}" data-act="slackDetailTab" data-tab="members">${ic('users',14)} Integrantes (${members.length})</button></div><div class="tk-body slack-ticket-body">${UI.slackView.detailTab === 'members' ? membersHTML : activityHTML}</div>
      </section>
      <aside class="tk-right slack-ticket-right"><div class="row sp"><h3>Activar seguimiento</h3><span class="pill p-grey">Pendiente</span></div><p class="muted sm">Solo tú, como administradora principal, puedes asignar el cliente y convertir este canal en un requerimiento de PM Hub. Después se abrirá la ficha unificada, sin crear nada en Zendesk.</p><div class="notice-manual-ai">Cliente de referencia: <b>${esc(((S.slackSpaces || {})[String(selected.id)]?.clients || [])[0] || 'No asignado')}</b><br>${selected.is_member === false ? 'El bot no es miembro. Invítalo al canal antes de activarlo.' : 'El bot puede consultar este canal.'}</div>${isAdmin() ? `<button class="btn pri block" data-act="slackChannelAssign" data-id="${esc(selected.id)}" ${selected.is_member === false ? 'disabled' : ''}>${ic('plus',14)} Asignar cliente y activar ticket</button>` : '<span class="pill p-grey">Pendiente de aprobación del administrador</span>'}<button class="btn block" data-act="slackChannelClose">Volver a canales</button></aside>
    </div>`;
}
function slackView() {
  if (!isAdmin()) return myTicketsView();
  const savedIds = new Set([...(S.slackNoTicket || []).map(String), ...(C.channels || []).filter(c => c.approvedAsSlackTicket === true).map(c => String(c.id))]);
  const linked = new Set(Object.values(S.tickets || {}).filter(t => !isSlackOnlyRecord(t)).map(t=>String(t.slackId||'')).filter(Boolean));
  (C.channels || []).forEach(c => { if (c.linkedToZendesk) linked.add(String(c.id)); });
  const channels = (C.channels || []).filter(c => savedIds.has(String(c.id)) && c.is_member === true && !linked.has(String(c.id)) && !c.archived).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const q = norm(UI.slackView.q || '');
  const privacy = UI.slackView.privacy || 'all';
  const filtered = channels.filter(c => (!q || norm(c.name+' '+c.id+' '+(c.topic||'')+' '+(c.purpose||'')).includes(q)) && (privacy==='all' || (privacy==='private' ? c.private : !c.private)));
  const selected = UI.slackView.detail && UI.slackView.detail.channel;
  const body = selected || UI.slackView.loading ? slackChannelDetailHTML() : `<div class="slack-kpis"><div class="card"><b>${channels.length}</b><span>Canales añadidos</span></div><div class="card"><b>${channels.filter(c=>c.private).length}</b><span>Privados</span></div><div class="card"><b>${channels.filter(c=>!c.private).length}</b><span>Públicos</span></div></div>
    ${SH.err ? `<div class="login-err">${esc('No se pudo confirmar la sincronización compartida: ' + SH.err)}</div>` : UI.slackErr ? `<div class="login-err">${esc(UI.slackErr)}</div>` : ''}
    <div class="slack-list-toolbar"><input type="search" data-ch="slackSearch" value="${esc(UI.slackView.q)}" placeholder="Filtrar canales añadidos…" aria-label="Filtrar canales añadidos">
      <select data-ch="slackPrivacy" aria-label="Filtrar privacidad"><option value="all" ${privacy==='all'?'selected':''}>Todos los canales</option><option value="public" ${privacy==='public'?'selected':''}>Públicos</option><option value="private" ${privacy==='private'?'selected':''}>Privados</option></select>
      <span class="muted sm" data-slack-count>${filtered.length} de ${channels.length} canal(es)</span></div>
    <div class="slack-channel-grid">${filtered.map(c=>`<article class="slack-channel-card" data-channel-name="${esc(norm(c.name + ' ' + c.id + ' ' + (c.topic || '') + ' ' + (c.purpose || '')))}"><div class="row sp"><div class="slack-hash">#</div><span class="pill ${c.private?'p-cliente':'p-grey'}">${c.private?'Privado':'Público'}</span></div><h3>#${esc(c.name)}</h3><p class="muted sm">${Number(c.num_members||0)} integrante(s) · ${c.is_member === false ? 'Bot no invitado' : 'Bot con acceso'} · ${esc(slackSpaceClient((S.slackSpaces || {})[String(c.id)] || {}, S.tickets[slackOnlyRecordId(c.id)], c) || 'Cliente sin asignar')}</p><div class="row sp"><span class="muted xs">${c.created ? 'Creado ' + esc(new Date(c.created*1000).toLocaleDateString('es-PE')) : 'Canal Slack'}</span><span class="row">${c.is_member === false ? `<span class="muted xs">Invita al bot para abrir</span>` : !slackSpaceClient((S.slackSpaces || {})[String(c.id)] || {}, S.tickets[slackOnlyRecordId(c.id)], c) ? `<button class="btn sm pri" data-act="slackChannelAssign" data-id="${esc(c.id)}">Asignar cliente</button>` : `<button class="btn sm pri" data-act="openSlackOnlyTicket" data-id="${esc(slackOnlyRecordId(c.id))}">Abrir ticket</button>`}${isAdmin() ? `<button class="btn sm danger" data-act="slackChannelRemove" data-id="${esc(c.id)}" title="Desactivar ticket solo Slack">${ic('x',13)}</button>` : ''}</span></div></article>`).join('') || (C.channels.length ? '<div class="empty">No has activado tickets solo Slack todavía. Ve a «Canales de Slack», asigna un cliente y activa los canales que deban tener seguimiento en PM Hub.</div>' : '<div class="empty">No hay canales cargados. Pulsa «Actualizar» en la barra superior para consultar Slack.</div>')}<div class="empty" data-slack-empty hidden>No hay canales que coincidan con los filtros.</div></div>
    <p class="muted xs slack-access-note">Esta lista contiene canales activados por el administrador como tickets de seguimiento independientes. PM Hub crea una ficha interna, pero no crea ni modifica tickets en Zendesk.</p>`;
  return `<div class="page wide-page slack-unlinked-page"><div class="section-head"><div><h1>Tickets solo en Slack</h1><p class="lead">Canales que el administrador activó como tickets de seguimiento independientes de Zendesk.</p></div><button class="btn" data-act="slackRefresh">${ic('refresh',14)} Actualizar canales</button></div>${body}</div>`;
}
function fmtSlackTS(ts) { const n = Number(ts); return Number.isFinite(n) && n > 0 ? new Date(n*1000).toLocaleString('es-PE') : ''; }
function slackOnlyRecordId(channelId) {
  return 'slack:' + String(channelId || '').trim();
}
function slackSpaceClient(space = {}, record = null, channel = null) {
  const candidates = [];
  if (Array.isArray(space.clients)) candidates.push(...space.clients);
  else if (typeof space.clients === 'string') candidates.push(space.clients);
  candidates.push(space.client, space.clientName, space.assignedClient, space.customer);
  candidates.push(record && record.client, channel && channel.slackClient, channel && channel.client);
  return candidates.map(x => String(x || '').trim()).find(Boolean) || '';
}
function slackSpaceTitle(space = {}, record = null, channel = null) {
  return String(space.title || space.projectTitle || (record && record.subject) || (channel && channel.slackTitle) || (channel && (channel.topic || channel.purpose || channel.name)) || '').trim();
}
function slackClientCode(client, channel) {
  const source = String(client || '').trim() || String(channel?.name || '').replace(/^#/, '').split(/[-_\s]/)[0] || 'SLK';
  return norm(source).replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}
function slackTypeCode(value, client, channel) {
  const raw = String(value || '').toLowerCase();
  if (['evo','pry','dt','plt','dm'].includes(raw)) return raw.toUpperCase();
  const text = norm(`${client || ''} ${channel?.name || ''}`);
  if (/piloto|pilot/.test(text)) return 'PLT';
  if (/demo|demostr/.test(text)) return 'DM';
  return 'EVO';
}
function nextSlackTicketCode(channel, client, type) {
  const prefix = `${slackTypeCode(type, client, channel)}-SL-${slackClientCode(client, channel)}-`;
  const used = Object.values(S.tickets || {}).map(t => String(t?.ticketCode || '')).filter(x => x.startsWith(prefix));
  const next = used.reduce((max, code) => Math.max(max, Number(code.slice(prefix.length)) || 0), 0) + 1;
  return prefix + String(next).padStart(3, '0');
}
function ensureSlackOnlyTicket(channel, client, title = '') {
  if (!channel || !channel.id) return null;
  const id = slackOnlyRecordId(channel.id), old = S.tickets[id] || {}, now = Date.now();
  const subject = String(title || old.subject || channel.topic || channel.purpose || channel.name || 'Requerimiento Slack').trim();
  const record = {
    ...old,
    id,
    slackOnly: true,
    slackOnlyActive: true,
    slackId: String(channel.id),
    slackName: String(channel.name || old.slackName || ''),
    slackAuto: false,
    slackManualOff: true,
    client: String(client || old.client || ''),
    subject,
    type: 'slack',
    formName: 'Requerimiento gestionado en Slack',
    ticketNo: '',
    ticketCode: old.ticketCode || nextSlackTicketCode(channel, client || old.client, old.slackTypeCode || old.typeCode),
    slackTypeCode: slackTypeCode(old.slackTypeCode || old.typeCode, client || old.client, channel).toLowerCase(),
    zdStatus: '',
    zdClosed: false,
    lastSlackTs: old.lastSlackTs || '0',
    createdAt: old.createdAt || new Date(Number(channel.created || Math.floor(now / 1000)) * 1000).toISOString(),
    updatedAt: old.updatedAt || new Date(now).toISOString(),
    ...(old.slackClosed ? { slackClosed: null, closedAt: 0, internal: old.internal === 'Cerrado' ? '' : old.internal } : {}),
    tags: Array.isArray(old.tags) ? old.tags : [],
    custom_fields: [],
    steps: Array.isArray(old.steps) ? old.steps : [],
    reminders: Array.isArray(old.reminders) ? old.reminders : [],
    plan: Array.isArray(old.plan) ? old.plan : [],
    meetings: Array.isArray(old.meetings) ? old.meetings : [],
    audit: Array.isArray(old.audit) ? old.audit : [],
    statusHistory: Array.isArray(old.statusHistory) ? old.statusHistory : [],
    converted: old.converted && typeof old.converted === 'object' ? old.converted : {},
    rep: old.rep || { estado: '', area: '', resp: '', hEst: '', hours: {}, timeEntries: [], sit: '', next: '' }
  };
  S.tickets[id] = record;
  adoptManualSlack(record);
  return record;
}
async function openSlackOnlyWorkspace(ticketId) {
  const id = String(ticketId || '');
  const channelId = id.startsWith('slack:') ? id.slice(6) : id;
  const recordId = slackOnlyRecordId(channelId);
  let t = S.tickets[recordId] || S.tickets[id] || null;

  if (isAdmin()) {
    let channel = C.channels.find(c => String(c.id) === channelId);
    if (!channel || channel.is_member !== true) {
      try {
        const fresh = await api('/slack/channels?refresh=1');
        C.channels = Array.isArray(fresh.channels) ? fresh.channels : C.channels;
        channel = C.channels.find(c => String(c.id) === channelId);
      } catch (e) {
        return toast('No se pudo actualizar la conexión con Slack: ' + e.message, 'err');
      }
    }
    if (!channel) return toast('Slack no devolvió este canal. Pulsa «Actualizar canales» y vuelve a abrirlo.', 'err');

    const space = (S.slackSpaces || {})[channelId] || {};
    const approvedLocal = (S.slackNoTicket || []).map(String).includes(channelId);
    const approvedRemote = channel.approvedAsSlackTicket === true;
    if (!approvedLocal && !approvedRemote) {
      return toast('Este canal todavía no está aprobado como requerimiento Solo Slack.', 'err');
    }
    if (channel.is_member !== true) {
      return toast('El bot de PM Hub no pertenece a este canal. Invítalo y actualiza los canales; no necesitas cambiar la API.', 'err');
    }
    const client = slackSpaceClient(space, t, channel);
    if (!client) return slackChannelAssignModal(channelId);

    const title = slackSpaceTitle(space, t, channel);
    S.slackNoTicket = [...new Set([...(S.slackNoTicket || []).map(String), channelId])];
    S.slackSpaces = S.slackSpaces || {};
    S.slackSpaces[channelId] = { ...space, clients: [client], ...(title ? { title } : {}), active: true };
    t = ensureSlackOnlyTicket(channel, client, title);
    if (!t) return toast('No se pudo reconstruir la ficha del canal. Revisa la asignación del cliente.', 'err');
    t.slackOnlyActive = true;
    t.client = client;
    t.slackId = channelId;
    t.slackName = channel.name || t.slackName || '';
    persistLocal();

    // Guardar la ficha recuperada antes de consultar el historial.
    try { await syncShared(false, 'slack'); }
    catch (e) { console.warn('No se pudo sincronizar la ficha recuperada de Slack:', e); }
    t = S.tickets[recordId] || t;
  } else {
    // Revalidar desde el Worker cada apertura: no depender de una ficha local antigua ni de un permiso en caché.
    try { await syncShared(false, 'myTickets'); } catch (e) {
      return toast('No se pudo validar tu acceso al requerimiento: ' + e.message, 'err');
    }
    t = S.tickets[recordId] || t;
    const allowedChannel = Array.isArray(C.allowedSlackChannelIds) && C.allowedSlackChannelIds.map(String).includes(channelId);
    if (!t || !isSlackOnlyRecord(t) || (!ticketAllowedBySlack(recordId) && !allowedChannel)) {
      return toast('Este requerimiento no está autorizado para tu cuenta. Actualiza Mis tickets o solicita al administrador que revise tu membresía de Slack.', 'err');
    }
    if (t.slackOnlyActive === false && allowedChannel) {
      t.slackOnlyActive = true;
      persistLocal();
    } else if (t.slackOnlyActive === false) {
      return toast('El administrador desactivó este requerimiento Slack.', 'err');
    }
  }

  if (!t || !isSlackOnlyRecord(t) || (t.slackOnlyActive === false && !isSlackOnlyApproved(channelId))) {
    return toast('No se pudo recuperar la ficha del canal. Comprueba que siga aprobado y que tu cuenta pertenezca al canal.', 'err');
  }
  if (t.slackOnlyActive === false && isSlackOnlyApproved(channelId)) t.slackOnlyActive = true;
  if (!isAdmin() && !ticketAllowedBySlack(recordId) && !(Array.isArray(C.allowedSlackChannelIds) && C.allowedSlackChannelIds.map(String).includes(channelId))) {
    return toast('No perteneces al canal Slack asociado o ya no está autorizado.', 'err');
  }

  UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.loading = false; UI.slackView.tab = 'channels';
  try {
    const result = await refreshSlackOnlyTicket(recordId);
    go('ticket', recordId);
    save(900, 'ticket'); render();
    toast(`Seguimiento abierto · ${result.messages} mensaje(s), ${result.members} integrante(s).`);
  } catch (e) {
    if (!isAdmin() && e.status === 403) {
      delete S.tickets[recordId]; delete C.slack[recordId]; delete C.slackMembers[recordId]; delete C.slackUsers[recordId];
      await syncShared(true).catch(() => {});
      render();
      return toast('Tu acceso se retiró porque ya no perteneces al canal Slack o el canal dejó de estar autorizado.', 'err');
    }
    render();
    toast('No se pudo validar o actualizar Slack: ' + e.message, 'err');
  }
}


async function repairSlackApprovals() {
  if (!isAdmin()) return toast('Solo la administradora principal puede reparar las aprobaciones de Slack.', 'err');
  if (!configured()) return toast('No hay conexión con el Worker configurada en este navegador.', 'err');
  try {
    await syncShared(false, 'slack');
    const fresh = await api('/slack/channels?refresh=1');
    C.channels = Array.isArray(fresh.channels) ? fresh.channels : [];
    const approved = C.channels.filter(c => c.approvedAsSlackTicket === true).map(c => String(c.id));
    const linked = new Set(Object.values(S.tickets || {}).filter(t => !isSlackOnlyRecord(t)).map(t => String(t.slackId || '')).filter(Boolean));
    let repaired = 0, needsClient = 0, unavailable = 0;
    S.slackNoTicket = [...new Set([...(S.slackNoTicket || []).map(String), ...approved])];
    for (const id of S.slackNoTicket.map(String)) {
      const channel = C.channels.find(c => String(c.id) === id);
      if (!channel || channel.is_member !== true || linked.has(id) || channel.linkedToZendesk) { unavailable++; continue; }
      const recordId = slackOnlyRecordId(id);
      const old = S.tickets[recordId] || null;
      const space = (S.slackSpaces || {})[id] || {};
      const client = slackSpaceClient(space, old, channel);
      if (!client) { needsClient++; continue; }
      const title = slackSpaceTitle(space, old, channel);
      S.slackSpaces[id] = { ...space, clients: [client], ...(title ? { title } : {}), active: true };
      const record = ensureSlackOnlyTicket(channel, client, title);
      if (record) {
        record.slackOnlyActive = true;
        record.client = client;
        record.slackId = id;
        record.slackName = channel.name || record.slackName || '';
        repaired++;
      }
    }
    persistLocal();
    await syncShared(false, 'slack');
    render();
    toast(`Reparación terminada: ${repaired} ficha(s) recuperada(s), ${needsClient} pendiente(s) de cliente y ${unavailable} canal(es) sin acceso o vinculados a Zendesk.`);
  } catch (e) {
    toast('No se pudo reparar la sincronización de Slack: ' + e.message, 'err');
  }
}

function slackChannelAssignModal(channelId, draft = {}) {
  if (!isAdmin()) return toast('Solo el administrador puede activar tickets Solo Slack.', 'err');
  const id = String(channelId || ''), channel = (C.channels || []).find(c => c.id === id);
  if (!channel) return toast('No se encontró el canal. Actualiza Slack e inténtalo de nuevo.', 'err');
  const current = (S.slackSpaces || {})[id] || {};
  const record = S.tickets[slackOnlyRecordId(id)] || {};
  const title = String(draft.title || (manualOfChannel(channel) || {}).subject || slackSpaceTitle(current, record, channel) || '');
  const typeCode = slackTypeCode(draft.typeCode || record.slackTypeCode || (manualOfChannel(channel) || {}).type, '', channel).toLowerCase();
  const approved = (S.slackNoTicket || []).map(String).includes(id);
  openModal(`<div class="row sp"><div><h2>${approved ? 'Editar ticket solo Slack' : 'Activar ticket solo Slack'} · #${esc(channel.name)}</h2><p class="muted sm">Al activarlo, se crea una ficha interna de PM Hub. El acceso se controla por la membresía real del usuario en este canal; no necesitas seleccionar ni asignar clientes. No se crea nada en Zendesk.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Tipo de requerimiento</label>
    <select id="slack_space_type">
      <option value="evo" ${typeCode==='evo'?'selected':''}>EVO · Evolutivo</option>
      <option value="pry" ${typeCode==='pry'?'selected':''}>PRY · Proyecto</option>
      <option value="dt" ${typeCode==='dt'?'selected':''}>DT · Deuda técnica</option>
      <option value="plt" ${typeCode==='plt'?'selected':''}>PLT · Piloto</option>
      <option value="dm" ${typeCode==='dm'?'selected':''}>DM · Demo</option>
    </select>
    <label class="lb" style="margin-top:10px">Nombre del requerimiento</label><input id="slack_space_title" value="${esc(title)}" placeholder="Ej. Evaluación de flujo de atención">
    <div class="notice-manual-ai" style="margin-top:12px">La nomenclatura se genera automáticamente: <b>TIPO-SL-CLI-001</b>. Ejemplo: EVO-SL-ATL-001. La clave interna del canal se conserva para no romper el historial ni las relaciones existentes.</div>
    <div class="row sp" style="margin-top:14px"><span class="muted sm">Solo el administrador principal puede activar o desactivar tickets Slack.</span><button class="btn pri" data-act="slackChannelAssignSave" data-id="${esc(id)}">${approved ? 'Guardar cambios' : 'Activar ticket'}</button></div>`);
}

function slackClientCreateModal(channelId, draft = {}) {
  if (!isAdmin()) return toast('Solo la administradora principal puede crear clientes.', 'err');
  const id = String(channelId || '');
  const channel = (C.channels || []).find(c => String(c.id) === id);
  if (!channel) return toast('No se encontró el canal Slack. Actualiza los canales e inténtalo de nuevo.', 'err');
  UI.slackClientDraft = { id, client: String(draft.client || ''), title: String(draft.title || '') };
  openModal(`<div class="row sp"><div><h2>Crear cliente</h2><p class="muted sm">El nuevo cliente se guardará en PM Hub y se asignará al requerimiento #${esc(channel.name)}.</p></div><button class="btn" data-act="slackClientCreateCancel">Cerrar</button></div>
    <label class="lb">Nombre del cliente / cuenta</label>
    <input id="slack_new_client_name" value="${esc(draft.client || '')}" placeholder="Ej. Atlantic City" autocomplete="off" style="width:100%">
    <p class="muted xs" style="margin:6px 0 0">El nombre quedará disponible para asignaciones, filtros, seguimiento y reportes. No se creará ningún usuario ni cuenta de Slack.</p>
    <div class="row sp" style="margin-top:16px"><button class="btn" data-act="slackClientCreateCancel">Volver</button><button class="btn pri" data-act="slackClientCreateSave">Crear cliente y asignar</button></div>`);
}
function toggleSlackNoTicket(channelId, add = true, assignedClient = '', assignedTitle = '', assignedType = '') {
  const activeModule = moduleForRoute();
  if (!isAdmin()) return toast('Solo el administrador principal puede aprobar o retirar tickets solo Slack.', 'err');
  if (!canEditModule(activeModule)) return toast('No tienes permiso para administrar los canales de Slack.', 'err');
  const id = String(channelId || '');
  const channel = (C.channels || []).find(c => String(c.id) === id);
  if (!id || !channel) return toast('No se encontró el canal. Pulsa «Actualizar canales» y vuelve a intentarlo.', 'err');
  if (add && channel.is_member !== true) return toast('Invita primero al bot de PM Hub a este canal de Slack y luego pulsa «Actualizar canales».', 'err');
  if (add && (Object.values(S.tickets || {}).some(t => !isSlackOnlyRecord(t) && String(t.slackId || '') === id) || channel.linkedToZendesk)) {
    return toast('Este canal ya está vinculado a un ticket de Zendesk. No se puede activar como ticket solo Slack.', 'err');
  }
  S.slackSpaces = S.slackSpaces || {};
  let space = S.slackSpaces[id] || {};
  const manual = add ? manualOfChannel(channel) : null;   // «Contar horas sin acceso»: vale lo que se registró a mano
  if (manual) { assignedClient = assignedClient || manual.client; assignedTitle = assignedTitle || manual.subject; assignedType = assignedType || manual.type; }
  assignedType = slackTypeCode(assignedType || space.typeCode, '', channel).toLowerCase();
  if (add) {
    const client = String(assignedClient || (space.clients || [])[0] || channel.slackClient || channel.client || channel.name || '').trim();
    const title = String(assignedTitle || space.title || '').trim();
    space = { ...space, clients: client ? [client] : [], typeCode: assignedType, ...(title ? { title } : {}), assignedBy: meName(), updatedAt: Date.now(), active: true };
    S.slackSpaces[id] = space;
    const record = ensureSlackOnlyTicket(channel, client, title);
    if (record) {
      record.slackOnlyActive = true;
      record.client = client;
      record.slackTypeCode = assignedType;
      if (!record.ticketCode || !record.ticketCode.startsWith(`${String(assignedType).toUpperCase()}-SL-`)) record.ticketCode = nextSlackTicketCode(channel, client, assignedType);
      if (title) record.subject = title;
      auditTicket(record, 'Activó ticket solo Slack', `#${channel.name} · ${record.ticketCode}`);
    }
  }
  const current = new Set((S.slackNoTicket || []).map(String));
  if (add) current.add(id); else current.delete(id);
  S.slackNoTicket = [...current];
  if (!add) {
    space = { ...(S.slackSpaces[id] || {}), active: false, updatedAt: Date.now(), disabledBy: meName() };
    S.slackSpaces[id] = space;
    const record = S.tickets[slackOnlyRecordId(id)];
    if (record) {
      record.slackOnlyActive = false;
      auditTicket(record, 'Desactivó ticket solo Slack', `#${channel.name}`);
    }
  }
  const clientName = (space.clients || [])[0] || '';
  S.log = (S.log || []).concat({ id: uid(), tid: slackOnlyRecordId(id), at: Date.now(), by: meName(), client: clientName, txt: `${add ? 'Activó' : 'Desactivó'} el ticket solo Slack #${channel.name}` }).slice(-200);
  auditAdmin(add ? 'Activó ticket solo Slack' : 'Desactivó ticket solo Slack', `#${channel.name} · ${clientName}`);
  save(700, activeModule);
  if (add) {
    closeModal();
    openSlackOnlyWorkspace(slackOnlyRecordId(id));
  } else {
    UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.tab = 'channels';
    render();
    toast(`Ticket solo Slack #${channel.name} desactivado.`);
  }
}

function slackLinkTicketModal(channelId) {
  if (!isAdmin()) return toast('Solo el administrador puede vincular canales.', 'err');
  const c = C.channels.find(x=>x.id===channelId); if (!c) return;
  if (c.is_member === false) return toast('Invita primero al bot de PM Hub a este canal de Slack.', 'err');
  const list = Object.values(S.tickets).filter(t => !isSlackOnlyRecord(t)).sort((a,b)=>String(a.client||'').localeCompare(String(b.client||''),'es') || Number(b.id)-Number(a.id));
  openModal(`<div class="row sp"><h2>Vincular #${esc(c.name)}</h2><button class="btn" data-act="closeModal">Cerrar</button></div><p class="muted sm">El canal dejará de aparecer en «Slack sin ticket» y quedará asociado al requerimiento seleccionado.</p><label class="lb">Ticket Zendesk<select id="sl_ticket">${list.map(t=>`<option value="${esc(t.id)}">${esc(tRef(t))} · ${esc(t.client||'Sin cliente')} · ${esc(trunc(t.subject,70))}</option>`).join('')}</select></label><div class="row sp" style="margin-top:14px"><span class="muted sm">Se registrará quién realizó el vínculo.</span><button class="btn pri" data-act="slackLinkTicketSave" data-channel="${esc(channelId)}" ${list.length?'':'disabled'}>Vincular canal</button></div>`);
}

/* ================= GANTT + PLAN (dentro del ticket) ================= */
function ganttTab(t) {
  const items = ticketItems(t);
  const mode = t.ganttOrderMode || 'date';
  const template = S.planTemplate;
  return `<div class="row sp wrap" style="margin-bottom:10px"><div class="muted sm">${isSlackOnlyRecord(t) ? 'Las actividades y fechas de este requerimiento se gestionan en PM Hub y en el canal Slack asociado.' : 'Azul = hitos · Morado = entregables · Naranja = tareas. La <b>Z</b> indica que la fecha viene de Zendesk. Las actividades manuales se pueden editar en la tabla inferior.'}</div>
    <div class="row wrap"><label class="row sm">Orden <select data-ch="ganttMode" data-id="${esc(t.id)}" ${isAdmin() || canEditModule('gantt') || canEditModule('ticket') ? '' : 'disabled'}><option value="date" ${mode === 'date' ? 'selected' : ''}>Fecha de inicio</option><option value="manual" ${mode === 'manual' ? 'selected' : ''}>Orden manual</option></select></label><button class="btn sm" data-act="gz" data-n="-1" title="Alejar">−</button><span class="muted sm">Zoom</span><button class="btn sm" data-act="gz" data-n="1" title="Acercar">+</button>
    ${isAdmin() ? `<button class="btn sm" data-act="planTemplateApply" data-id="${esc(t.id)}" ${template ? '' : 'disabled'}>Aplicar plantilla</button><button class="btn sm" data-act="planTemplateEdit">${template ? 'Editar plantilla predeterminada' : 'Crear plantilla predeterminada'}</button>` : ''}</div></div>
    ${items.length ? ganttChart(items, t) : '<div class="empty" style="padding:30px">Este ticket aún no tiene actividades con fechas. Agrega actividades o aplica la plantilla predeterminada.</div>'}
    ${planSection(t)}`;
}
function ganttChart(items, ticket) {
  const td = isoDay(new Date()), LW = 280;
  let min = td, max = td;
  items.forEach(i => { if (i.start < min) min = i.start; if (i.end > max) max = i.end; });
  min = addDays(min, -3); max = addDays(max, 7);
  const total = dDiff(min, max) + 1;
  const px = Math.round(Math.max(4, Math.min(64, (820 / total) * UI.gz))), W = total * px;
  const months = [], wk = [];
  let firstMon = -1;
  for (let i = 0; i < total; i++) {
    const d = dIso(addDays(min, i)), key = d.getFullYear() + '-' + d.getMonth(), last = months[months.length - 1];
    if (last && last.key === key) last.n++; else months.push({ key, n: 1, label: d.toLocaleDateString('es-PE', { month: 'short', year: '2-digit' }) });
    if (d.getDay() === 1) { if (firstMon < 0) firstMon = i; wk.push(`<span style="left:${i * px}px">${d.getDate()}</span>`); }
  }
  const grid = `background-image:linear-gradient(to right,#e6e9ec 1px,transparent 1px);background-size:${7 * px}px 100%;background-position:${Math.max(0, firstMon) * px}px 0`;
  const row = i => {
    const l = dDiff(min, i.start) * px, w = (dDiff(i.start, i.end) + 1) * px, single = i.start === i.end, st = i.status || itemState(i);
    const cls = (i.done ? ' g-done' : '') + (st === 'Vencido' ? ' g-late' : '');
    const mark = single && i.kind !== 'tarea' ? `<span class="g-dia g-${i.kind}${cls}" style="left:${l + px / 2 - 7}px"></span>` : `<span class="g-bar g-${i.kind}${cls}" style="left:${l}px;width:${Math.max(w, 10)}px"></span>`;
    const rng = single ? fmtDue(i.start) : `${fmtDue(i.start)} → ${fmtDue(i.end)}`;
    const tx = `<span class="g-txt" style="left:${l + (single && i.kind !== 'tarea' ? px / 2 + 12 : Math.max(w, 10) + 6)}px">${esc(rng)}${i.who ? ' · ' + esc(i.who.split(' ')[0]) : ''}</span>`;
    const tip = `${i.title} · ${rng} · ${i.area || 'sin área'} · ${i.who || 'sin encargado'} · ${st}`;
    return `<div class="g-row"><div class="g-lbl" title="${esc(tip)}"><div class="g-t">${esc(trunc(i.title, 40))}${i.src === 'zendesk' ? '<span class="zb">Z</span>' : ''}</div><div class="g-s">${esc(i.area || 'Sin área')} · ${esc(i.who || 'sin encargado')}</div></div><div class="g-track" style="width:${W}px;${grid}">${mark}${tx}</div></div>`;
  };
  const manual = ticket && ticket.ganttOrderMode === 'manual';
  const body = [['hito', 'Hitos'], ['entregable', 'Entregables'], ['tarea', 'Tareas del equipo']].map(([k, label]) => {
    const list = items.filter(i => i.kind === k).sort((a, b) => manual ? ((a.order || 999999) - (b.order || 999999)) || a.start.localeCompare(b.start) : a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    return list.length ? `<div class="g-row g-grp"><div class="g-lbl"><b>${label}</b> <span class="muted sm">(${list.length})</span></div><div class="g-track" style="width:${W}px"></div></div>${list.map(row).join('')}` : '';
  }).join('');
  const todayX = LW + (dDiff(min, td) + 0.5) * px;
  return `<div class="gantt" data-today="${Math.round(todayX)}"><div class="g-body" style="width:${LW + W}px">
    <div class="g-head"><div class="g-row" style="min-height:0"><div class="g-lbl" style="height:38px"></div><div class="g-track" style="width:${W}px"><div class="g-mh">${months.map(x => `<div style="width:${x.n * px}px">${esc(x.label)}</div>`).join('')}</div><div class="g-wk">${wk.join('')}</div></div></div></div>
    ${body}<div class="g-today" style="left:${Math.round(todayX)}px" title="Hoy"></div></div></div>`;
}
function planSection(t) {
  const canEditPlan = isAdmin() || canEditModule('gantt') || canEditModule('ticket');
  const disabled = canEditPlan ? '' : 'disabled';
  const viewNotice = canEditPlan ? '' : '<div class="notice-manual-ai" style="margin-bottom:10px">Modo consulta: el Gantt está disponible para visualizar el plan, pero tu perfil no puede modificarlo.</div>';
  const mode = t.ganttOrderMode || 'date';
  const plan = ticketItems(t, true).map((x,i)=>({...x,_index:i})).sort((a,b)=>mode==='manual'?(Number(a.order||a._index+1)-Number(b.order||b._index+1)):String(a.start||'9999').localeCompare(String(b.start||'9999'))||String(a.end||'9999').localeCompare(String(b.end||'9999')));
  const statuses = ['Por iniciar','En curso','Esperando cliente','En espera','Bloqueado','En revisión','Completado','Vencido','Pasado','Hoy','Próximo'];
  const rows = plan.map((p,i)=>{
    const source = p.src==='plan'?'Manual':p.src==='zendesk'?'Zendesk · edición local':p.src==='paso'?'Seguimiento':p.src==='manual'?'Entrega manual':p.src;
    const status = p.status || (p.done?'Completado':p.start&&p.end?itemState(p):'Por iniciar');
    return `<tr class="${p.done?'done':''}">
      <td><input type="checkbox" data-ch="planDone" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" ${p.done?'checked':''}></td>
      <td><span class="pill p-grey">${esc(source)}</span></td>
      <td><select class="mini" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="kind"><option value="hito" ${p.kind==='hito'?'selected':''}>Hito</option><option value="entregable" ${p.kind==='entregable'?'selected':''}>Entregable</option><option value="tarea" ${p.kind==='tarea'?'selected':''}>Tarea</option></select></td>
      <td><input type="text" class="mini plan-title" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="title" value="${esc(p.title||'')}" required></td>
      <td><select class="mini" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="area">${areaOpts(p.area||'Proyectos')}</select></td>
      <td><input type="text" class="mini plan-owner" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="who" value="${esc(p.who||'Por asignar')}" placeholder="Responsable obligatorio" required></td>
      <td><input type="date" class="mini" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="start" value="${esc(p.start||'')}"></td>
      <td><input type="date" class="mini" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="end" value="${esc(p.end||'')}"></td>
      <td><select class="mini" data-ch="planField" ${disabled} data-id="${esc(t.id)}" data-gid="${esc(p.id)}" data-src="${esc(p.src)}" data-k="status">${statuses.map(v=>`<option ${status===v?'selected':''}>${v}</option>`).join('')}</select><div class="muted xs">${p.updatedBy?`Editado por ${esc(prettyUser(p.updatedBy))} · ${ago(p.updatedAt||0)}`:p.src==='zendesk'?'El cambio será solo en PM Hub':'Sin cambios registrados'}</div></td>
      <td class="noprint"><div class="row"><button class="ibtn" data-act="planMove" ${disabled} data-id="${esc(t.id)}" data-pid="${esc(p.id)}" data-src="${esc(p.src)}" data-dir="-1" title="Subir" ${i===0?'disabled':''}>↑</button><button class="ibtn" data-act="planMove" ${disabled} data-id="${esc(t.id)}" data-pid="${esc(p.id)}" data-src="${esc(p.src)}" data-dir="1" title="Bajar" ${i===plan.length-1?'disabled':''}>↓</button><button class="ibtn" data-act="delPlan" ${disabled} data-id="${esc(t.id)}" data-pid="${esc(p.id)}" data-src="${esc(p.src)}" title="Eliminar u ocultar">${ic('trash',14)}</button></div></td></tr>`;
  }).join('');
  const unscheduled = plan.filter(p=>!p.start||!p.end).length;
  return `${viewNotice}<div class="sec" style="margin-top:22px"><div class="row sp wrap"><h3>Plan del proyecto · ${plan.length} actividades</h3><span class="muted sm">${unscheduled?`${unscheduled} sin fecha definida`:'Todas con fecha'}</span></div>
    <div class="muted sm" style="margin-bottom:8px">Puedes editar todas las actividades del Gantt, incluidas las fechas que provienen de Zendesk. Los cambios de origen Zendesk se guardan como ajustes locales en PM Hub y no modifican Zendesk. El orden por fecha de inicio es automático; usa «Orden manual» para decidir qué actividad aparece primero.</div>
    ${plan.length?`<div class="table-scroll"><table class="tb gantt-plan-table"><thead><tr><th>Hecho</th><th>Origen</th><th>Tipo</th><th>Actividad</th><th>Área</th><th>Responsable *</th><th>Inicio</th><th>Fin</th><th>Estado</th><th class="noprint">Orden / acciones</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty">Aún no hay actividades en el Gantt.</div>'}
    <div class="addrowB"><select id="pl_kind" style="width:120px" ${disabled}><option value="tarea">Tarea</option><option value="hito">Hito</option><option value="entregable">Entregable</option></select><input type="text" id="pl_text" class="grow2" placeholder="Nombre de la actividad" required ${disabled}><select id="pl_area" style="width:150px" ${disabled}>${areaOpts('Proyectos')}</select><input type="text" id="pl_who" list="dl_who" placeholder="Responsable obligatorio" style="width:180px" required ${disabled}><label>Inicio<input type="date" id="pl_start" ${disabled}></label><label>Fin<input type="date" id="pl_end" ${disabled}></label><button class="btn pri" data-act="addPlan" data-id="${esc(t.id)}" ${disabled}>${ic('plus',14)} Agregar</button></div>${whoDatalist()}</div>`;
}
function planTemplateModal() {
  if (!isAdmin()) return toast('Solo el administrador puede modificar la plantilla predeterminada.', 'err');
  if (!S.planTemplate) S.planTemplate = defaultPlanTemplate();
  const tpl = S.planTemplate;
  const rows = (tpl.items || []).map((x, i) => `<tr><td class="num">${i + 1}</td><td><select class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="kind"><option value="hito" ${x.kind==='hito'?'selected':''}>Hito</option><option value="entregable" ${x.kind==='entregable'?'selected':''}>Entregable</option><option value="tarea" ${x.kind==='tarea'?'selected':''}>Tarea</option></select></td><td><input class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="text" value="${esc(x.text)}" required></td><td><input class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="area" value="${esc(x.area||'Proyectos')}"></td><td><input class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="who" value="${esc(x.who || '')}" placeholder="Responsable obligatorio" required></td><td><input type="date" class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="start" value="${esc(x.start || '')}"></td><td><input type="date" class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="end" value="${esc(x.end || '')}"></td><td><select class="mini" data-ch="planTemplateField" data-id="${esc(x.id)}" data-k="status">${['Por iniciar','En curso','Esperando cliente','En espera','Bloqueado','En revisión','Completado'].map(v => `<option ${String(x.status || 'Por iniciar') === v ? 'selected' : ''}>${v}</option>`).join('')}</select></td><td><div class="row"><button class="ibtn" data-act="planTemplateMove" data-id="${esc(x.id)}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="ibtn" data-act="planTemplateMove" data-id="${esc(x.id)}" data-dir="1" ${i === tpl.items.length - 1 ? 'disabled' : ''}>↓</button><button class="ibtn" data-act="planTemplateDeleteItem" data-id="${esc(x.id)}">${ic('trash', 13)}</button></div></td></tr>`).join('');
  openModal(`<div class="row sp"><div><h2>Plantilla predeterminada de Gantt</h2><p class="muted sm">La plantilla se comparte con el equipo. Las fechas solo están precargadas donde fueron indicadas; completa las demás al aplicarla.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Nombre de la plantilla<input id="pt_name" value="${esc(tpl.name || 'Proyecto estándar')}" maxlength="100"></label>
    <div class="table-scroll"><table class="tb gantt-plan-table"><thead><tr><th>#</th><th>Tipo</th><th>Actividad</th><th>Área</th><th>Responsable *</th><th>Inicio</th><th>Fin</th><th>Estado</th><th>Orden</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row wrap" style="margin-top:12px"><button class="btn" data-act="planTemplateAddItem">Agregar actividad</button><button class="btn danger" data-act="planTemplateDelete">Eliminar plantilla</button><span class="grow"></span><button class="btn pri" data-act="planTemplateSave">Guardar plantilla predeterminada</button></div>`);
}

/* ================= CALENDARIO (entregas, hitos y tareas) ================= */
function evChip(e) {
  const t = e.t, who = e.who ? `[${e.who.split(' ')[0]}] ` : '';
  const txt = `${esc(tRef(t))} ${e.kind === 'entrega' ? 'Entrega' : who + trunc(e.label, 28)}`;
  const st = e.kind === 'entrega' ? `background:var(--${kindOf(t)})` : `border-left:3px solid var(--${kindOf(t)})`;
  return `<a href="#" class="ev ev-${e.kind}" style="${st}" data-act="openTicket" data-id="${t.id}" title="${esc(`${esc(tRef(t))} ${t.client ? t.client + ' · ' : ''}${t.subject} — ${e.label}${e.area ? ' · ' + e.area : ''}${e.who ? ' · ' + e.who : ''}`)}">${esc(txt)}</a>`;
}
function calView() {
  const f = UI.cal, first = new Date(f.y, f.m, 1), off = (first.getDay() + 6) % 7, nd = new Date(f.y, f.m + 1, 0).getDate();
  const ev = calEvents(f), by = {}; ev.forEach(e => (by[e.date] = by[e.date] || []).push(e));
  const td = isoDay(new Date()), total = Math.ceil((off + nd) / 7) * 7;
  let cells = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="ch">${d}</div>`).join('');
  for (let i = 0; i < total; i++) {
    const d = i - off + 1;
    if (d < 1 || d > nd) { cells += '<div class="cc out"></div>'; continue; }
    const iso = `${f.y}-${pad(f.m + 1)}-${pad(d)}`, list = (by[iso] || []).sort((a, b) => KORD[a.kind] - KORD[b.kind]);
    cells += `<div class="cc ${iso === td ? 'today' : ''}"><div class="cd">${d}</div>${list.slice(0, 3).map(evChip).join('')}${list.length > 3 ? `<button class="more" data-act="calDay" data-d="${iso}">+${list.length - 3} más</button>` : ''}</div>`;
  }
  const missTypes = calMissTypes(), miss = missingDelivery(missTypes);
  const entregas = ev.filter(e => e.kind === 'entrega').sort((a, b) => a.date.localeCompare(b.date));
  const chips = ['pry', 'evo', 'dt'].map(k => `<button class="chip ${f.types.includes(k) ? 'on' : ''}" data-act="calType" data-t="${k}">${TYPES[k]}</button>`).join('');
  const title = first.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
  const sel = (k, opts, ph) => `<select data-ch="calSel" data-k="${k}"><option value="">${ph}</option>${opts.map(o => `<option ${f[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const prox = entregas.filter(e => daysTo(e.date) >= -30).slice(0, 14).map(e => {
    const n = daysTo(e.date), late = n < 0;
    return `<tr class="click" data-act="openTicket" data-id="${e.t.id}"><td class="num" style="white-space:nowrap"><b>${fmtDue(e.date)}</b></td><td><span class="pill ${late ? 'p-red' : n <= 7 ? 'p-cliente' : 'p-grey'}">${late ? `atrasado ${-n} d` : n === 0 ? 'hoy' : `en ${n} d`}</span></td><td>${tagOf(e.t)} <b>${esc(tRef(e.t))}</b></td><td>${esc(e.t.client || '—')}</td><td>${esc(trunc(tplVars(e.t).asunto, 60))}</td></tr>`;
  }).join('');
  const lim = addDays(td, 30);
  const acts = ev.filter(e => ['tarea', 'hito', 'entregable'].includes(e.kind) && e.date >= td && e.date <= lim).sort((a, b) => a.date.localeCompare(b.date) || KORD[a.kind] - KORD[b.kind]);
  const load = {}; acts.filter(e => e.kind === 'tarea').forEach(e => { const k = e.who || ''; load[k] = (load[k] || 0) + 1; });
  const loadChips = Object.entries(load).sort((a, b) => b[1] - a[1]).map(([k, n]) => k ? `<button class="chip ${f.who === k ? 'on' : ''}" data-act="calWho" data-w="${esc(k)}">${esc(k)} (${n})</button>` : `<span class="muted sm">Sin encargado (${n})</span>`).join(' ');
  const arows = acts.slice(0, 30).map(e => { const n = daysTo(e.date); return `<tr class="click" data-act="openTicket" data-id="${e.t.id}"><td class="num" style="white-space:nowrap"><b>${fmtDue(e.date)}</b></td><td><span class="pill ${n === 0 ? 'p-cliente' : 'p-grey'}">${n === 0 ? 'hoy' : `en ${n} d`}</span></td><td>${tagOf(e.t)} <b>${esc(tRef(e.t))}</b> <span class="muted sm">${esc(trunc(e.t.client || '', 16))}</span></td><td>${esc(trunc(e.label, 70))}</td><td>${esc(e.area || '—')}</td><td>${esc(e.who || '—')}</td><td class="muted sm">${KIND_LABEL[e.kind]}</td></tr>`; }).join('');
  const mrows = miss.slice(0, 60).map(t => `<tr><td style="white-space:nowrap">${tagOf(t)} <a href="#" data-act="openTicket" data-id="${t.id}"><b>${esc(tRef(t))}</b></a></td><td>${esc(t.client || '—')}</td><td>${esc(trunc(tplVars(t).asunto, 50))}</td><td>${t.dateAsked ? `<span class="pill p-cliente">pedida ${ago(t.dateAsked)}</span>` : `<button class="btn sm" data-act="markAsked" data-id="${t.id}">Marcar pedida</button>`}</td><td style="width:140px"><input type="date" data-ch="delivery" data-id="${t.id}" title="Fecha de cierre"></td></tr>`).join('');
  return `<div class="page" style="max-width:1400px"><div style="margin-bottom:12px"><h1>Calendario</h1><div class="muted">Entregas, hitos y tareas de todos los tickets, con su área y encargado. Las fechas salen de Zendesk, del plan de cada ticket y de los pasos de Seguimiento.</div></div>
    <div class="fbar" style="margin-bottom:12px"><button class="btn" data-act="calNav" data-n="-1">‹</button><b style="min-width:150px;text-align:center">${esc(cap(title))}</b><button class="btn" data-act="calNav" data-n="1">›</button><button class="btn" data-act="calNav" data-n="0">Hoy</button><span class="muted">|</span>${chips}
      ${sel('area', allAreas(), 'Todas las áreas')}${sel('who', allWho(), 'Todos los encargados')}<span class="muted">|</span>
      <label class="row sm"><input type="checkbox" data-ch="calOpt" data-k="hitos" ${f.hitos ? 'checked' : ''}> Hitos y entregables</label><label class="row sm"><input type="checkbox" data-ch="calOpt" data-k="tareas" ${f.tareas ? 'checked' : ''}> Tareas</label><label class="row sm"><input type="checkbox" data-ch="calOpt" data-k="rem" ${f.rem ? 'checked' : ''}> Recordatorios</label></div>
    <div class="cal">${cells}</div>
    <div class="legend muted sm"><span class="ev ev-entrega" style="background:var(--pry)">Entrega</span> <span class="ev ev-entregable">Entregable</span> <span class="ev ev-hito">Hito</span> <span class="ev ev-tarea">Tarea (área · encargado)</span> <span class="ev ev-rem">Recordatorio</span></div>
    <div class="card" style="margin-bottom:16px"><div class="row sp" style="margin-bottom:8px;flex-wrap:wrap"><h3>Actividades de los próximos 30 días (${acts.length})</h3><div class="row wrap">${loadChips}${f.who || f.area ? '<button class="btn sm" data-act="calClear">Quitar filtros</button>' : ''}</div></div>
      ${acts.length ? `<table class="tb"><thead><tr><th>Fecha</th><th></th><th>Ticket</th><th>Actividad</th><th>Área</th><th>Encargado</th><th>Tipo</th></tr></thead><tbody>${arows}</tbody></table>${acts.length > 30 ? `<div class="muted sm" style="margin-top:6px">Se muestran 30 de ${acts.length}.</div>` : ''}` : '<div class="muted">No hay actividades con estos filtros. Agrégalas en la pestaña Gantt de cada ticket.</div>'}</div>
    <div class="calgrid"><div class="card"><h3 style="margin-bottom:8px">Próximas entregas</h3>${prox ? `<table class="tb"><tbody>${prox}</tbody></table>` : '<div class="muted">No hay entregas con fecha para estos filtros.</div>'}</div>
    <div class="card"><div class="row sp" style="margin-bottom:8px"><h3>${f.types.length ? '' : 'Proyectos '}sin fecha de cierre (${miss.length})</h3>${miss.length ? `<div class="row"><button class="btn sm pri" data-act="copyAskDate">${ic('copy', 13)} Copiar mensaje para ${esc((S.settings.dateOwner || '').split(' ')[0])}</button><button class="btn sm" data-act="markAskedAll">Marcar todas pedidas</button></div>` : ''}</div>
      ${miss.length ? `<table class="tb"><tbody>${mrows}</tbody></table>${miss.length > 60 ? `<div class="muted sm" style="margin-top:6px">Se muestran 60 de ${miss.length}.</div>` : ''}` : '<div class="muted">Todos tienen fecha de cierre.</div>'}
      <div class="muted sm" style="margin-top:8px">Si la escribes aquí se guarda solo en esta web. Para que quede en Zendesk, complétala allí y se actualizará sola.</div></div></div></div>`;
}

/* ================= DASHBOARDS: vistas editables ================= */
const KPIS = [['total', 'Tickets'], ['espCliente', 'Esperando cliente'], ['atencion', 'Requieren atención'], ['entr7', 'Entregas en ≤ 7 días'], ['entrLate', 'Entregas atrasadas'], ['sinFecha', 'Sin fecha de cierre'], ['hitos14', 'Hitos y entregables en ≤ 14 días'], ['tareasLate', 'Tareas vencidas'], ['faltan', 'Con datos por completar']];
const DEF_KPIS = ['total', 'atencion', 'entr7', 'entrLate', 'sinFecha', 'tareasLate'];
const DEF_VIEW = () => ({ level: 'proyecto', cols: {}, kpis: DEF_KPIS.slice(), hidePast: true });
function viewOf(d) {
  const v = d ? (d.view = d.view || DEF_VIEW()) : (S.viewAll = S.viewAll || DEF_VIEW());
  v.cols = v.cols || {}; v.kpis = v.kpis || DEF_KPIS.slice();
  if (!v.techMig) { v.techMig = 1; const c = v.cols.proyecto; if (Array.isArray(c) && !c.includes('tech')) { const i = c.indexOf('encargados'); c.splice(i >= 0 ? i + 1 : c.length, 0, 'tech'); } }   // columna nueva en vistas ya guardadas
  return v;
}
const curDash = () => UI.route.id === 'all' ? null : findDash(UI.route.id);
const curView = () => viewOf(curDash());
const LEVELS = [['proyecto', 'Todo el proyecto'], ['hitos', 'Hitos'], ['entregables', 'Entregables'], ['tareas', 'Tareas del equipo']];
const LEVEL_KIND = { hitos: 'hito', entregables: 'entregable', tareas: 'tarea' };
function itemProg(t, kind) {
  const its = ticketItems(t).filter(i => i.kind === kind); if (!its.length) return '<span class="muted">—</span>';
  return `${its.filter(i => ['Hecho', 'Pasado'].includes(itemState(i))).length}/${its.length}`;
}
function taskProg(t) {
  const its = ticketItems(t).filter(i => i.kind === 'tarea' && !i.done); if (!its.length) return '<span class="muted">—</span>';
  const late = its.filter(i => itemState(i) === 'Vencido').length;
  return `${its.length}${late ? ` <span style="color:var(--red);font-weight:600">(${late} venc.)</span>` : ''}`;
}
const PCOLS = [
  ['tipo', 'Tipo', t => tagOf(t)],
  ['num', '#', t => `<b>${esc(tRef(t))}</b>`, 'num'],
  ['asunto', 'Asunto', t => esc(t.subject), '', 'max-width:340px'],
  ['cliente', 'Cliente', t => esc(t.client || '—')],
  ['zd', 'Zendesk', t => stDot(t.zdStatus) + esc(t.zdStatus)],
  ['estado', 'Estado interno', t => { const st = statusOf(t); return `<span class="pill ${st === 'Esperando cliente' ? 'p-cliente' : st === 'Cerrado' ? 'p-grey' : 'p-inference'}">${esc(st)}</span>`; }],
  ['rep', 'Estado del reporte', t => `<span class="st-dot" style="background:${repColor(repEstado(t))}"></span>${esc(repEstado(t))}`],
  ['siguiente', 'Siguiente paso', t => { const ns = nextStep(t); return ns ? editBtn(t.id, ns.id, esc(trunc(ns.text, 90)), 'Modificar el siguiente paso') : editBtn(t.id, 'new', '<span class="muted">agregar</span>', 'Agregar siguiente paso'); }, '', 'max-width:300px'],
  ['resp', 'Resp.', t => { const ns = nextStep(t); return ns ? ownP(ns.owner) : ''; }],
  ['vence', 'Vence', t => { const ns = nextStep(t); return ns ? editBtn(t.id, ns.id, ns.due ? fmtDue(ns.due) : '<span class="muted">sin fecha</span>', 'Cambiar la fecha') : ''; }, 'num'],
  ['entrega', 'Entrega', t => editBtn(t.id, 'close', entregaCell(t), 'Cambiar la fecha de cierre'), 'num'],
  ['hitos', 'Hitos', t => itemProg(t, 'hito'), 'num'],
  ['entregables', 'Entregables', t => itemProg(t, 'entregable'), 'num'],
  ['tareas', 'Tareas abiertas', taskProg, 'num'],
  ['situacion', 'Situación', t => { const sm = sumOf(t); return sm.text ? `<span title="${esc(sm.text)}">${esc(trunc(sm.text, 130))}</span>${sm.src === 'manual' ? ' <span class="muted sm" title="Escrito a mano">✍</span>' : (aiFresh(t) ? '' : ' <span class="muted sm" title="Hay novedades sin analizar">·</span>')}` : `<span class="muted">${UI.busy['ai' + t.id] ? 'analizando…' : 'sin análisis'}</span>`; }, '', 'max-width:320px'],
  ['encargados', 'Encargados', t => respHTML(t), '', 'max-width:200px'],
  ['tech', 'Responsable técnico', t => techCell(t), '', 'max-width:210px'],
  ['faltan', 'Faltan', t => gapChips(t), '', 'max-width:260px'],
  ['slack', 'Slack', t => t.slackId ? `<span class="muted" title="${esc(t.slackName)}">${ic('hash', 14)}</span>` : '<span class="muted" title="Sin canal vinculado">—</span>'],
  ['flags', 'Alertas', flagsHTML],
  ['act', 'Actividad', t => `<span class="muted sm">${ago(lastActivity(t))}</span>`],
];
const PCOLS_DEF = ['tipo', 'num', 'asunto', 'cliente', 'estado', 'situacion', 'siguiente', 'encargados', 'tech', 'vence', 'entrega', 'faltan', 'flags'];
const diasTxt = i => { const n = daysTo(i.end); return n < 0 ? `hace ${-n} d` : n === 0 ? 'hoy' : `en ${n} d`; };
const ICOLS = [
  ['tipo', 'Tipo', i => tagOf(i.t)],
  ['num', '#', i => `<b>${esc(tRef(i.t))}</b>`, 'num'],
  ['asunto', 'Ticket', i => esc(trunc(tplVars(i.t).asunto, 60))],
  ['cliente', 'Cliente', i => esc(i.t.client || '—')],
  ['item', 'Ítem', i => `${esc(i.title)}${i.main ? ' <span class="pill p-grey">entrega final</span>' : ''}`],
  ['inicio', 'Inicio', i => fmtDue(i.start), 'num'],
  ['fin', 'Fin', i => editBtn(i.t.id, i.id, fmtDue(i.end), 'Cambiar la fecha'), 'num'],
  ['dias', 'Faltan', i => diasTxt(i), 'num'],
  ['estado', 'Estado', i => statePill(itemState(i))],
  ['area', 'Área', i => esc(i.area || '—')],
  ['who', 'Encargado', i => esc(i.who || '—')],
  ['fuente', 'Fuente', i => ({ zendesk: 'Zendesk', manual: 'Manual', plan: 'Plan', paso: 'Seguimiento' })[i.src]],
];
const colsOf = v => v.cols[v.level] || (v.level === 'proyecto' ? PCOLS_DEF : ICOLS.map(c => c[0]));
function kpiVal(k, l, its) {
  switch (k) {
    case 'total': return [l.length, 0];
    case 'espCliente': return [l.filter(t => statusOf(t) === 'Esperando cliente').length, 0];
    case 'atencion': { const n = l.filter(needsAttention).length; return [n, n]; }
    case 'entr7': return [l.filter(t => { const d = deliveryOf(t), n = d && daysTo(d.date); return d && n >= 0 && n <= 7; }).length, 0];
    case 'entrLate': { const n = l.filter(t => { const d = deliveryOf(t); return d && daysTo(d.date) < 0; }).length; return [n, n]; }
    case 'sinFecha': return [l.filter(t => !deliveryOf(t)).length, 0];
    case 'hitos14': return [its.filter(i => (i.kind === 'hito' || i.kind === 'entregable') && daysTo(i.end) >= 0 && daysTo(i.start) <= 14).length, 0];
    case 'faltan': { const n = l.filter(t => allGaps(t).length).length; return [n, 0]; }
    case 'tareasLate': { const n = its.filter(i => i.kind === 'tarea' && itemState(i) === 'Vencido').length; return [n, n]; }
  }
  return [0, 0];
}
function dashView() {
  const id = UI.route.id, d = id === 'all' ? null : findDash(id), f = d ? d.filters : UI.fAll, v = viewOf(d);
  const list = filterTickets(f, true), its = list.flatMap(t => ticketItems(t));
  const clients = [...new Set(Object.values(S.tickets).map(t => t.client).filter(Boolean))].sort();
  const tree = `<aside class="tree"><h3><span>Vistas guardadas</span><button class="ibtn" data-act="newFolder" title="Nueva carpeta">${ic('plus', 15)}</button></h3>
    <div class="tn ${id === 'all' ? 'on' : ''}" data-act="selectDash" data-id="all">${ic('layout', 15)}<span>Todos los tickets</span><span class="c">${Object.values(S.tickets).filter(showTicket).length}</span></div>
    ${S.folders.map(fo => `<div class="tn f" data-act="toggleFolder" data-id="${fo.id}"><span class="chev ${fo.open ? '' : 'closed'}">${ic('chev', 14)}</span>${ic('folder', 15)}<span>${esc(fo.name)}</span><span class="acts">
        <button class="ibtn" data-act="newDash" data-id="${fo.id}" title="Nueva vista">${ic('plus', 14)}</button><button class="ibtn" data-act="renFolder" data-id="${fo.id}" title="Renombrar">${ic('edit', 14)}</button><button class="ibtn" data-act="delFolder" data-id="${fo.id}" title="Eliminar">${ic('trash', 14)}</button></span></div>
      ${fo.open ? fo.dashboards.map(da => `<div class="tn d ${id === da.id ? 'on' : ''}" data-act="selectDash" data-id="${da.id}"><span>${esc(da.name)}</span><span class="c">${filterTickets(da.filters, true).length}</span><span class="acts"><button class="ibtn" data-act="renDash" data-id="${da.id}" title="Renombrar">${ic('edit', 14)}</button><button class="ibtn" data-act="delDash" data-id="${da.id}" title="Eliminar">${ic('trash', 14)}</button></span></div>`).join('') : ''}`).join('')}
    </aside>`;
  const chips = ['pry', 'evo', 'dt', 'sop', 'plt', 'dm', 'otro'].filter(k => ['pry', 'evo', 'dt'].includes(k) || (f.types || []).includes(k) || Object.values(S.tickets).some(t => kindOf(t) === k)).map(k => `<button class="chip ${(f.types || []).includes(k) ? 'on' : ''}" data-act="dfType" data-t="${k}">${TYPES[k]}</button>`).join('');
  const sel = (k, opts, ph) => `<select data-ch="dfilter" data-k="${k}"><option value="">${ph}</option>${opts.map(o => `<option value="${esc(o[0])}" ${f[k] === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  const itemLevel = v.level !== 'proyecto';
  const extraF = ['owner', 'tech', 'zd', 'agent', 'chan'].concat(itemLevel ? ['area', 'who'] : []), nExtra = extraF.filter(k => f[k]).length, showExtra = UI.moreFilters || nExtra > 0;
  const bar = `<div class="fbar"><input type="text" class="f-q" data-ch="dfilter" data-k="q" placeholder="Buscar por número, asunto o cliente" value="${esc(f.q || '')}">${sel('client', clients.map(c => [c, c]), 'Todos los clientes')}${sel('status', ticketStatusOptions().filter(x => !(S.settings.purgeClosed && x === 'Cerrado')).map(s => [s, s]), 'Todos los estados')}${sel('slack', [['linked', 'Zendesk con Slack'], ['unlinked', 'Zendesk sin Slack'], ['only', 'Solo Slack']], 'Con y sin Slack')}
    <label class="row sm"><input type="checkbox" data-ch="dfilter" data-k="attention" ${f.attention ? 'checked' : ''}> Requieren atención</label>
    <button class="btn sm" data-act="moreFilters" aria-expanded="${showExtra}">${ic('sliders', 13)} ${showExtra ? 'Menos filtros' : 'Más filtros'}${nExtra ? ` (${nExtra})` : ''}</button>${filtersActive(f) ? `<button class="btn sm" data-act="dfClear">${ic('x', 12)} Limpiar</button>` : ''}</div>
    ${showExtra ? `<div class="fbar f-extra">${sel('owner', [['cliente', 'Le toca al cliente'], ['inference', 'Le toca a Inference']], '¿A quién le toca?')}${sel('agent', agentsList(), 'Agente')}${sel('tech', allTechNames().map(x => [x, x]), 'Responsable técnico')}${sel('zd', [['new', 'Nuevo'], ['open', 'Abierto'], ['pending', 'Pendiente'], ['hold', 'En espera']], 'Estado en Zendesk')}${sel('chan', [['open', 'Con canal abierto'], ['none', 'Sin canal']], 'Canal de Slack')}${itemLevel ? sel('area', allAreas().map(a => [a, a]), 'Área') + sel('who', allWho().map(a => [a, a]), 'Encargado') : ''}</div>` : ''}`;
  const levelBar = `<div class="fbar f-level"><span class="muted sm">Ver:</span>${LEVELS.map(l => `<button class="chip ${v.level === l[0] ? 'on' : ''}" data-act="viewLevel" data-l="${l[0]}">${l[1]}</button>`).join('')}<span class="muted sm f-sep">Tipo:</span>${chips}<button class="btn sm" data-act="viewEdit">${ic('edit', 13)} Elegir columnas</button></div>`;
  let table, count;
  if (!itemLevel) {
    const cols = PCOLS.filter(c => colsOf(v).includes(c[0]));
    count = `${list.length} ticket(s)`;
    table = list.length ? `<table class="tb"><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${list.map(t => `<tr class="click" data-act="openTicket" data-id="${t.id}">${cols.map(c => `<td class="${c[3] || ''}" ${c[4] ? `style="${c[4]}"` : ''}>${c[2](t)}</td>`).join('')}</tr>`).join('')}</tbody></table>` :
      `<div class="empty">${Object.keys(S.tickets).length ? 'Ningún ticket coincide con este dashboard.' : 'Aún no hay tickets. Pulsa «Actualizar» para traerlos de Zendesk.'}</div>`;
  } else {
    let rows = its.filter(i => i.kind === LEVEL_KIND[v.level]);
    if (f.area) rows = rows.filter(i => i.area === f.area);
    if (f.who) rows = rows.filter(i => i.who === f.who);
    if (v.hidePast) rows = rows.filter(i => !['Hecho', 'Pasado'].includes(itemState(i)));
    rows.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    const cols = ICOLS.filter(c => colsOf(v).includes(c[0]));
    count = `${rows.length} ${LEVELS.find(l => l[0] === v.level)[1].toLowerCase()} · ${list.length} ticket(s)`;
    table = rows.length ? `<table class="tb"><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${rows.map(i => `<tr class="click" data-act="openTicket" data-id="${i.t.id}">${cols.map(c => `<td class="${c[3] || ''}">${c[2](i)}</td>`).join('')}</tr>`).join('')}</tbody></table>` :
      `<div class="empty">No hay ${LEVELS.find(l => l[0] === v.level)[1].toLowerCase()} con estos filtros.${v.hidePast ? ' Se ocultan los que ya pasaron (se cambia en «Editar vista»).' : ''}</div>`;
  }
  const kp = v.kpis.map(k => { const [n, bad] = kpiVal(k, list, its), lb = (KPIS.find(x => x[0] === k) || [0, k])[1]; return `<div class="kpi ${bad ? 'bad' : ''}"><b>${n}</b><span>${esc(lb)}</span></div>`; }).join('');
  return `<div class="split">${tree}<section class="content"><div class="dhead"><h2>${d ? esc(d.name) : 'Todos los tickets'} <span class="muted" style="font-weight:400;font-size:13px">· ${count}</span></h2>${levelBar}${bar}</div>
    ${aiStrip(list)}${kp ? `<div class="kpis">${kp}</div>` : ''}${table}</section></div>`;
}
function viewEditor() {
  const d = curDash(), v = viewOf(d), defs = v.level === 'proyecto' ? PCOLS : ICOLS, cur = colsOf(v);
  openModal(`<div class="row sp"><h2>Editar vista${d ? ' · ' + esc(d.name) : ' · Todos los tickets'}</h2><button class="btn pri" data-act="closeModal">Listo</button></div>
    <label class="lb">Qué quieres ver</label>
    <div class="row wrap" style="gap:16px">${LEVELS.map(l => `<label class="row"><input type="radio" name="vlevel" data-ch="viewLevel" value="${l[0]}" ${v.level === l[0] ? 'checked' : ''}> ${l[1]}</label>`).join('')}</div>
    <div class="muted sm" style="margin-top:4px">Todo el proyecto = una fila por ticket. Hitos, entregables y tareas = una fila por cada uno, con su fecha, área y encargado.</div>
    <label class="lb">Columnas</label><div class="vgrid">${defs.map(c => `<label class="row"><input type="checkbox" data-ch="viewCol" data-k="${c[0]}" ${cur.includes(c[0]) ? 'checked' : ''}> ${c[1]}</label>`).join('')}</div>
    <label class="lb">Indicadores sobre la tabla</label><div class="vgrid">${KPIS.map(k => `<label class="row"><input type="checkbox" data-ch="viewKpi" data-k="${k[0]}" ${v.kpis.includes(k[0]) ? 'checked' : ''}> ${k[1]}</label>`).join('')}</div>
    ${v.level !== 'proyecto' ? `<label class="row" style="margin-top:14px"><input type="checkbox" data-ch="viewHide" ${v.hidePast ? 'checked' : ''}> Ocultar los que ya pasaron o están hechos</label>` : ''}
    <div class="muted sm" style="margin-top:12px">Los cambios se aplican al momento y se guardan en este dashboard.</div>`);
}

/* =====================================================================
   v1.6 — roles, datos compartidos entre usuarios y seguimiento automático con IA
   ===================================================================== */
const hid = s => { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

/* ---------- roles y permisos por módulo ---------- */
const ROLE_LABEL = { admin: 'Administrador', editor: 'Editor', lector: 'Solo lectura' };
const PM_MODULES = [
  { id: 'dash', label: 'Proyectos y tickets', group: 'Gestión' },
  { id: 'status', label: 'Horas por cliente', group: 'Gestión' },
  { id: 'clientStatus', label: 'Portal del cliente', group: 'Gestión' },
  { id: 'slack', label: 'Actividad Slack en tickets', group: 'Colaboración' },
  { id: 'cal', label: 'Calendario', group: 'Planificación' },
  { id: 'owed', label: 'Por resolver', group: 'Seguimiento' },
  { id: 'pending', label: 'Pendientes', group: 'Seguimiento' },
  { id: 'daily', label: 'Resumen del día', group: 'Seguimiento' },
  { id: 'ticket', label: 'Detalle de tickets', group: 'Seguimiento' },
  { id: 'inbox', label: 'Mesa de ayuda', group: 'Seguimiento' },
  { id: 'gantt', label: 'Gantt general', group: 'Planificación' },
  { id: 'ganttUser', label: 'Gantt por usuario', group: 'Planificación' },
  { id: 'kpis', label: 'KPIs e indicadores', group: 'Dirección' },
  { id: 'intake', label: 'Evaluación de requerimientos', group: 'Dirección' },
  { id: 'meetings', label: 'Reuniones de clientes', group: 'Colaboración' },
  { id: 'templates', label: 'Plantillas', group: 'Recursos' },
  { id: 'archive', label: 'Archivo', group: 'Recursos' },
  { id: 'settings', label: 'Ajustes', group: 'Administración' },
  { id: 'team', label: 'Equipo y accesos', group: 'Administración' },
];
const MODULE_IDS = PM_MODULES.map(x => x.id);
const AI_MODULES = ['dash', 'status', 'owed', 'pending', 'daily', 'ticket', 'templates', 'intake', 'meetings'];
const role = () => (session() || {}).role || 'editor';
const meName = () => (session() || {}).user || '';
const inits = n => String(n || '?').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('') || '?';
const prettyUser = u => String(u || '').replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const roleName = () => (session() || {}).roleName || ROLE_LABEL[role()] || 'Usuario';
const isOwner = () => !!(C.identityVerified && C.me && C.me.user === meName() && C.me.owner === true);
const isAdmin = () => isOwner();
const moduleLabel = id => id === 'myTickets' ? 'Mis tickets' : ((PM_MODULES.find(x => x.id === id) || {}).label || id);
function moduleForRoute(v = UI.route.v) {
  if (v === 'home') return 'home';
  if (v === 'slackSearch') return isAdmin() ? 'slackSearch' : 'myTickets';
  if (v === 'slack') return isAdmin() ? 'slack' : 'myTickets';
  // La ruta Gantt de un colaborador siempre es su vista personal, nunca el Gantt global.
  if (v === 'gantt' && !isAdmin() && canViewModule('ganttUser')) return 'ganttUser';
  if (v === 'ticket') return (!isAdmin() && !canViewModule('ticket')) ? 'myTickets' : 'ticket';
  if (v === 'portfolio') return 'status'; // Vista consolidada: reutiliza los permisos y el alcance de Horas por cliente.
  if (v === 'tickets') return isAdmin() ? 'ticket' : 'myTickets';
  if (v === 'myTickets') return 'myTickets';
  if (['teamActivity','teamAudit'].includes(v)) return 'team';
  return (v === 'ticket' || v === 'tickets') ? 'ticket' : (MODULE_IDS.includes(v) ? v : 'dash');
}
const ticketAllowedBySlack = id =>
  [C.allowedTicketIds, C.zendeskTicketIds].some(list => Array.isArray(list) && list.map(String).includes(String(id)));
const allowedSlackChannelForMe = channelId => !isAdmin() && Array.isArray(C.allowedSlackChannelIds) && C.allowedSlackChannelIds.map(String).includes(String(channelId || ''));
const hasAclId = (list, id) => Array.isArray(list) && list.map(String).includes(String(id || ''));
function allowedByAnyTicketSource(id, ticket, stateIds = C.allowedTicketIds, zendeskIds = C.zendeskTicketIds, slackIds = C.allowedSlackChannelIds) {
  if (hasAclId(stateIds, id) || hasAclId(zendeskIds, id)) return true;
  const channelId = String((ticket && ticket.slackId) || (String(id || '').startsWith('slack:') ? String(id).slice(6) : ''));
  return !!(isSlackOnlyRecord(ticket) && channelId && hasAclId(slackIds, channelId));
}
const canOpenTicket = id => {
  if (isAdmin() || ticketAllowedBySlack(id)) return true;
  const t = S.tickets[String(id)];
  return !!(isSlackOnlyRecord(t) && allowedSlackChannelForMe(t.slackId));
};
function routeForModule(id) { return id === 'ticket' ? (isAdmin() ? 'tickets' : 'myTickets') : id; }
function makePermissions(viewIds = MODULE_IDS, editIds = [], aiIds = []) {
  const modules = {};
  MODULE_IDS.forEach(id => modules[id] = { view: viewIds.includes(id), edit: editIds.includes(id) });
  return { modules, ai: { enabled: aiIds.length > 0, modules: aiIds.slice() } };
}
function legacyPermissions(baseRole, ai = true) {
  const view = MODULE_IDS.slice();
  const edit = baseRole === 'admin' || baseRole === 'editor' ? MODULE_IDS.slice() : [];
  const aiIds = baseRole === 'admin' || (baseRole === 'editor' && ai) ? AI_MODULES.slice() : [];
  return makePermissions(view, edit, aiIds);
}
function currentPermissions() {
  const s = session() || {};
  return s.permissions && s.permissions.modules ? s.permissions : makePermissions([], [], []);
}
function canViewModule(id) {
  if (isAdmin()) return true;
  if (id === 'home') return !!session() && session().profile !== 'client';
  if (id === 'slackSearch') return false; // La búsqueda global de canales es exclusiva del administrador.
  if (id === 'myTickets') { const s = session(); return !!s && s.profile !== 'client'; }
  if (['intake','settings','team'].includes(id)) return false;
  const p = currentPermissions();
  if (id === 'ganttUser' && (!p.modules || !p.modules.ganttUser)) return !!(p.modules && p.modules.gantt && p.modules.gantt.view);
  return !!(p.modules && p.modules[id] && p.modules[id].view);
}
function canEditModule(id) {
  if (isAdmin()) return true;
  if (id === 'ganttUser') return false;
  if (role() === 'lector') return false;
  const p = currentPermissions();
  if (id === 'ganttUser' && (!p.modules || !p.modules.ganttUser)) return false;
  return !!(p.modules && p.modules[id] && p.modules[id].view && p.modules[id].edit);
}
const canEdit = () => canEditModule(moduleForRoute());
function canAI(id = moduleForRoute()) { return isOwner(); }
function canAssignTech() { const s = session() || {}; return isAdmin() || s.profile === 'dev'; }
function hasAnyAI() { return isOwner(); }
const cmp = x => norm(x).replace(/[^a-z0-9]/g, '');
const myClients = () => {
  if (isAdmin()) return '*';
  const c = C.me && C.me.clients !== undefined ? C.me.clients : (session() || {}).clients;
  return Array.isArray(c) ? c : [];
};
const restricted = () => !isAdmin();
const clientOk = c => isAdmin() || (!!cmp(c) && myClients().some(a => cmp(a) === cmp(c)));
const scopeTxt = c => c === '*' ? 'Todos los clientes' : (!Array.isArray(c) || !c.length ? 'Sin clientes asignados' : (c.length <= 2 ? c.join(', ') : `${c.length} clientes`));

const VIEW_ACT = new Set(['backView','teMonth','stShow','stMonth','stClient','hrCsv','clientUpdateEdit','clientStatusSave','slackTab','slackRefresh','dfClear','noop','doLogin','logout','nav','bell','alertGo','alertsRead','openTicket','closeTab','calNav','calType','calDay','calWho','calClear','selectDash','toggleFolder','dfType','ttab','closeTab','closeModal','refresh','refreshOne','copyEl','dailyCopy','dailyCopyHTML','archCopy','archDl','stType','stPrint','stReload','gz','viewLevel','viewEdit','pendF','tplSel','tplRegen','tplMail','testConn','askNotif','exportData','syncNow','briefClose','copyCred','owedF','owedCopy','owedCopyBy','reqExport','downloadMeetingAudio','clientMeetingsGo','toggleRail','portfolioSelectAll','portfolioClearSelection','portfolioOpenProject','reqComposer','reqComposerOpenTicket','slackChannelOpen','slackChannelClose','slackChannelFocus','slackDetailTab','slackChannelRefresh','openSlackOnlyTicket','slackOnlyRefresh','aiPanelToggle','kpiTab','kpiGanttConfig']);
const VIEW_CH = new Set(['kpiHito','myTicketsSearch','dfilter','calSel','calOpt','stSel','pendOver','dailyScope','viewLevel','viewCol','viewKpi','viewHide','tplPick','tplText','extra','owedSel','clientMeetingsSel','portfolioToggleProject','portfolioSearch','portfolioViewMode','portfolioAiMode','slackSearch','slackAllSearch','slackPrivacy','clientStatusSel','globalGanttMode','kpiPeriod','kpiClient']);
const AI_ACT = new Set(['triageEval','transcribeSaved','aiMenu','aiRun','aiStop','analyze','techRead','repAI','owedAI','owedBatch','aiBatch','stAI','briefAI','dailyAI','tplPolish','summarize','finalAI','aiModels','portfolioAI']);
function roGuard(kind, name, el) {
  // El inicio de sesión debe poder ejecutarse antes de que exista una sesión o permisos de módulos.
  if (kind === 'act' && ['doLogin','logout','bell','alertsRead','closeModal','noop','reload','pwOpen','pwSave','adminOn','adminOff','adminConfirm','passShow'].includes(name)) return true;
  if (kind === 'act' && name === 'nav') {
    const target = moduleForRoute(el && el.dataset.v), allowed = canViewModule(target);
    if (!allowed) toast(`No tienes acceso al módulo ${moduleLabel(target)}.`, 'err');
    return allowed;
  }
  const mod = moduleForRoute();
  const slackOnlyRecord = UI.route.v === 'ticket' && isSlackOnlyRecord(S.tickets[UI.route.id]);
  const meetingEditActions = new Set(['newMeeting','delMeeting','recStart','recStop','meetToSteps']);
  const ganttEditActions = new Set(['addPlan','delPlan','planMove','planTemplateApply','planTemplateEdit','planTemplateAddItem','planTemplateDelete','planTemplateDeleteItem','planTemplateMove','planTemplateSave']);
  const activeSlackOnlyTab = slackOnlyRecord ? (UI.tab[UI.route.id] || 'seg') : '';
  const slackOnlyGanttEditModule = canEditModule('gantt') ? 'gantt'
    : canEditModule('ticket') ? 'ticket' : 'ganttUser';
  const editModule = slackOnlyRecord && !canEditModule('ticket')
    ? (meetingEditActions.has(name) || activeSlackOnlyTab === 'meet' ? 'meetings'
      : (ganttEditActions.has(name) || activeSlackOnlyTab === 'gantt' ? slackOnlyGanttEditModule
      : (activeSlackOnlyTab === 'slack' || activeSlackOnlyTab === 'access' ? 'slack'
      : (activeSlackOnlyTab === 'tpl' ? 'templates' : mod))))
    : mod;
  const ticketException = mod === 'ticket' && UI.route.v === 'ticket' && ticketAllowedBySlack(UI.route.id);
  if (!canViewModule(mod) && !ticketException) {
    toast(`No tienes acceso al módulo ${moduleLabel(mod)}.`, 'err');
    render();
    return false;
  }
  if (kind === 'act' && VIEW_ACT.has(name)) return true;
  if (kind === 'ch' && VIEW_CH.has(name)) return true;
  if (kind === 'act' && AI_ACT.has(name)) { if (canAI(mod)) return true; toast('La IA está reservada exclusivamente al administrador principal.', 'err'); return false; }
  if (kind === 'ch' && name === 'aiQuick') { if (canAI(mod)) return true; toast('La configuración de IA es exclusiva del administrador principal.', 'err'); return false; }
  if (canEditModule(editModule)) return true;
  toast(`Tu perfil puede consultar ${moduleLabel(editModule)}, pero no modificarlo.`, 'err');
  render();
  return false;
}
/* perfiles listos para asignar; el modo personalizado permite definir cada permiso */
const PROFILE_MAP = {
  // Reuniones de clientes es un permiso opcional: no se concede por defecto.
  // El administrador lo activa individualmente desde la matriz de cada usuario.
  pm: { label: 'Project Manager · coordinación y seguimiento', role: 'editor', roleName: 'Project Manager', all: false, permissions: makePermissions(['dash','status','slack','cal','owed','pending','daily','ticket','gantt','ganttUser','kpis','intake','templates','archive','inbox'], ['dash','status','slack','cal','owed','pending','daily','ticket','gantt','kpis','intake','inbox'], []) },
  dev: { label: 'Tecnología · ejecución y asignación técnica', role: 'editor', roleName: 'Tecnología', all: false, permissions: makePermissions(['status','slack','cal','pending','daily','ticket','gantt','ganttUser','kpis','inbox'], ['slack','cal','pending','daily','ticket','gantt','inbox'], []) },
  custom: { label: 'Otra área · permisos personalizados', role: 'editor', roleName: 'Rol personalizado', all: false, permissions: makePermissions([], [], []) },
  client: { label: 'Cliente · Status publicado y sus solicitudes', role: 'lector', roleName: 'Cliente', all: false, permissions: makePermissions(['clientStatus','inbox'], [], []) },
};
const PROFILES = Object.entries(PROFILE_MAP).map(([id, p]) => [id, p.label, p]);
const clonePerms = p => JSON.parse(JSON.stringify(p || makePermissions([], [], [])));
const profileOf = (r, c, p) => p && PROFILE_MAP[p] ? p : (r === 'admin' ? 'admin' : r === 'lector' ? 'custom' : 'pm');
const profDef = id => { const p = PROFILE_MAP[id] || PROFILE_MAP.pm; return { ...p, permissions: clonePerms(p.permissions) }; };
function permissionEditor(perms, changeName, baseRole = 'editor') {
  const p = perms || makePermissions([], [], []);
  return `<div class="perm-wrap"><div class="perm-heading"><div><b>Permisos por módulo</b><p>Selecciona individualmente qué secciones puede ver y editar esta persona.</p></div><span class="pill p-inference">Acceso granular</span></div>
    <div class="notice-manual-ai" style="margin:8px 0 12px"><b>Reuniones de clientes es opcional.</b> No se asigna automáticamente: activa «Ver» únicamente para los integrantes que deban acceder a esta sección.</div>
    <div class="perm-matrix perm-matrix-noai"><div class="perm-row perm-head"><span>Módulo</span><span>Ver</span><span>Editar</span></div>
    ${PM_MODULES.map(m => {
      const x = (p.modules || {})[m.id] || {}, locked = ['settings','team'].includes(m.id), view = !locked && !!x.view, edit = !locked && baseRole !== 'lector' && !!x.edit;
      const hint = m.id === 'meetings' ? '<small class="muted"> · Opcional por usuario</small>' : (locked ? '<small class="muted"> · Solo administrador</small>' : '');
      return `<div class="perm-row"><span class="perm-module">${esc(m.label)}${hint}</span>
        <label class="perm-check"><input type="checkbox" data-ch="${changeName}" data-module="${m.id}" data-perm="view" ${view ? 'checked' : ''} ${locked ? 'disabled' : ''}> <small>Ver</small></label>
        <label class="perm-check"><input type="checkbox" data-ch="${changeName}" data-module="${m.id}" data-perm="edit" ${edit ? 'checked' : ''} ${view && baseRole !== 'lector' && !locked ? '' : 'disabled'}> <small>Editar</small></label>
      </div>`;
    }).join('')}</div><div class="muted sm" style="margin-top:8px">Editar requiere permiso para ver. <b>La IA está reservada exclusivamente al administrador principal.</b></div></div>`;
}
function updatePermissionDraft(target, module, permission, checked) {
  target.permissions = target.permissions || makePermissions([], [], []);
  target.permissions.modules = target.permissions.modules || {};
  target.permissions.modules[module] = target.permissions.modules[module] || { view: false, edit: false };
  if (permission === 'ai') { target.permissions.ai = { enabled: false, modules: [] }; return; } else {
    target.permissions.modules[module][permission] = checked;
    if (permission === 'view' && !checked) {
      target.permissions.modules[module].edit = false;
      const a = target.permissions.ai || { enabled: false, modules: [] };
      a.modules = (a.modules || []).filter(x => x !== module); a.enabled = a.modules.length > 0; target.permissions.ai = a;
    }
  }
  if (target.role === 'lector') Object.values(target.permissions.modules).forEach(x => x.edit = false);
}
function clientOptions() {
  const set = new Set(statusClients());
  C.fields.filter(f => /^cliente\b/.test(norm(f.title))).forEach(f => (f.options || []).forEach(o => set.add(o.name)));
  (S.archive || []).forEach(a => a.client && set.add(a.client));
  Object.keys(S.clientCfg || {}).forEach(c => set.add(c));
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
}
function clientPicker(sel, ch) {
  const opts = [...new Set([...clientOptions(), ...(Array.isArray(sel) ? sel : [])])].sort((a,b)=>a.localeCompare(b,'es'));
  return `${opts.length ? `<div class="muted sm" style="margin:10px 0 4px">Marca los clientes que podrá ver (${sel.length} elegido(s)):</div><div class="vgrid">${opts.map(c => `<label class="row"><input type="checkbox" data-ch="${ch}" data-c="${esc(c)}" ${sel.some(x => cmp(x) === cmp(c)) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>` : '<div class="muted sm" style="margin-top:8px">Todavía no hay clientes cargados. Puedes escribir el nombre del cliente y agregarlo manualmente.</div>'}
    <div class="row wrap" style="margin-top:10px"><input type="text" id="${ch}_custom_client" placeholder="Agregar cliente manualmente" style="max-width:280px"><button type="button" class="btn sm" data-act="clientCustomAdd" data-target="${ch}">${ic('plus',13)} Agregar cliente</button></div>`;
}
/* si el administrador reduce mis clientes, lo que ya no puedo ver se quita de este navegador */
function purgeForbidden() {
  if (!isAdmin()) { for (const t of Object.values(S.tickets)) { delete t.ai; delete t.triage; if (t.tech && t.tech.src === 'ia') delete t.tech; } UI.dailyText = ''; UI.techRes = {}; UI.extra = {}; C.owedAI = {}; C.aiUse = null; }
  if (!restricted()) return;
  const stateAllowed = Array.isArray(C.allowedTicketIds) ? new Set(C.allowedTicketIds.map(String)) : null;
  const zendeskAllowed = new Set((C.zendeskTicketIds || []).map(String));
  const slackAllowed = new Set((C.allowedSlackChannelIds || []).map(String));
  for (const [id, t] of Object.entries(S.tickets)) {
    const soloSlackAllowed = isSlackOnlyRecord(t) && slackAllowed.has(String(t.slackId || ''));
    const ticketDenied = stateAllowed && !stateAllowed.has(String(id)) && !zendeskAllowed.has(String(id)) && !soloSlackAllowed;
    if (ticketDenied) { delete S.tickets[id]; delete C.comments[id]; delete C.slack[id]; UI.tabs = UI.tabs.filter(x => x !== id); }
  }
  S.archive = (S.archive || []).filter(a => clientOk(a.client));
  for (const c of Object.keys(S.clientCfg || {})) if (!clientOk(c)) delete S.clientCfg[c];
  if (!UI.wait && UI.route.v === 'ticket' && !S.tickets[UI.route.id]) UI.route = { v: canViewModule('dash') ? 'dash' : routeForModule((PM_MODULES.find(x => canViewModule(x.id)) || { id: 'dash' }).id), id: 'all' };
}

/* ---------- equipo, presencia y usuarios ---------- */
UI.um = { users: [], kv: true, loaded: false, cred: null, err: '', createOpen: false, resetTarget: '', draft: { user: '', displayName: '', email: '', profile: 'pm', clients: [], role: 'editor', roleName: 'Project Manager', permissions: profDef('pm').permissions, allClients: false, slackUserId: '' }, edit: null };
async function loadMe(options = {}) {
  try {
    const j = await api('/me');
    C.me = j;
    C.identityVerified = true;
    const s = session();
    if (s && (s.role !== j.role || s.user !== j.user || s.owner !== j.owner || JSON.stringify(s.clients) !== JSON.stringify(j.clients) || s.ai !== j.ai || JSON.stringify(s.permissions) !== JSON.stringify(j.permissions) || s.roleName !== j.roleName || s.profile !== j.profile)) {
      Object.assign(s, { role: j.role, user: j.user, owner: j.owner === true, clients: j.clients, ai: j.ai, permissions: j.permissions || null, roleName: j.roleName || '', profile: j.profile || s.profile });
      localStorage.setItem(SESS, JSON.stringify(s));
    }
    // Si el servidor confirma que no es propietario, elimina cualquier identidad administrativa antigua del navegador.
    if (j.owner !== true) {
      UI.slackErr = '';
      if (/búsqueda global de canales Slack está reservada/i.test(String(UI.err || ''))) UI.err = '';
    }
    if (!options.defer) {
      purgeForbidden();
      if (!canViewModule(moduleForRoute())) {
        const first = PM_MODULES.find(x => canViewModule(x.id));
        if (first) UI.route = { v: routeForModule(first.id), id: 'all' };
        else if (canViewModule('myTickets')) UI.route = { v: 'myTickets', id: 'all' };
      }
      save();
      softRender();
    }
    return true;
  } catch (e) {
    UI.meStatus = e.status || 0;
    // Nunca se concede privilegio de administrador usando una sesión local sin validar.
    return false;
  }
}
async function loadUsers(forceSlackRefresh = false) {
  if (!adminMode()) return;
  try { const j = await api('/users'); UI.um.users = j.users || []; UI.um.kv = j.kv !== false; UI.um.loaded = true; UI.um.err = ''; }
  catch (e) { UI.um.err = e.message; UI.um.loaded = true; if (e.status === 501 || /KV|almacenamiento compartido/i.test(e.message)) UI.um.kv = false; }
  // No importamos ni mostramos el directorio de Slack como cuentas PM Hub. El Worker reconoce la membresía por correo/nombre internamente.
  if (UI.route.v === 'settings' || ['team','teamActivity','teamAudit'].includes(UI.route.v)) softRender();
}
const seenTxt = ts => !ts ? 'nunca' : (Date.now() - ts < 6 * 60000 ? '<span class="online"></span>conectado' : ago(ts));
const inboxDefault = p => p === 'pm' ? 'cliente' : 'area';
function accessModal() {
  const e = UI.um.edit, pf = profDef(e.profile), custom = e.profile === 'custom', allClients = false;
  openModal(`<div class="row sp"><div><h2>Roles y permisos de ${esc(prettyUser(e.user))}</h2><p class="muted sm">Define módulos y clientes autorizados. Slack reconoce la pertenencia a canales internamente; no se crean cuentas Slack en PM Hub.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    <label class="lb">Perfil de acceso</label><select data-ch="umEdit" data-k="profile">${PROFILES.filter(p => p[0] !== 'admin').map(p => `<option value="${p[0]}" ${p[0] === e.profile ? 'selected' : ''}>${p[1]}</option>`).join('')}</select>
    <label class="lb">Nombre de usuario (inicio de sesión)</label><input type="text" value="${esc(e.user || '')}" readonly aria-readonly="true" autocomplete="off" style="background:#f5f7fa;cursor:not-allowed"><div class="muted sm">Este identificador se conserva al editar permisos para no romper el acceso, el historial ni las asignaciones.</div>
    <label class="lb">Nombre completo</label><input type="text" data-ch="umEdit" data-k="displayName" value="${esc(e.displayName || '')}" placeholder="Ej. María Pérez">
    <label class="lb">Correo de la cuenta <span class="muted sm">(se usa para vincular automáticamente con el mismo correo de Slack)</span></label><input type="email" data-ch="umEdit" data-k="email" value="${esc(e.email || '')}" placeholder="nombre@empresa.com"><div class="muted xs">La identidad de Slack se reconoce internamente; no se administra como una cuenta PM Hub independiente.</div>
    ${custom ? `<label class="lb">Nombre del rol</label><input type="text" data-ch="umEdit" data-k="roleName" value="${esc(e.roleName || 'Rol personalizado')}" placeholder="Ej. Analista de proyectos">
      <label class="lb">Tipo de usuario</label><select data-ch="umEdit" data-k="baseRole"><option value="editor" ${e.role !== 'lector' ? 'selected' : ''}>Colaborador · puede editar módulos habilitados</option><option value="lector" ${e.role === 'lector' ? 'selected' : ''}>Consulta · solo lectura</option></select>` : `<div class="role-summary"><b>${esc(pf.roleName)}</b><span>${pf.role === 'admin' ? 'Acceso completo y administración de usuarios.' : pf.role === 'lector' ? 'Consulta sin edición ni IA.' : 'Perfil base editable por módulo para este integrante.'}</span></div>`}
    ${e.profile === 'client' ? '' : `<div class="create-user-grid"><label class="lb">Tickets que ve en Mesa de ayuda<select data-ch="umEdit" data-k="inboxScope">${[['cliente','Los de sus clientes'],['area','Los de su área'],['propios','Solo los suyos'],['todo','Todos']].map(([v,l])=>`<option value="${v}" ${v===(e.inboxScope||inboxDefault(e.profile))?'selected':''}>${l}</option>`).join('')}</select></label><label class="lb">Áreas a las que pertenece (separadas por coma)<input type="text" data-ch="umEdit" data-k="areas" value="${esc((e.areas||[]).join(', '))}" placeholder="${esc(allAreas().slice(0,3).join(', '))}"></label></div>`}
    ${e.profile === 'client' ? `<div class="role-summary"><b>Acceso de cliente</b><span>Este perfil consulta el Status publicado y abre o responde sus propias solicitudes. Para habilitar otros módulos, selecciona otro perfil.</span></div>` : permissionEditor(e.permissions || pf.permissions, 'umEditPerm', e.role)}
    ${custom ? `<div class="notice-manual-ai">El acceso global está reservado al administrador principal. Selecciona los clientes autorizados.</div>${clientPicker(Array.isArray(e.clients) ? e.clients : [], 'umEditClient')}` : (!pf.all ? clientPicker(Array.isArray(e.clients) ? e.clients : [], 'umEditClient') : '<div class="muted sm" style="margin-top:12px">Acceso global reservado al administrador principal.</div>')}
    <div class="row" style="margin-top:18px;justify-content:flex-end"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="userAccessSave">Guardar permisos</button></div>
    <div class="muted sm" style="margin-top:10px">Al guardar se cierran las sesiones abiertas de esta persona.</div>`);
}
function usersCard() {
  if (!isAdmin()) return '';
  const list = UI.um.loaded ? UI.um.users : (C.me && C.me.users) || [];
  const kvOk = UI.um.loaded ? UI.um.kv === true : !!(C.health && C.health.kv === true);
  const rows = list.map(u => {
    const edit = isAdmin() && !u.owner && u.user !== meName(), label = u.roleName || ROLE_LABEL[u.role] || u.role;
    const access = u.permissions && u.permissions.modules ? PM_MODULES.filter(m=>u.permissions.modules[m.id]?.view).map(m=>m.label).join(', ') || 'Sin módulos' : (u.clients === '*' ? 'Todos los clientes' : scopeTxt(u.clients));
    return `<tr><td><b>${esc(u.displayName || prettyUser(u.user))}</b> <span class="muted sm">${esc(u.user)}</span><div class="muted xs">${esc(u.email||'Sin correo registrado')}</div>${u.user === meName() ? ' <span class="pill p-green">tú</span>' : ''}</td>
      <td><span class="pill ${u.role === 'admin' ? 'p-inference' : u.role === 'lector' ? 'p-grey' : 'p-green'}">${esc(label)}</span><div class="muted sm">${ROLE_LABEL[u.role] || u.role}</div>${u.active===false?'<span class="pill p-red">Desactivado</span>':'<span class="pill p-green">Activo</span>'}</td>
      <td class="sm" title="${esc(Array.isArray(u.clients) ? u.clients.join(', ') : '')}">${esc(access)}</td>
      <td class="sm">${u.owner || u.user === (C.me && C.me.user) && C.me.owner ? '<span class="pill p-inference">Administrador</span>' : '<span class="pill p-red">Sin IA</span>'}</td>
      <td class="muted sm">${u.src === 'env' ? 'Cloudflare' : 'Creado en la web'}</td><td class="sm">${seenTxt(u.seen)}</td>
      <td style="white-space:nowrap">${edit ? (u.active===false ? `<button class="btn sm" data-act="userAccess" data-u="${esc(u.user)}">${ic('edit',13)} Roles y permisos</button> <button class="btn sm pri" data-act="userActivate" data-u="${esc(u.user)}">Reactivar</button>` : `<button class="btn sm" data-act="userAccess" data-u="${esc(u.user)}">${ic('edit', 13)} Roles y permisos</button> <button class="btn sm" data-act="userReset" data-u="${esc(u.user)}">Restablecer clave</button> <button class="btn sm danger" data-act="userDel" data-u="${esc(u.user)}">${ic('trash', 13)} Desactivar</button>`) : ''}</td></tr>`;
  }).join('');
  const cred = UI.um.cred ? `<div class="aibox" style="margin-top:12px"><h4>Clave generada · visible para la administradora</h4><div>Usuario: <b id="cr_user">${esc(UI.um.cred.user)}</b> · Rol: ${esc(UI.um.cred.roleName || ROLE_LABEL[UI.um.cred.role])} · Acceso: ${esc(scopeTxt(UI.um.cred.clients))}</div><div style="margin-top:8px">Contraseña temporal: <code id="cr_pass" style="font-size:15px;user-select:all">${esc(UI.um.cred.pass)}</code></div><p class="muted xs" style="margin-top:8px">Guárdala ahora y entrégala al integrante. Es temporal: la persona debe cambiarla al entrar. PM Hub solo guarda su hash.</p><div class="row" style="margin-top:8px"><button class="btn sm" data-act="copyEl" data-el="cr_pass">${ic('copy', 13)} Copiar contraseña</button><button class="btn sm" data-act="copyCred">${ic('copy', 13)} Copiar mensaje</button></div></div>` : '';
  const d = UI.um.draft, pf = profDef(d.profile), custom = d.profile === 'custom';
  const create = kvOk ? (UI.um.createOpen ? `<div class="aibox create-user" id="umCreatePanel" style="margin-top:12px">
      <div class="row sp"><div><h4>Nuevo usuario PM Hub</h4><p class="muted sm">PM Hub generará una contraseña aleatoria segura. Solo la administradora podrá verla al crear la cuenta.</p></div><button class="btn sm" data-act="userCreateToggle">Cerrar</button></div>
      <div class="create-user-grid"><label class="lb">Nombre de usuario (inicio de sesión)<input type="text" id="um_user" data-ch="umDraft" data-k="user" placeholder="Ej. maria.perez" value="${esc(d.user)}" autocomplete="off"></label>
      <label class="lb">Perfil<select data-ch="umDraft" data-k="profile">${PROFILES.filter(p => p[0] !== 'admin').map(p => `<option value="${p[0]}" ${p[0] === d.profile ? 'selected' : ''}>${p[1]}</option>`).join('')}</select></label></div>
      <label class="lb">Nombre completo <input type="text" data-ch="umDraft" data-k="displayName" value="${esc(d.displayName || '')}" placeholder="Ej. María Pérez"></label>
      <label class="lb">Correo del integrante <span class="muted sm">(debe coincidir con Slack para reconocer la membresía automáticamente)</span><input type="email" data-ch="umDraft" data-k="email" value="${esc(d.email || '')}" placeholder="nombre@empresa.com"></label>
      <div class="muted xs">Los integrantes de Slack no se crean como cuentas PM Hub. La pertenencia a canales se reconoce internamente con el correo y el nombre del integrante.</div>
      ${custom ? `<div class="create-user-grid"><label class="lb">Nombre del rol<input type="text" data-ch="umDraft" data-k="roleName" value="${esc(d.roleName || 'Rol personalizado')}" placeholder="Ej. Analista de proyectos"></label>
        <label class="lb">Tipo de usuario<select data-ch="umDraft" data-k="baseRole"><option value="editor" ${d.role !== 'lector' ? 'selected' : ''}>Colaborador · puede editar</option><option value="lector" ${d.role === 'lector' ? 'selected' : ''}>Consulta · solo lectura</option></select></label></div>` : `<div class="role-summary"><b>${esc(pf.roleName)}</b><span>Perfil base. Puedes ajustar los módulos de este integrante antes de crear su cuenta.</span></div>`}
      ${d.profile === 'client' ? '' : `<div class="create-user-grid"><label class="lb">Tickets que ve en Mesa de ayuda<select data-ch="umDraft" data-k="inboxScope">${[['cliente','Los de sus clientes'],['area','Los de su área'],['propios','Solo los suyos'],['todo','Todos']].map(([v,l])=>`<option value="${v}" ${v===(d.inboxScope||inboxDefault(d.profile))?'selected':''}>${l}</option>`).join('')}</select></label><label class="lb">Áreas a las que pertenece (separadas por coma)<input type="text" data-ch="umDraft" data-k="areas" value="${esc((d.areas||[]).join(', '))}" placeholder="${esc(allAreas().slice(0,3).join(', '))}"></label></div>`}
      ${d.profile === 'client' ? `<div class="role-summary"><b>Acceso de cliente</b><span>Este perfil solo puede consultar el Status publicado.</span></div>` : permissionEditor(d.permissions || pf.permissions, 'umPerm', d.role)}
      <div class="notice-manual-ai">El acceso global está reservado al administrador principal. Los usuarios se crean desde esta página; no debes declararlos como variables individuales en Cloudflare.</div>
      ${!pf.all ? clientPicker(d.clients, 'umClient') : ''}
      <div class="notice-manual-ai" style="margin-top:12px">La contraseña se genera automáticamente al crear la cuenta. Se mostrará aquí para que puedas copiarla y entregarla; es temporal y la persona creará la suya al entrar.</div>
      <div class="row wrap" style="margin-top:14px;justify-content:space-between"><span class="muted sm">Crea únicamente cuentas PM Hub. Los miembros y los IDs de Slack se reconocen por la API y no aparecen como usuarios.</span><button class="btn pri" data-act="userCreate">${ic('plus', 14)} Crear usuario y generar clave</button></div></div>` : '') : `<div class="notice-manual-ai" style="margin-top:12px"><b>No se pueden crear cuentas todavía.</b> El Worker respondió sin el binding KV <code>STATE</code>. En Cloudflare, abre Settings → Bindings → Add → KV namespace, asigna el nombre <code>STATE</code> y selecciona el namespace de PM Hub. Después pulsa «Actualizar usuarios».</div>`;
  return `<div class="card team-card" style="margin-bottom:16px"><div class="section-head"><div><h3>Equipo y accesos</h3><p>Solo aparecen cuentas con usuario de acceso a PM Hub. Los miembros e IDs de Slack no son cuentas de la plataforma: se reconocen por la API para validar nombres y pertenencia a canales, pero nunca se agregan a esta lista.</p></div><div class="row wrap"><span class="pill p-inference">${list.length} usuario(s)</span>${kvOk?`<button class="btn sm pri" data-act="userCreateToggle">${ic('plus',13)} ${UI.um.createOpen?'Cerrar formulario':'Crear usuario PM Hub'}</button>`:''}<button class="btn sm" data-act="usersReload">${ic('refresh',13)} Actualizar usuarios</button></div></div>
    <div class="muted sm" style="margin:4px 0 10px">Tu perfil: <b>${esc(roleName())}</b>. Los permisos de módulo se combinan con el alcance de clientes. El administrador conserva acceso total.</div>
    ${list.length ? `<div class="table-scroll"><table class="tb"><thead><tr><th>Usuario PM Hub</th><th>Perfil</th><th>Acceso</th><th>IA</th><th>Origen</th><th>Último acceso</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="muted">Cargando equipo…</div>'}
    ${UI.um.err ? `<div class="login-err">${esc(UI.um.err)}</div>` : ''}${create}${cred}
  </div>`;
}
function MODULES_ACCESS_SUMMARY(p) {
  const names = PM_MODULES.filter(m => p.modules && p.modules[m.id] && p.modules[m.id].view).map(m => m.label);
  return names.length ? `${names.length} módulo(s): ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}` : 'Sin módulos';
}

/* ---------- datos compartidos entre usuarios (3-way merge sobre KV) ---------- */
const SH_T = ['client','subject','type','zdStatus','ticketNo','createdAt','updatedAt','zdClosed','steps','reminders','plan','meetings','notes','internal','deliveryManual','dateAsked','rep','ai','triage','requirement','slackId','slackName','slackAuto','slackMatch','slackManualOff','slackOnly','slackOnlyActive','lastSlackTs','slackArchived','slackArchivedReal','slackUnreadable','formName','formId','converted','tech','sumManual','sig','audit','updatedBy','updatedAtAudit','ganttOrderMode','ganttOverrides','statusHistory','closedAt','kf','ticketCode','slackTypeCode','lead','contact','labels','slackClosed'];
const SH_TOP = ['folders', 'archive', 'templates', 'clientCfg', 'viewAll', 'statusManual', 'clientStatuses', 'planTemplate', 'clientUpdates', 'adminAudit', 'customTicketStatuses', 'slackNoTicket', 'slackSpaces', 'globalPlan', 'kpiCatalog', 'kpiMeasurements', 'kpiSnapshots', 'kpiItems'];
const BASE_K = 'pm_base_v1';
const SH = { conflicts: [], rev: 0, base: null, busy: false, pending: null, quiet: false, dirty: false, err: '', at: 0, by: '', timer: null };
const emptyish = v => v == null || v === '' || v === false || (Array.isArray(v) ? !v.length : (typeof v === 'object' && Object.values(v).every(emptyish)));
const stable = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const same = (a, b) => (emptyish(a) && emptyish(b)) || stable(a) === stable(b);
const CONFLICT_K = { internal: 'el estado', deliveryManual: 'la fecha de cierre', estado: 'el estado', resp: 'el responsable', text: 'un texto', title: 'un título', who: 'un responsable', due: 'una fecha', start: 'una fecha', end: 'una fecha', status: 'un estado', target: 'una meta', name: 'un nombre' };
/* Dos personas editaron el mismo texto: se conserva el mío y se agregan las líneas nuevas del otro donde estaban. */
function mergeText(b, l, r) {
  const B = String(b || '').split('\n'), L = l.split('\n'), R = r.split('\n'), inB = new Set(B), have = new Set(L);
  let at = -1;
  R.forEach(line => { const i = L.indexOf(line, at + 1); if (i >= 0) { at = i; return; } if (!line.trim() || inB.has(line) || have.has(line)) return; L.splice(++at, 0, line); have.add(line); });
  // Las líneas que el otro quitó y yo no toqué también se quitan.
  const inR = new Set(R), gone = new Set(B.filter(x => x.trim() && !inR.has(x)));
  return L.filter(x => !gone.has(x)).join('\n');
}
function merge3(b, l, r, key) {
  if (same(l, r)) return l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (key === 'slackNoTicket' && Array.isArray(l) && Array.isArray(r)) {
    const base = new Set(Array.isArray(b) ? b : []), left = new Set(l), right = new Set(r);
    const merged = new Set([...base, ...left, ...right]);
    for (const id of base) if (!left.has(id) || !right.has(id)) merged.delete(id);
    return [...merged];
  }
  if ((key === 'ai' || key === 'tech' || key === 'sumManual') && l && r && typeof l === 'object' && typeof r === 'object') return (l.ts || 0) >= (r.ts || 0) ? l : r;
  if (Array.isArray(l) && Array.isArray(r)) {
    if ([...l, ...r].every(x => x && typeof x === 'object' && x.id !== undefined)) {
      const mk = a => new Map((Array.isArray(a) ? a : []).map(x => [x.id, x]));
      const B = mk(b), L = mk(l), R = mk(r), ids = [...new Set([...r.map(x => x.id), ...l.map(x => x.id)])], out = [];
      for (const id of ids) {
        const li = L.get(id), ri = R.get(id), bi = B.get(id);
        let v;
        if (li && ri) v = merge3(bi, li, ri, 'item');
        else if (li) v = bi && same(li, bi) ? undefined : li;   // el otro lo borró (y yo no lo toqué) → se borra
        else v = bi && same(ri, bi) ? undefined : ri;           // yo lo borré (y el otro no lo tocó) → se borra
        if (v !== undefined) out.push(v);
      }
      return out;
    }
    return l;
  }
  if (l && r && typeof l === 'object' && typeof r === 'object' && !Array.isArray(l) && !Array.isArray(r)) {
    const out = {};
    for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) { const v = merge3(b && b[k], l[k], r[k], k); if (v !== undefined) out[k] = v; }
    return out;
  }
  if (typeof l === 'string' && typeof r === 'string' && ['notes', 'sit', 'next'].includes(key)) return mergeText(b, l, r);
  if (CONFLICT_K[key] && b != null) SH.conflicts.push(CONFLICT_K[key]);
  return l;   // conflicto en un valor simple: gana lo mío; lo del otro queda en «Versiones»
}
function pristine() { const d = defaults(); return { T: {}, gone: {}, log: [], folders: d.folders, archive: [], templates: d.templates, clientCfg: {}, viewAll: null, statusManual: [], clientStatuses: [], planTemplate: d.planTemplate, clientUpdates: [], adminAudit: [], customTicketStatuses: [], slackNoTicket: [], slackSpaces: {}, globalPlan: [], kpiCatalog: d.kpiCatalog, kpiMeasurements: [], kpiSnapshots: [], kpiItems: [] }; }
function extractShared() {
  const T = {};
  for (const [id, t] of Object.entries(S.tickets)) { const o = {}; if (isAdmin()) t.kf = kfOf(t); SH_T.forEach(k => { if (t[k] !== undefined) o[k] = t[k]; }); T[id] = o; }
  const d = { T, gone: S.gone || {}, log: S.log || [] };
  SH_TOP.forEach(k => d[k] = S[k]);
  return JSON.parse(JSON.stringify(d));
}
function mergeTop(base, local, remote) {
  const out = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) out[k] = remote[k] === undefined ? local[k] : (local[k] === undefined ? remote[k] : merge3(base[k], local[k], remote[k], k));
  out.log = (out.log || []).sort((a, b) => a.at - b.at).slice(-200);
  return out;
}
function applyShared(d) {
  d = JSON.parse(JSON.stringify(d));   // sin compartir referencias con la base ni con el remoto
  SH_TOP.forEach(k => { if (d[k] !== undefined) S[k] = d[k]; });
  S.clientStatuses = Array.isArray(d.clientStatuses) ? d.clientStatuses : [];
  S.gone = d.gone || {}; S.log = d.log || [];
  for (const [id, f] of Object.entries(d.T || {})) {
    // El Worker ya filtró este conjunto por cliente y membresía real de Slack.
    // Hidratar también los tickets que aún no llegaron desde Zendesk evita perder
    // su canal asociado durante el primer inicio de sesión de un integrante.
    const t = S.tickets[id] || (S.tickets[id] = { id: String(id), steps: [], reminders: [], meetings: [], notes: '', ai: null, slackId: '', internal: '', converted: {}, zdSeen: '', lastSlackTs: '0' });
    SH_T.forEach(k => { if (f[k] !== undefined) t[k] = f[k]; });
  }
  for (const id of Object.keys(S.gone)) if (S.tickets[id]) { delete S.tickets[id]; closeRoute(id); }
  slackSettle();
  Object.values(S.tickets).forEach(t => { t._sh = true; if (!Array.isArray(t.steps)) t.steps = []; if (!Array.isArray(t.reminders)) t.reminders = []; if (!Array.isArray(t.meetings)) t.meetings = []; if (!t.converted) t.converted = {}; });
}
const mkLog = (tid, by, txt) => ({ id: `${by}|${tid}|${hid(txt)}|${Math.floor(Date.now() / 600000)}`, at: Date.now(), by, tid, txt });
/* Convierte mis cambios (frente a lo último sincronizado) en frases para el registro del equipo */
function logChanges(base) {
  const me = meName() || '?', B = base.T || {}, out = [], ids = a => new Map((a || []).map(x => [x.id, x]));
  for (const [id, t] of Object.entries(S.tickets)) {
    const b = B[id]; if (!b) continue;
    const parts = [], bs = ids(b.steps), added = (t.steps || []).filter(s => !bs.has(s.id)), mine = added.filter(s => s.by !== 'IA'), ia = added.filter(s => s.by === 'IA');
    const done = (t.steps || []).filter(s => s.done && bs.has(s.id) && !bs.get(s.id).done && s.doneBy !== 'IA'), removed = [...bs.values()].filter(s => !(t.steps || []).some(x => x.id === s.id));
    if (mine.length) parts.push(`agregó ${mine.length} paso(s)`);
    if (done.length) parts.push(`completó ${done.length} paso(s)`);
    if (removed.length) parts.push(`eliminó ${removed.length} paso(s)`);
    const bp = ids(b.plan), np = (t.plan || []).filter(p => !bp.has(p.id)).length; if (np) parts.push(`agregó ${np} ítem(s) al plan`);
    const bm = ids(b.meetings); if ((t.meetings || []).some(m => !bm.has(m.id))) parts.push('registró una reunión');
    const br = ids(b.reminders); if ((t.reminders || []).some(r => !br.has(r.id) && !/^auto/.test(r.source || ''))) parts.push('agregó un recordatorio');
    if (!same(t.notes, b.notes)) parts.push('editó las notas');
    if (!same(t.internal, b.internal)) parts.push(`cambió el estado general a «${t.internal || 'automático'}»`);
    if (!same(t.deliveryManual, b.deliveryManual)) parts.push('actualizó la fecha de cierre');
    if (!same(t.rep, b.rep)) parts.push('actualizó el Status');
    if (parts.length) out.push(mkLog(id, me, parts.join(', ')));
    if (!same(t.tech && t.tech.name, b.tech && b.tech.name)) out.push(mkLog(id, (t.tech && t.tech.by) || me, `responsable técnico: ${(t.tech && t.tech.name) || 'ninguno'}${t.tech && t.tech.src === 'ia' ? ' (leído por IA)' : t.tech && t.tech.src === 'slack' ? ' (regla sobre Slack)' : ''}`));
    if (ia.length) out.push(mkLog(id, 'IA', `agregó ${ia.length} paso(s) al analizar el ticket`));
  }
  const have = new Set((S.log || []).map(l => l.id));
  const fresh = out.filter(l => !have.has(l.id) && !(S.log || []).some(x => x.by === l.by && x.tid === l.tid && x.txt === l.txt && l.at - x.at < 30 * 60000));
  if (fresh.length) S.log = (S.log || []).concat(fresh).slice(-200);
}
async function syncShared(manual, module = moduleForRoute(), forceSlack = false) {
  if (!canSyncShared() || !configured()) return;
  if (SH.busy) {
    if (SH.pending) await SH.pending;
    if (forceSlack) return syncShared(manual, module, true);
    return;
  }
  if (C.health && C.health.kv === false) { SH.err = 'KV no configurado en el Worker'; if (manual) toast(SH.err, 'err'); return; }
  if (!isAdmin() && isPending()) module = writableModule(module);
  SH.busy = true; SH.quiet = true;
  let releasePending;
  SH.pending = new Promise(resolve => { releasePending = resolve; });
  let applied = false, committed = false;
  try {
    let remote = null;
    for (let tries = 0; tries < 8; tries++) {
      if (tries) await sleep(Math.random() * 250 * tries);
      SH.conflicts = [];
      const base = SH.base ? SH.base.data : pristine();
      if (SH.base) logChanges(base);
      const local = extractShared();
      if (!remote) {
        const res = await api('/state?rev=' + (SH.base ? SH.rev : 0) + (forceSlack ? '&refreshSlack=1' : ''));
        if (Array.isArray(res.allowedTicketIds)) {
          C.allowedTicketIds = res.allowedTicketIds.map(String);
        }
        if (Array.isArray(res.allowedSlackChannelIds)) C.allowedSlackChannelIds = res.allowedSlackChannelIds.map(String);

        // /state autoriza los registros PM Hub compartidos; /zd/tickets autoriza
        // tickets Zendesk vinculados a Slack. Ninguna fuente debe borrar la otra.
        // Solo se purga un registro cuando ya existe una respuesta de autorización
        // para todas las fuentes aplicables.
        if (Array.isArray(res.allowedTicketIds) && Array.isArray(C.zendeskTicketIds)) {
          for (const [id, ticket] of Object.entries(S.tickets || {})) {
            if (!allowedByAnyTicketSource(id, ticket, C.allowedTicketIds, C.zendeskTicketIds, C.allowedSlackChannelIds)) {
              delete S.tickets[id];
              delete C.comments[id];
              delete C.slack[id];
              UI.tabs = UI.tabs.filter(x => String(x) !== String(id));
            }
          }
          if (!UI.wait && UI.route.v === 'ticket' && !S.tickets[UI.route.id]) navBack(UI.route.id);
        }
        remote = res.same ? { rev: res.rev, data: base } : { rev: res.rev || 0, data: res.data || null };
      }
      let merged = remote.data ? mergeTop(base, local, remote.data) : local;
      // Si el usuario editó mientras la petición estaba en curso, incorporar esos cambios recientes antes de aplicar el remoto.
      const latestLocal = extractShared();
      if (!same(latestLocal, local)) merged = mergeTop(local, latestLocal, merged);
      const hyd = Object.values(S.tickets).some(t => !t._sh);
      if (hyd || !same(merged, local)) { applyShared(merged); applied = true; }
      if (!isAdmin()) { for (const t of Object.values(S.tickets)) { delete t.ai; delete t.triage; if (t.tech && t.tech.src === 'ia') delete t.tech; } UI.dailyText = ''; UI.techRes = {}; UI.extra = {}; C.owedAI = {}; C.aiUse = null; }
      const needPush = canEditModule(module) && !same(merged, remote.data || {});
      if (!needPush) { setPending(false); saveBase(remote.rev, merged); committed = true; break; }
      try {
        const r = await api('/state', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pm-module': module }, body: JSON.stringify({ base: remote.rev, data: merged }) });
        saveBase(r.rev, merged); setPending(false); SH.at = r.at || Date.now();
        if (SH.conflicts.length) toast(`Alguien más cambió ${[...new Set(SH.conflicts)].join(', ')} al mismo tiempo. Quedó tu versión; la anterior está en Historial, «Versiones».`, 'err'); SH.by = meName(); committed = true;
        break;
      } catch (e) {
        if (e.status === 409 && e.body && e.body.doc) { remote = { rev: e.body.rev, data: e.body.doc.data }; continue; }
        throw e;
      }
    }
    if (!committed) throw new Error('El estado cambió varias veces mientras se guardaba. Se reintentará solo en unos segundos.');
    SH.err = ''; SH.last = Date.now();
    if (manual) toast('Datos sincronizados con el equipo');
  } catch (e) {
    SH.err = e.message;
    // Una caída temporal no debe vaciar la pantalla: solo se retira el acceso si el servidor lo niega.
    if (!isAdmin() && (e.status === 401 || e.status === 403)) {
      C.allowedTicketIds = [];
      C.allowedSlackChannelIds = [];
    }
    if (isPending() && e.status !== 401 && e.status !== 403) SH.retry = setTimeout(() => kvSoon(module, 500), 8000);
    if (manual) toast('Sincronización: ' + e.message, 'err');
  }
  finally {
    SH.busy = false; { const x = document.getElementById('saveMsg'); if (x) x.textContent = saveLabel(); }
    const dirty = SH.dirty;
    SH.dirty = false;
    SH.quiet = false;
    persistLocal();
    if (dirty) kvSoon(module, 1200);
    if (applied || manual || (!isAdmin() && UI.route.v === 'myTickets')) softRender();
    if (releasePending) releasePending();
    SH.pending = null;
  }
}
function saveBase(rev, data) { SH.rev = rev; SH.base = { rev, data: JSON.parse(JSON.stringify(data)) }; try { localStorage.setItem(BASE_K, JSON.stringify(SH.base)); } catch (e) { /* sin espacio: la próxima vez se vuelve a unir todo */ } }
try { const b = JSON.parse(localStorage.getItem(BASE_K)); if (b && b.data) { SH.base = b; SH.rev = b.rev || 0; } } catch (e) { }
function kvSoon(module = moduleForRoute(), delay = 12000) { if (!canSyncShared() || !configured() || SH.quiet) return; clearTimeout(SH.timer); SH.timer = setTimeout(() => { if (SH.busy) { SH.dirty = true; return; } syncShared(false, module); }, Math.max(300, Number(delay) || 1500)); }

/* ---------- responsables y faltantes ---------- */
const agentName = t => { if (isSlackOnlyRecord(t)) return t.lead || ''; const a = C.users[t.assigneeId]; return a ? a.name : ''; };
const contactName = t => { if (isSlackOnlyRecord(t)) return t.contact || ''; const u = C.users[t.requesterId]; return u ? u.name : ''; };
function teamNames(t) {
  const s = new Set();
  (C.comments[t.id] || []).filter(c => c.side === 'inference' && c.author).forEach(c => s.add(c.author));
  if (agentName(t)) s.add(agentName(t));
  whoSuggestions().forEach(w => s.add(w));
  return [...s].slice(0, 14);
}
function whoOf(t) {
  const set = new Set();
  openSteps(t).forEach(s => s.who && set.add(s.who));
  (t.plan || []).filter(p => !p.done && p.who).forEach(p => set.add(p.who));
  zdItems(t).forEach(i => i.who && set.add(i.who));
  const names = [...set]; if (!names.length && agentName(t)) names.push(agentName(t));
  const ns = nextStep(t);
  return { names, dep: ns ? (ns.owner === 'cliente' ? 'Cliente' : 'Inference') : '' };
}
function gapsOf(t) {
  if (t.zdClosed) return [];
  const g = [], os = openSteps(t);
  if (!['dt', 'sop', 'otro'].includes(kindOf(t)) && !deliveryOf(t)) g.push('Sin fecha de cierre');
  if (C.channels.length && !t.slackId) g.push('Sin canal de Slack');
  if (!os.length) g.push('Sin siguiente paso registrado');
  const nw = os.filter(s => !s.who).length; if (nw) g.push(`${nw} actividad(es) sin encargado`);
  if (!['dt', 'sop', 'otro'].includes(kindOf(t)) && zdHours(t) === null && !(t.rep && t.rep.hEst)) g.push('Sin horas estimadas');
  if (clientWaiting(t)) g.push('El cliente espera respuesta');
  const od = os.filter(s => s.due && parseDue(s.due) < new Date()).length; if (od) g.push(`${od} pendiente(s) vencido(s)`);
  return g;
}
const aiGapsFull = t => (t.ai && t.ai.data && Array.isArray(t.ai.data.faltantes) ? t.ai.data.faltantes : []).map(x => typeof x === 'object' && x ? { texto: String(x.texto || x.text || '').trim(), responsable: String(x.responsable || x.encargado || '').trim() } : { texto: String(x || '').trim(), responsable: '' }).filter(x => x.texto);
const aiGaps = t => aiGapsFull(t).map(x => x.texto);
const allGaps = t => { const g = gapsOf(t), seen = new Set(g.map(norm)); aiGaps(t).forEach(x => { if (!seen.has(norm(x))) { g.push(x); seen.add(norm(x)); } }); return g; };
const gapChips = (t, max = 3) => { const g = allGaps(t); return g.length ? g.slice(0, max).map(x => `<span class="gap">${esc(trunc(x, 44))}</span>`).join('') + (g.length > max ? `<span class="gap more" title="${esc(g.slice(max).join(' · '))}">+${g.length - max}</span>` : '') : '<span class="muted">—</span>'; };
const aiStatus = t => { const e = t.ai && t.ai.data && t.ai.data.estado; return e && ticketStatusOptions().includes(e) && aiFresh(t) ? e : ''; };
function respHTML(t) {
  const r = t.rep && t.rep.resp; if (r) return esc(r);
  const w = whoOf(t);
  return (w.names.length ? `<div>${esc(w.names.join(', '))}</div>` : '<div class="muted">sin encargado</div>') + (w.dep ? `<div class="muted sm">Depende de: ${w.dep}</div>` : '');
}

/* ---------- seguimiento automático con IA ---------- */
const SCHEMA_AUTO = `Esquema JSON: {"estado":"En Inference|Esperando cliente|Esperando proveedor|En pruebas|En espera|Bloqueado|Cerrado","resumen":"en qué estamos, máx 3 líneas, redactado para un reporte al cliente","ultimo_avance":"qué cambió lo último","siguientes_pasos":[${ITEM}],"pendientes":[${ITEM}],"completados":[números de la lista «Pendientes ya registrados» que según las conversaciones ya se cumplieron],"fechas":[{"fecha":"YYYY-MM-DD","hora":"HH:MM o null","texto":"qué ocurre ese día","fuente":"zendesk|slack"}],"alertas":["riesgos o cosas que requieren atención"],"faltantes":[{"texto":"dato, aprobación, fecha o responsable que falta para avanzar","responsable":"persona (del EQUIPO INFERENCE o contacto del cliente) que debe resolverlo"}]}. En cada paso indica "encargado": una persona del EQUIPO INFERENCE si lo hace Inference, o el contacto del cliente si lo hace el cliente; y el "area". No repitas los pendientes ya registrados. Máximo 5 siguientes_pasos y 5 pendientes.`;
const AUTO = { fail: {}, hist: [], next: 0, cur: '', batch: null };
const aiFresh = t => !!(t.ai && t.ai.upd !== undefined && new Date(t.ai.upd || 0) >= new Date(t.updatedAt || 0) && parseFloat(t.ai.slk || 0) >= parseFloat(t.lastSlackTs || 0));
const hasContent = t => (C.comments[t.id] || []).length > 0 || (C.slack[t.id] || []).length > 0;
const needsAI = t => !t.zdClosed && hasContent(t) && !aiFresh(t);
function aiQueue() {
  const vis = new Set(UI.route.v === 'status' ? statusList().list.map(t => t.id) : UI.route.v === 'dash' ? (() => { const d = curDash(); return filterTickets(d ? d.filters : UI.fAll).map(t => t.id); })() : []);
  return Object.values(S.tickets).filter(t => needsAI(t) && !(AUTO.fail[t.id] > Date.now()))
    .sort((a, b) => (vis.has(a.id) ? 0 : 1) - (vis.has(b.id) ? 0 : 1) || lastActivity(b) - lastActivity(a));
}
function autoStatus() {
  const open = Object.values(S.tickets).filter(t => !t.zdClosed && hasContent(t)), q = aiQueue();
  const hour = AUTO.hist.filter(x => Date.now() - x < 3600e3).length;
  return { total: open.length, done: open.length - open.filter(needsAI).length, queued: q.length, hour, max: +S.settings.aiPerHour || 14, wait: Math.max(0, AUTO.next - Date.now()) };
}
async function autoTick() { return; }

async function aiBatch(list) {
  if (AUTO.batch) return;
  const pending = list.filter(needsAI); const quota = aiQuotaRemaining(); const todo = pending.slice(0, Math.min(5, quota)); if (!todo.length) return toast(quota ? 'Todo está analizado al día' : 'Has alcanzado el límite de IA por hora.'); if (pending.length > todo.length) toast(`Para cuidar el consumo, esta tanda analizará ${todo.length} de ${pending.length} tickets. Ejecuta otra tanda más tarde si lo necesitas.`);
  AUTO.batch = { n: 0, of: todo.length }; render();
  for (const t of todo) {
    if (!S.tickets[t.id]) continue;
    if (AUTO.batch.stop) break;
    try { UI.busy['ai' + t.id] = true; await analyzeCore(t, {}); AUTO.hist.push(Date.now()); }
    catch (e) { toast(`${esc(tRef(t))}: ${e.message}`, 'err'); if (e.status === 429) break; }
    finally { UI.busy['ai' + t.id] = false; }
    AUTO.batch.n++; save(); softRender(); await sleep(2500);
  }
  AUTO.batch = null; save(); render(); toast('Tanda de análisis manual terminada. Revisa y aplica los cambios con los botones de cada ticket.');
}
async function analyzeCore(t, o = {}) {
  const extra = (UI.extra[t.id] || '').trim();
  const playbook = String(S.settings.pmPlaybook || '').trim().slice(0, 2500);
  const user = `Hoy es ${todayStr()}.\n\nEQUIPO INFERENCE (posibles encargados): ${teamNames(t).join(', ') || '(desconocido)'}\nCONTACTO DEL CLIENTE: ${contactName(t) || '(desconocido)'}\n\n${ctxTicket(t, 5200, 3200)}${extra ? '\n\n=== INFORMACIÓN EXTRA INGRESADA MANUALMENTE POR EL PM ===\n' + extra.slice(0, 2500) : ''}${playbook ? '\n\n=== CRITERIOS DE GESTIÓN APROBADOS POR EL ADMINISTRADOR ===\n' + playbook : ''}\n\n${o.instruction ? 'Instrucción adicional: ' + o.instruction.slice(0, 500) + '\n\n' : ''}${SCHEMA_TICKET}\n\nRegla: presenta recomendaciones y borradores únicamente. No apliques cambios ni des por cumplidos pasos.`;
  const d = parseJSON(await ai(SYS, user, { tries: 1, module: 'ticket' }));
  t.ai = { ts: Date.now(), upd: t.updatedAt || '', slk: t.lastSlackTs || '0', auto: false, data: d };
  save();
  return d;
}
function gapDigest() {
  const key = 'gapsday:' + isoDay(new Date());
  if (S.notified[key]) return;
  const list = Object.values(S.tickets).filter(t => !t.zdClosed && gapsOf(t).length);
  if (!list.length) return;
  alertOnce(key, '', 'faltan', `${list.length} ticket(s) con datos por completar (fecha de cierre, encargado, siguiente paso…): ${list.slice(0, 5).map(t => tRef(t)).join(', ')}${list.length > 5 ? '…' : ''}. Mira la columna «Faltan» en el dashboard.`);
}
async function briefAI(list) {
  UI.busy.brief = true; render();
  try {
    const line = t => { const ns = nextStep(t), w = whoOf(t), dv = deliveryOf(t), a = t.ai && t.ai.data; return `${esc(tRef(t))} | ${kindOf(t).toUpperCase()} | ${t.client || '-'} | ${statusOf(t)} | ${trunc(sumOf(t).text || t.subject, 150)} | siguiente: ${ns ? ns.text + ' (' + OWN[ns.owner] + (ns.due ? ', ' + fmtDue(ns.due) : '') + ')' : 'sin definir'} | encargados: ${w.names.join(', ') || '—'} | entrega: ${dv ? fmtDue(dv.date) : 'sin fecha'} | faltan: ${allGaps(t).join('; ') || '—'}`; };
    const txt = await ai('Eres el asistente de un Project Manager de Inference Labs9. Con las líneas de sus tickets redacta en español, breve y accionable: 1) «Prioridades de hoy» (máx 5, en orden, con #ticket y por qué), 2) «Riesgos», 3) «Qué hay que pedir o completar» (datos faltantes, a quién). No inventes datos.', `Hoy es ${todayStr()}.\n` + list.slice(0, 40).map(line).join('\n'), { json: false });
    UI.brief = { text: txt.trim(), at: Date.now() };
  } catch (e) { toast('IA: ' + e.message, 'err'); }
  UI.busy.brief = false; render();
}
/* ---------- firmas: qué escribió la IA, qué escribió una persona y quién lo dio por bueno ---------- */
function stampSig(t, k, extra) { t.sig = t.sig || {}; t.sig[k] = { by: meName(), at: Date.now(), ...(extra || {}) }; }
function sigLine(t, k) { const g = (t.sig || {})[k]; return g && g.by ? `<div class="muted sm" style="margin-top:3px">✍ Fijado por ${esc(prettyUser(g.by))} · ${ago(g.at)}</div>` : ''; }
function sumOf(t) {
  const m = t.sumManual;
  if (m && m.text) return { text: m.text, src: 'manual', by: m.by, at: m.at };
  const a = t.ai && t.ai.data, tx = a && a.resumen ? String(a.resumen) : '', sg = (t.sig || {}).resumen;
  if (tx && sg && sg.h === hid(tx)) return { text: tx, src: 'firmado', by: sg.by, at: sg.at };
  return { text: tx, src: tx ? 'ia' : '', by: 'IA', at: t.ai && t.ai.ts };
}
function sumActions(t) {
  const sm = sumOf(t), ed = canEdit();
  if (!sm.text) return ed ? `<div style="margin-top:6px"><button class="btn sm" data-act="sumEdit" data-id="${t.id}">${ic('edit', 12)} Escribir el resumen a mano</button></div>` : '';
  const who = sm.src === 'manual' ? `✍ Editado por <b>${esc(prettyUser(sm.by))}</b> · ${ago(sm.at)}` : sm.src === 'firmado' ? `✓ Firmado por <b>${esc(prettyUser(sm.by))}</b> · ${ago(sm.at)}` : '✦ Redactado por IA · sin firmar';
  return `<div class="row wrap sm" style="margin-top:6px"><span class="muted">${who}</span>${ed ? `<button class="btn sm" data-act="sumEdit" data-id="${t.id}">${ic('edit', 12)} Editar</button>${sm.src === 'ia' ? `<button class="btn sm" data-act="sumSign" data-id="${t.id}" title="Dar por bueno el texto de la IA">${ic('check', 12)} Firmar</button>` : ''}${sm.src === 'manual' ? `<button class="btn sm" data-act="sumReset" data-id="${t.id}">Volver al texto de la IA</button>` : ''}` : ''}</div>`;
}

/* ---------- responsable técnico: lectura de Slack (sin IA) ---------- */
const TECH_STOP = new Set(['equipo', 'cliente', 'clientes', 'todos', 'todas', 'nadie', 'pendiente', 'tbd', 'soporte', 'area', 'proveedor', 'inference', 'la', 'el', 'los', 'las', 'un', 'una', 'por', 'quien', 'alguien', 'definir', 'mi', 'su', 'este', 'esta', 'ese', 'esa', 'ya', 'ahora']);
const TECH_KW = /responsable(?:\s+t[eé]cnic[oa])?|a cargo|encargad[oa]|se encarga|se hace cargo|asignad[oa] a|lo ve(?![\wáéíóúñ])|lo ver[aá](?![\wáéíóúñ])|lo toma(?![\wáéíóúñ])|lo tomar[aá](?![\wáéíóúñ])|lo lleva(?![\wáéíóúñ])/gi;
const TECH_NAME = "(@[\\wáéíóúñÁÉÍÓÚÑ.'-]+(?:\\s+[A-ZÁÉÍÓÚÑ][\\wáéíóúñÁÉÍÓÚÑ.'-]*){0,2}|[A-ZÁÉÍÓÚÑ][\\wáéíóúñÁÉÍÓÚÑ.'-]+(?:\\s+(?:(?:de\\s+(?:la\\s+)?|del\\s+)?[A-ZÁÉÍÓÚÑ][\\wáéíóúñÁÉÍÓÚÑ.'-]*)){0,2})";
const TECH_RX_AFTER = new RegExp('^' + TECH_NAME), TECH_RX_BEFORE = new RegExp(TECH_NAME + '\\s*$');
const TECH_FILL_A = /^\s*(?:(?:es|ser[aá]|queda|qued[oó]|como|de|del|el|la|nuevo|nueva|ahora|t[eé]cnic[oa])(?![\wáéíóúñ])|[:=\-–—,])\s*/i;
const TECH_FILL_B = /\s*(?:(?<![\wáéíóúñ])(?:es|ser[aá]|queda|qued[oó]|como|el|la|nuevo|nueva|ahora|se)|[:=\-–—,])\s*$/i;
function techClean(raw) {
  let n = String(raw || '').replace(/^@/, '').replace(/[.,;:]+$/, '').trim();
  const first = norm(n.split(/\s+/)[0]);
  if (!n || n.length < 2 || TECH_STOP.has(first)) return '';
  return n;
}
/* Busca en los mensajes de Slack quién es nombrado responsable. Devuelve las menciones, la más reciente primero. */
function techCandidates(t, msgs) {
  const out = [];
  for (const m of (msgs || C.slack[t.id] || [])) {
    const text = String(m.text || '');
    for (const k of text.matchAll(TECH_KW)) {
      let after = text.slice(k.index + k[0].length, k.index + k[0].length + 80), before = text.slice(Math.max(0, k.index - 70), k.index), prev;
      do { prev = after; after = after.replace(TECH_FILL_A, ''); } while (after !== prev);
      do { prev = before; before = before.replace(TECH_FILL_B, ''); } while (before !== prev);
      after = after.trimStart(); before = before.trimEnd();
      const a = after.match(TECH_RX_AFTER), b = before.match(TECH_RX_BEFORE);
      const name = techClean(a ? a[1] : b ? b[1] : '');
      if (name) out.push({ name, ts: m.ts, at: m.at, user: m.user, text, kw: k[0] });
    }
  }
  return out.sort((x, y) => parseFloat(y.ts) - parseFloat(x.ts));
}

const SYS_TECH = `Lees el canal interno de Slack de un proyecto de Inference Labs9 y determinas quién es HOY el RESPONSABLE TÉCNICO: la persona del equipo que ejecuta o implementa el trabajo técnico. Reglas: 1) Gana la asignación EXPLÍCITA más reciente; si alguien dice que ahora lo ve otra persona, esa reemplaza a la anterior aunque la primera aparezca más veces. 2) Quien solo da seguimiento, es PM o comercial, o es del cliente, no es responsable técnico salvo que se le asigne lo técnico. 3) Saludos, «cc», preguntas o menciones sueltas no son asignaciones. 4) Si dos personas comparten el trabajo, devuelve la principal y menciona la otra en "dudas". 5) No inventes: si no hay una asignación clara, deja el nombre vacío con confianza baja. Si el nombre coincide con alguien del EQUIPO, escríbelo como en el EQUIPO. Responde SOLO con un objeto JSON válido.`;
const techOf = t => t.tech || { name: '' };
const allTechNames = () => [...new Set(Object.values(S.tickets).map(t => techOf(t).name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
function setTech(t, name, src, o = {}) {
  name = String(name || '').trim();
  const cur = t.tech, now = Date.now();
  const prev = (cur && cur.name && norm(cur.name) !== norm(name) ? [cur.name, ...(cur.prev || [])] : (cur && cur.prev) || []).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
  if (!name) { t.tech = { name: '', src: '', by: meName(), at: now, ts: now, ev: '', conf: '', basis: '0', prev }; return; }
  t.tech = { name, src, by: src === 'manual' ? meName() : src === 'ia' ? 'IA' : 'Slack', at: now, ts: now, ev: o.ev || '', conf: o.conf || '', basis: o.basis || t.lastSlackTs || '0', prev };
  if (cur && cur.name && norm(cur.name) !== norm(name) && src !== 'manual') alertOnce(`tech:${t.id}:${hid(norm(name))}`, t.id, 'avance', `${esc(tRef(t))} · Responsable técnico: ${name} (antes ${cur.name})${src === 'slack' ? ' · según Slack, sin verificar' : ''}`);
}
/* Lectura barata (sin IA) de los mensajes ya cargados. Nunca pisa lo fijado a mano; la IA solo se pisa con mensajes más nuevos que su lectura. */
function autoTech(t, force) {
  const x = t.tech;
  if (!force && x && x.src === 'manual') return false;
  const c = techCandidates(t); if (!c.length) return false;
  const best = c[0];
  if (!force && x && x.src === 'ia' && parseFloat(best.ts) <= parseFloat(x.basis || 0)) return false;
  if (x && x.name && norm(x.name) === norm(best.name) && x.src !== 'ia') return false;
  const distinct = new Set(c.map(z => norm(z.name))).size;
  setTech(t, best.name, 'slack', { ev: `[${fmtTS(best.at)}] ${best.user}: ${trunc(best.text, 170)}`, conf: distinct > 1 ? 'baja' : 'media', basis: best.ts });
  return true;
}
const needsTech = t => !!t.slackId && !(t.tech && t.tech.src === 'manual') && !(t.techTry && parseFloat(t.techTry.basis) >= parseFloat(t.lastSlackTs || 0)) && (!t.tech || !t.tech.name || t.tech.src === 'slack' || parseFloat(t.tech.basis || 0) < parseFloat(t.lastSlackTs || 0));
/* Lectura cuidadosa con IA: trae más historial del canal y le pasa las frases de asignación + lo más reciente */
async function techAI(t, { apply = true } = {}) {
  if (!t.slackId) throw new Error('Este ticket no tiene canal de Slack vinculado');
  const d = await api('/slack/history?channel=' + encodeURIComponent(t.slackId) + '&limit=250');
  if (d.missing) throw new Error('No se pudo leer el canal de Slack');
  const users = d.users || {};
  const msgs = d.messages.filter(m => !/channel_join|channel_leave/.test(m.subtype)).map(m => ({ ts: m.ts, at: new Date(parseFloat(m.ts) * 1000).toISOString(), user: users[m.user] || m.username || 'Usuario de Slack', text: slackText(m.text, users) }));
  if (!msgs.length) throw new Error('El canal no tiene mensajes');
  const KW = /responsab|encarg|a cargo|asign|lo ve\b|lo ver|lo toma|lo lleva|reemplaz|pasa a|desde hoy|t[eé]cnic|desarroll|consultor/i;
  const keep = new Set(msgs.filter(m => KW.test(m.text)).slice(-30).map(m => m.ts)); msgs.slice(-12).forEach(m => keep.add(m.ts));
  const lines = msgs.filter(m => keep.has(m.ts)).map(m => `[${fmtTS(m.at)}] ${m.user}: ${m.text.slice(0, 500)}`).join('\n').slice(-7500);
  const schema = 'Esquema JSON: {"responsable_tecnico":"nombre y apellido, o vacío si no se puede saber","confianza":"alta|media|baja","evidencia":"frase corta del mensaje que lo indica, con su fecha","cambios":[{"nombre":"","fecha":"YYYY-MM-DD","nota":"asignó|reasignó|dejó"}],"dudas":"por qué hay duda, si la hay"}';
  const o = parseJSON(await ai(SYS_TECH, `Hoy es ${todayStr()}.\nEQUIPO INFERENCE conocido: ${teamNames(t).join(', ') || '(desconocido)'}\nContacto del cliente: ${contactName(t) || '(desconocido)'}\nAgente en Zendesk: ${agentName(t) || '(sin asignar)'}\nResponsable que muestra hoy la web: ${techOf(t).name || '(ninguno)'}\n\n=== MENSAJES DEL CANAL ${t.slackName} (orden cronológico) ===\n${lines}\n\n${schema}`, { tries: 1, module: 'ticket' }));
  const basis = msgs[msgs.length - 1].ts, name = String(o.responsable_tecnico || '').trim();
  const res = { name, conf: String(o.confianza || '').toLowerCase(), ev: String(o.evidencia || '').slice(0, 260), cambios: Array.isArray(o.cambios) ? o.cambios.slice(-5) : [], dudas: String(o.dudas || '').slice(0, 260), basis };
  if (!name) t.techTry = { basis, at: Date.now() };
  if (apply && name && !(t.tech && t.tech.src === 'manual')) setTech(t, name, 'ia', { ev: res.ev, conf: res.conf, basis });
  return res;
}
function techCell(t) {
  const x = t.tech; if (!isAdmin() && x && x.src === 'ia') return `<span class="muted">Asignación pendiente de validación del administrador</span>`;
  const btn = canAssignTech() ? `<button class="ibtn" data-act="techEdit" data-id="${t.id}" title="Asignar o confirmar responsable técnico">${ic('edit', 13)}</button>` : '';
  if (!x || !x.name) return `<span class="muted">${t.slackId ? 'sin detectar' : '—'}</span>${btn}`;
  const src = { manual: ['✍', `Fijado por ${prettyUser(x.by)}`], ia: ['✦', 'Leído por IA' + (x.conf ? ' · confianza ' + x.conf : '') + ' · sin confirmar'], slack: ['#', 'Detectado por regla en Slack · sin verificar'] }[x.src] || ['', ''];
  const warn = x.src !== 'manual' && x.conf === 'baja' ? ' <span class="gap hot" title="Aparecen varios nombres en Slack: confírmalo o relee con IA">¿varios?</span>' : '';
  return `<div><b>${esc(x.name)}</b> <span class="tbadge" title="${esc(src[1] + (x.ev ? '\n' + x.ev : ''))}">${src[0]}</span>${warn}${btn}</div>${x.prev && x.prev.length ? `<div class="muted sm" title="Anteriores: ${esc(x.prev.join(', '))}">antes: ${esc(x.prev[0])}</div>` : ''}`;
}
function techModal(tid) {
  if (!canAssignTech()) return toast('Solo el administrador o el responsable de Tecnología puede asignar al responsable técnico.', 'err');
  const t = S.tickets[tid]; if (!t) return;
  const x = techOf(t), cands = techCandidates(t).slice(0, 8), res = (UI.techRes || {})[tid], busy = UI.busy['tech' + tid];
  const srcTxt = { manual: `fijado por ${prettyUser(x.by)}`, ia: 'leído por IA, sin confirmar', slack: 'detectado por regla en Slack, sin verificar' }[x.src] || '';
  openModal(`<div class="row sp"><h2>Responsable técnico · ${esc(tRef(t))}</h2><button class="btn" data-act="closeModal">Cerrar</button></div>
    <p class="muted sm">${esc(trunc(t.subject, 90))}${t.slackName ? ' · #' + esc(t.slackName) : ' · sin canal de Slack vinculado'} · Solo Tecnología o administrador puede confirmar la asignación.</p>
    <div class="aibox"><h4>Ahora</h4>${x.name ? `<b>${esc(x.name)}</b> <span class="muted sm">· ${esc(srcTxt)} · ${ago(x.at)}</span>${x.ev ? `<div class="muted sm" style="margin-top:4px">${esc(x.ev)}</div>` : ''}${x.prev && x.prev.length ? `<div class="muted sm">Antes: ${x.prev.map(esc).join(', ')}</div>` : ''}` : '<span class="muted">Sin responsable técnico.</span>'}</div>
    <label class="lb">Escribirlo a mano (queda firmado con tu nombre)</label>
    <div class="row"><input type="text" id="tech_name" list="dl_tech" value="${esc(x.name || '')}" placeholder="Nombre y apellido"><datalist id="dl_tech">${teamNames(t).map(n => `<option value="${esc(n)}">`).join('')}</datalist><button class="btn pri" data-act="techSave" data-id="${esc(tid)}">Guardar</button></div>
    <div class="row wrap" style="margin-top:10px">${x.name && x.src !== 'manual' ? `<button class="btn" data-act="techConfirm" data-id="${esc(tid)}">${ic('check', 14)} Confirmar «${esc(trunc(x.name, 24))}»</button>` : ''}
      <button class="btn" data-act="techRule" data-id="${esc(tid)}" title="Lee los mensajes ya cargados, sin IA">${ic('refresh', 14)} Releer Slack (sin IA)</button>
      ${isAdmin() ? `<button class="btn" data-act="techRead" data-id="${esc(tid)}" title="Trae más historial del canal y lo analiza: 1 llamada de IA" ${!t.slackId || busy ? 'disabled' : ''}>${ic('spark', 14)} ${busy ? 'Leyendo…' : 'Releer con IA (1 llamada)'}</button>` : ''}
      ${x.name ? `<button class="btn danger" data-act="techClear" data-id="${esc(tid)}">Dejar vacío</button>` : ''}</div>
    ${isAdmin() && res ? `<div class="aibox" style="margin-top:12px;border-color:#d6e4f2;background:#f8fbfe"><h4>La IA propone</h4>${res.name ? `<b>${esc(res.name)}</b> <span class="muted sm">· confianza ${esc(res.conf || '?')}</span>` : '<span class="muted">No encontró una asignación clara.</span>'}${res.ev ? `<div class="sm" style="margin-top:4px">${esc(res.ev)}</div>` : ''}${res.cambios.length ? `<div class="muted sm" style="margin-top:4px">Cambios: ${res.cambios.map(c => esc(`${c.nombre || '?'} (${c.fecha || '?'} ${c.nota || ''})`)).join(' → ')}</div>` : ''}${res.dudas ? `<div class="sm" style="margin-top:4px;color:var(--amber)">Dudas: ${esc(res.dudas)}</div>` : ''}${res.name ? `<div style="margin-top:8px"><button class="btn sm pri" data-act="techApply" data-id="${esc(tid)}">Usar este (queda como «leído por IA»)</button> <button class="btn sm" data-act="techApply" data-id="${esc(tid)}" data-sign="1">Usar y firmar</button></div>` : ''}</div>` : ''}
    <h4 style="margin:16px 0 6px">Frases de «responsable / a cargo» en Slack (la más reciente primero)</h4>
    ${cands.length ? cands.map((c, i) => `<div class="aiitem"><div class="tx"><b>${esc(c.name)}</b> <span class="muted sm">${fmtTS(c.at)} · ${esc(c.user)}</span><div class="sm">${esc(trunc(c.text, 220))}</div></div><button class="btn sm" data-act="techUse" data-id="${esc(tid)}" data-i="${i}">Usar</button></div>`).join('') : '<div class="muted">No hay frases de ese tipo en los últimos mensajes cargados.</div>'}`);
}

/* ---------- IA bajo demanda: el botón «Actualizar con IA…» ---------- */
const AI_ACTS = [
  ['analyze', 'Analizar y recomendar', 'Lee Zendesk + Slack y propone resumen, siguientes pasos y faltantes. No aplica cambios.', 'ticket(s)'],
  ['tech', 'Responsable técnico', 'Lee el canal de Slack y detecta quién está a cargo hoy, contando reasignaciones. No toca los fijados a mano.', 'ticket(s) con Slack'],
  ['brief', 'Prioridades de hoy', 'Resumen global: qué atender primero, riesgos y qué pedir.', '1 llamada'],
  ['owed', 'Cómo subsanar lo pendiente', 'Una sugerencia por cada punto de «Por resolver».', '1 llamada'],
  ['daily', 'Redactar el update del día', 'Texto de cierre del día, listo para copiar.', '1 llamada'],
];
function currentScope() {
  const v = UI.route.v;
  if (v === 'ticket' && S.tickets[UI.route.id]) return { label: `Ticket ${tRef(S.tickets[UI.route.id])}`, list: [S.tickets[UI.route.id]] };
  if (v === 'status') return { label: 'Status del cliente', list: statusList().list };
  if (v === 'owed') return { label: 'Por resolver (todos los abiertos)', list: Object.values(S.tickets).filter(t => !t.zdClosed) };
  if (v === 'daily') return { label: 'Resumen del día', list: dailyRows().map(r => r.t) };
  if (v === 'portfolio') { const projects = portfolioAIProjects(); return { label: portfolioScopeLabel(projects), list: projects.flatMap(p => p.tickets) }; }
  const d = curDash(); return { label: d ? d.name : 'Todos los tickets', list: filterTickets(d ? d.filters : UI.fAll) };
}
function aiPlan() {
  const M = UI.aiMenu, all = M.ids.map(id => S.tickets[id]).filter(Boolean).filter(t => !t.zdClosed);
  const analyze = all.filter(t => hasContent(t) && (M.scope === 'todos' || !aiFresh(t))).slice(0, 5);
  const tech = all.filter(t => t.slackId && !(t.tech && t.tech.src === 'manual') && (M.scope === 'todos' || needsTech(t))).slice(0, 5);
  const calls = (M.acts.analyze ? analyze.length : 0) + (M.acts.tech ? tech.length : 0) + ['brief', 'owed', 'daily'].filter(k => M.acts[k]).length;
  return { all, analyze, tech, calls };
}
function openAiMenu() {
  const M = UI.aiMenu, P = aiPlan(), use = C.aiUse && C.aiUse.day === isoDay(new Date()) ? C.aiUse.n : 0;
  const cnt = k => k === 'analyze' ? ` · ${P.analyze.length} ticket(s)` : k === 'tech' ? ` · ${P.tech.length} ticket(s)` : ' · 1 llamada';
  const act = a => `<label class="aiact"><input type="checkbox" data-ch="aiMenuAct" data-k="${a[0]}" ${M.acts[a[0]] ? 'checked' : ''}><div><b>${a[1]}</b><span class="muted sm">${cnt(a[0])}</span><div class="muted sm">${a[2]}</div></div></label>`;
  openModal(`<div class="row sp"><h2>${ic('spark', 18)} Análisis con IA · manual</h2><button class="btn" data-act="closeModal">Cerrar</button></div>
    <p class="muted">Alcance: <b>${esc(M.label)}</b> · ${P.all.length} ticket(s) abiertos. La IA solo se ejecuta al confirmar. Máximo 5 tickets por tipo de análisis y 8 consultas por hora; no aplica cambios al proyecto.</p>
    <div class="row wrap" style="gap:18px"><label class="row"><input type="radio" name="aiscope" data-ch="aiMenuScope" value="novedades" ${M.scope === 'novedades' ? 'checked' : ''}> Solo tickets con novedades</label><label class="row"><input type="radio" name="aiscope" data-ch="aiMenuScope" value="todos" ${M.scope === 'todos' ? 'checked' : ''}> Todos los del alcance</label></div>
    <div class="stack" style="margin-top:12px">${AI_ACTS.map(act).join('')}</div>
    <div class="row sp" style="margin-top:16px"><span class="muted sm">≈ <b>${P.calls}</b> llamada(s) a la IA · hoy van ${use}. Si se llega al límite gratuito, se pausa sola y puedes detenerla.</span><div class="row"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="aiRun" ${P.calls && P.calls <= aiQuotaRemaining() ? '' : 'disabled'}>Ejecutar</button></div></div>`);
}
async function aiRun() {
  const M = UI.aiMenu; if (!M || AUTO.batch) return;
  const P = aiPlan(); if (!P.calls) return;
  const remaining = aiQuotaRemaining(); if (P.calls > remaining) return toast(`Esta selección requiere ${P.calls} consultas, pero solo quedan ${remaining} disponibles esta hora. Reduce la selección o espera.`);
  AUTO.batch = { n: 0, of: P.calls, stop: false };
  closeModal(); render();
  const step = async (fn, label) => {
    if (AUTO.batch.stop) return;
    try { await fn(); } catch (e) { toast(`${label}: ${e.message}`, 'err'); if (e.status === 429) AUTO.batch.stop = true; }
    AUTO.batch.n++; save(); softRender(); await sleep(1500);
  };
  if (M.acts.analyze) for (const t of P.analyze) { if (!S.tickets[t.id]) continue; UI.busy['ai' + t.id] = true; await step(async () => { await analyzeCore(t, {}); AUTO.hist.push(Date.now()); }, tRef(t)); UI.busy['ai' + t.id] = false; }
  if (M.acts.tech) for (const t of P.tech) { if (!S.tickets[t.id]) continue; UI.busy['tech' + t.id] = true; await step(async () => { (UI.techRes = UI.techRes || {})[t.id] = await techAI(t, { apply: false }); }, 'Resp. técnico ' + tRef(t)); UI.busy['tech' + t.id] = false; }
  if (M.acts.brief) await step(() => briefAI(P.all), 'Prioridades');
  if (M.acts.owed) await step(() => owedAdvice(), 'Por resolver');
  if (M.acts.daily) await step(() => ACT.dailyAI(), 'Resumen del día');
  const stopped = AUTO.batch.stop; AUTO.batch = null; save(); render();
  toast(stopped ? 'IA detenida' : 'Análisis terminado. La IA no modificó los tickets; revisa sus propuestas.');
}

function aiStrip(list) {
  if (!isAdmin()) return '';
  const a = autoStatus(), on = S.settings.autoAI, use = C.aiUse && C.aiUse.day === isoDay(new Date()) ? C.aiUse.n : 0, stale = list.filter(needsAI).length;
  return `<div class="aistrip noprint"><div class="row sp wrap"><div class="row wrap" style="gap:10px">${ic('spark', 16)}<b>Asistente IA</b>
    <span class="pill p-grey" title="La IA no se ejecuta en segundo plano">Solo bajo demanda</span>
    <span class="muted sm">${AUTO.batch ? `Trabajando ${AUTO.batch.n}/${AUTO.batch.of}…` : AUTO.cur ? `Analizando #${AUTO.cur}…` : `${stale} de ${list.length} con novedades sin analizar`}${on && a.queued ? ` · ${a.queued} en cola` : ''} · IA hoy: ${use}</span>${UI.aiErr && a.queued && on ? `<span class="muted sm" title="${esc(UI.aiErr)}" style="color:var(--amber)">⚠ ${esc(trunc(UI.aiErr, 60))}</span>` : ''}</div>
    <div class="row wrap">${canAI() ? (AUTO.batch ? `<button class="btn sm danger" data-act="aiStop">${ic('stop', 13)} Detener</button>` : `<button class="btn sm pri" data-act="aiMenu">${ic('spark', 13)} Analizar con IA…</button>`) : ''}</div></div>
    ${UI.brief ? `<div class="aibox" style="margin:10px 0 0"><div class="row sp"><h4>Prioridades (${ago(UI.brief.at)})</h4><div class="row"><button class="btn sm" data-act="copyEl" data-el="briefTxt">${ic('copy', 13)}</button><button class="btn sm" data-act="briefClose">${ic('x', 13)}</button></div></div><pre class="pre" id="briefTxt">${esc(UI.brief.text)}</pre></div>` : ''}</div>`;
}
/* Caja «Resumen y seguimiento» para la pestaña Seguimiento del ticket */
function autoBox(t) {
  if (!isAdmin()) { const manual = t.sumManual && t.sumManual.text || ''; return manual ? `<div class="sec autobox"><h3>Resumen del Project Manager</h3><p>${esc(manual)}</p></div>` : ''; }
  const sm = sumOf(t), g = allGaps(t), fresh = aiFresh(t), busy = UI.busy['ai' + t.id], on = S.settings.autoAI;
  const log = (S.log || []).filter(l => l.tid === t.id).sort((x, y) => y.at - x.at).slice(0, 5);
  return `<div class="sec autobox"><div class="row sp"><h3>${ic('spark', 15)} Resumen y seguimiento</h3><span class="muted sm">${busy ? 'Analizando…' : t.ai ? `Analizado ${ago(t.ai.ts)}${fresh ? '' : ' · hay novedades sin analizar'}` : (on ? 'Pendiente en la cola de análisis' : 'Sin analizar: la IA corre solo cuando la pides')}</span></div>
    ${sm.text ? `<p style="margin:6px 0">${esc(sm.text)}</p>` : `<div class="muted" style="margin:6px 0">${busy ? 'Actualizando el análisis…' : 'Aún no hay resumen. Pulsa «Analizar ticket» (panel derecho) cuando quieras recibir una recomendación. Nada se modifica hasta que lo confirmes.'}</div>`}
    ${sumActions(t)}
    ${g.length ? `<div class="gapbox"><b>Falta o requiere atención:</b><ul class="clean">${g.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : (sm.text ? '<div class="muted sm">No se detectan faltantes.</div>' : '')}
    ${log.length ? `<div class="muted sm" style="margin-top:8px">Últimos cambios: ${log.map(l => `<b>${esc(l.by === 'IA' ? 'IA' : prettyUser(l.by))}</b> ${esc(l.txt)} (${ago(l.at)})`).join(' · ')}</div>` : ''}</div>`;
}

/* ---------- Por resolver: lo que se debe, de quién y con ayuda de la IA ---------- */
UI.owed = { org: '', who: '', kind: '' };
const OWED_K = { venc: 'Vencido', resp: 'Responder', dato: 'Falta dato', ia: 'Detectado por IA', paso: 'Actividad' };
const OWED_ORD = { venc: 0, resp: 1, dato: 2, ia: 3, paso: 4 };
function owedRows() {
  const rows = [], now = new Date();
  for (const t of Object.values(S.tickets)) {
    if (t.zdClosed) continue;
    const ag = agentName(t) || 'Sin asignar', os = openSteps(t), ct = contactName(t) || 'Cliente';
    const add = (kind, what, who, dep, due, sid) => rows.push({ key: t.id + '|' + kind + '|' + hid(norm(what)), t, kind, what, who: who || ag, dep: dep || 'inference', due: due || '', sid });
    if (!['dt', 'sop', 'otro'].includes(kindOf(t)) && !deliveryOf(t)) add('dato', 'Falta la fecha de cierre', S.settings.dateOwner || ag);
    if (C.channels.length && !t.slackId) add('dato', 'Falta vincular el canal de Slack', ag);
    if (!os.length) add('dato', 'No hay siguiente paso registrado', ag);
    const nw = os.filter(s => !s.who).length; if (nw) add('dato', `${nw} actividad(es) sin encargado`, ag);
    if (!['dt', 'sop', 'otro'].includes(kindOf(t)) && zdHours(t) === null && !(t.rep && t.rep.hEst)) add('dato', 'Faltan las horas estimadas', ag);
    if (clientWaiting(t)) add('resp', 'El cliente espera respuesta de Inference', ag);
    const seen = new Set(rows.filter(r => r.t === t).map(r => norm(r.what)));
    aiGapsFull(t).forEach(g => { if (seen.has(norm(g.texto))) return; seen.add(norm(g.texto)); const cli = /cliente/i.test(g.responsable || '') || (g.responsable && g.responsable === ct); add('ia', g.texto, cli ? (g.responsable && !/^cliente$/i.test(g.responsable) ? g.responsable : ct) : g.responsable, cli ? 'cliente' : 'inference'); });
    os.forEach(s => { const late = s.due && parseDue(s.due) < now, cli = s.owner === 'cliente'; add(late ? 'venc' : 'paso', s.text, s.who || (cli ? ct : ag), s.owner, s.due, s.id); });
  }
  return rows.sort((a, b) => OWED_ORD[a.kind] - OWED_ORD[b.kind] || (a.t.client || '').localeCompare(b.t.client || '') || String(a.t.id).localeCompare(String(b.t.id), 'es', { numeric: true }));
}
const owedFiltered = rows => rows.filter(r => (!UI.owed.org || (r.t.client || '—') === UI.owed.org) && (!UI.owed.who || r.who === UI.owed.who) && (!UI.owed.kind || r.kind === UI.owed.kind));
const owedAdv = r => (C.owedAI || {})[r.key];
function owedView() {
  const all = owedRows(), rows = owedFiltered(all), ed = canAI();
  const orgs = [...new Set(all.map(r => r.t.client || '—'))].sort(), whos = [...new Set(all.map(r => r.who))].sort();
  const cnt = k => all.filter(r => r.kind === k).length;
  const chip = (v, l, n) => `<button class="chip ${UI.owed.kind === v ? 'on' : ''}" data-act="owedF" data-k="kind" data-v="${v}">${l}${n !== undefined ? ` <b>${n}</b>` : ''}</button>`;
  const sel = (k, arr, label) => `<select data-ch="owedSel" data-k="${k}" style="max-width:240px"><option value="">${label}</option>${arr.map(x => `<option value="${esc(x)}" ${UI.owed[k] === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const open = Object.values(S.tickets).filter(t => !t.zdClosed), stale = open.filter(needsAI).length;
  const body = rows.length ? `<table class="tb"><thead><tr><th></th><th>Ticket</th><th>Organización</th><th>Responsable de subsanar</th><th>Qué se debe</th><th>Vence</th>${isAdmin() ? '<th>Ayuda de la IA</th>' : ''}</tr></thead><tbody>${rows.map(r => {
    const a = owedAdv(r), t = r.t;
    return `<tr><td>${r.sid ? `<input type="checkbox" data-ch="stepDone" data-id="${t.id}" data-sid="${r.sid}" title="Marcar como hecho">` : ''}</td>
      <td class="click" data-act="openTicket" data-id="${t.id}">${tagOf(t)} <b>${esc(tRef(t))}</b><div class="sm">${esc(trunc(t.subject, 60))}</div></td>
      <td>${esc(t.client || '—')}</td>
      <td><b>${esc(r.who)}</b><div>${ownP(r.dep)}</div></td>
      <td><span class="gap ${r.kind === 'venc' || r.kind === 'resp' ? 'hot' : ''}">${OWED_K[r.kind]}</span> ${esc(r.what)}</td>
      <td class="nw">${(h => r.sid ? editBtn(t.id, r.sid, h, 'Cambiar la fecha') : /fecha de cierre/.test(r.what) ? editBtn(t.id, 'close', 'Poner fecha') : /siguiente paso/.test(r.what) ? editBtn(t.id, 'new', 'Agregar') : h)(r.due ? `<span class="${r.kind === 'venc' ? 'late' : ''}">${esc(fmtDue(r.due))}</span>` : `<span class="muted">${r.sid ? 'sin fecha' : '—'}</span>`)}</td>
      ${isAdmin() ? `<td class="sm">${a ? `${esc(a.accion)}${a.resp && a.resp !== r.who ? `<div class="muted">Sugiere: ${esc(a.resp)}</div>` : ''}` : '<span class="muted">—</span>'}</td>` : ''}</tr>`;
  }).join('')}</tbody></table>` : `<div class="empty">${all.length ? 'Nada con estos filtros.' : 'Nada pendiente por subsanar. 🎉'}</div>`;
  return `<div class="page"><h1>Por resolver</h1><p class="lead">Lo que se debe en cada ticket, quién tiene que resolverlo y qué falta. Se alimenta de Zendesk, las actividades abiertas y los acuerdos registrados.</p>
    <div class="fbar" style="margin-bottom:10px">${chip('', 'Todo', all.length)}${chip('venc', 'Vencido', cnt('venc'))}${chip('resp', 'Responder', cnt('resp'))}${chip('dato', 'Faltan datos', cnt('dato'))}${isAdmin() ? chip('ia', 'Detectado por IA', cnt('ia')) : ''}${chip('paso', 'Actividades', cnt('paso'))}</div>
    <div class="row wrap" style="margin-bottom:14px">${sel('org', orgs, 'Todas las organizaciones')}${sel('who', whos, 'Todos los responsables')}
      ${isAdmin() ? `<button class="btn pri" data-act="owedAI" ${UI.busy.owed || !ed || !rows.length ? 'disabled' : ''}>${ic('spark', 14)} ${UI.busy.owed ? 'Pensando…' : 'IA: cómo subsanarlo'}</button><button class="btn" data-act="owedBatch" ${AUTO.batch || !ed ? 'disabled' : ''} title="Lee Zendesk y Slack de los tickets con novedades para detectar lo que falta">${ic('refresh', 14)} ${AUTO.batch ? `Analizando ${AUTO.batch.n}/${AUTO.batch.of}…` : `Actualizar análisis${stale ? ` (${stale})` : ''}`}</button>` : ''}
      <button class="btn" data-act="owedCopy">${ic('copy', 14)} Copiar lista</button><button class="btn" data-act="owedCopyBy">${ic('copy', 14)} Copiar por responsable</button></div>
    ${body}</div>`;
}
const owedLine = r => `${esc(tRef(r.t))} · ${r.t.client || '-'} · ${r.t.subject} — ${OWED_K[r.kind]}: ${r.what}${r.due ? ' (vence ' + fmtDue(r.due) + ')' : ''}`;
function owedText(by) {
  const rows = owedFiltered(owedRows());
  if (!by) return rows.map(r => `${r.who} | ${owedLine(r)}`).join('\n');
  const g = {}; rows.forEach(r => (g[r.who] = g[r.who] || []).push(r));
  return Object.keys(g).sort().map(w => `${w} (${g[w].length})\n` + g[w].map(r => '  - ' + owedLine(r)).join('\n')).join('\n\n');
}
async function owedAdvice() {
  const rows = owedFiltered(owedRows()).slice(0, 40); if (!rows.length) return;
  UI.busy.owed = true; render();
  try {
    const line = (r, i) => `${i + 1} | ${esc(tRef(r.t))} ${kindOf(r.t).toUpperCase()} | ${r.t.client || '-'} | estado: ${statusOf(r.t)} | contexto: ${trunc(sumOf(r.t).text || r.t.subject, 140)} | tipo: ${OWED_K[r.kind]} | responsable actual: ${r.who} (${OWN[r.dep] || r.dep}) | ${r.what}${r.due ? ' | vence ' + r.due : ''}`;
    const team = [...new Set(Object.values(S.tickets).flatMap(teamNames))].slice(0, 20).join(', ');
    const txt = await ai('Eres el asistente de un Project Manager de Inference Labs9 (implementaciones y evolutivos sobre Zendesk, Slack y Five9). Para cada punto adeudado indica en UNA frase, en español y accionable, qué hacer exactamente para subsanarlo (a quién pedir qué, qué registrar, qué responder). Si el responsable actual no es el adecuado propón otro del EQUIPO o «Cliente». No inventes datos. Devuelve solo JSON: {"items":[{"n":1,"accion":"...","responsable":"nombre o vacío si el actual es correcto"}]}', `Hoy es ${todayStr()}.\nEQUIPO: ${team || '(desconocido)'}\n\n` + rows.map(line).join('\n'), { json: true });
    const d = parseJSON(txt); C.owedAI = C.owedAI || {};
    (d.items || []).forEach(x => { const r = rows[(parseInt(x.n, 10) || 0) - 1]; if (r && x.accion) C.owedAI[r.key] = { accion: String(x.accion).slice(0, 300), resp: String(x.responsable || '').slice(0, 60), at: Date.now() }; });
    save(); toast('La IA sugirió cómo subsanar ' + (d.items || []).length + ' punto(s)');
  } catch (e) { toast('IA: ' + e.message, 'err'); }
  UI.busy.owed = false; render();
}

/* ---------- selector rápido de modelo (barra superior) ---------- */
async function loadAiModels(quiet) {
  if (!isOwner() || !configured() || !hasAnyAI() || (C.health && !C.health.ai)) return;
  try {
    C.aiModels = await api('/ai/models');
    save(); render();
    const pv = S.settings.aiProvider || 'auto';
    const selected = pv === 'gemini' ? String(S.settings.geminiModel || '').trim() : pv === 'groq' ? String(S.settings.groqModel || '').trim() : '';
    const available = pv !== 'auto' && selected && Array.isArray(C.aiModels[pv]) ? C.aiModels[pv] : [];
    if (selected && available.length && !available.includes(selected)) {
      toast(`El modelo guardado ${selected} no aparece entre los modelos disponibles para esta llave. No lo cambié automáticamente; selecciona uno de la lista.`, 'err');
    } else if (!quiet) toast(`Modelos: ${C.aiModels.gemini.length} Gemini · ${C.aiModels.groq.length} Groq`);
  } catch (e) { if (!quiet) toast(e.status === 404 ? 'Tu Worker es antiguo: sube el worker.js de esta versión.' : e.message, 'err'); }
}
function aiPickerHTML() {
  if (!configured() || !canAI(moduleForRoute()) || (C.health && !C.health.ai)) return '';
  const s = S.settings, M = C.aiModels, pv = s.aiProvider || 'auto';
  const cur = pv === 'auto' ? 'auto' : pv + '|' + (s[pv + 'Model'] || '');
  const o = (v, l) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  let opts = o('auto', 'Automático');
  const has = new Set(['auto']);
  const add = (p, arr, nm) => { if (!arr || !arr.length) return; opts += `<optgroup label="${nm}">` + o(p + '|', nm + ' · automático') + arr.map(m => o(p + '|' + m, m)).join('') + '</optgroup>'; has.add(p + '|'); arr.forEach(m => has.add(p + '|' + m)); };
  if (M) { add('gemini', M.gemini, 'Gemini'); add('groq', M.groq, 'Groq'); }
  if (!has.has(cur)) opts += o(cur, (cur.replace('|', ' · ') || cur) + (M ? ' · no aparece en la lista actual' : ' · lista pendiente'));
  return `<label class="aipick" title="Modelo de IA preferido. Si no responde, contesta otro proveedor.">${ic('spark', 13)}<select data-ch="aiQuick">${opts}</select>${M ? '' : `<button class="btn sm" data-act="aiModels" title="Cargar modelos disponibles">${ic('refresh', 12)}</button>`}</label>`;
}

/* =====================================================================
   ACCIONES
   ===================================================================== */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { } ta.remove(); }
  toast('Copiado');
}
function download(name, text, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const T_ = id => S.tickets[id];
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? s : '';
function pushStep(t, type, x, src) {
  const text = String(x.texto || '').trim(); if (!text) return false;
  if ((t.steps || []).some(s => norm(s.text) === norm(text))) return false;
  const owner = x.responsable === 'cliente' ? 'cliente' : 'inference';
  const ia = /^IA/.test(src || '');
  const who = String(x.encargado || '').trim() || (owner === 'cliente' ? contactName(t) : agentName(t));
  t.steps.push({ id: ia ? 'ia_' + hid(norm(text)) : uid(), type, text, owner, due: validDate(x.vence), start: '', area: String(x.area || '').trim(), who, done: false, src, by: ia ? 'IA' : meName() });
  return true;
}

const ACT = {
  doLogin: async () => {
    AUTO.fail = {}; AUTO.next = 0;
    const url = DEFAULT_WORKER_URL || String((($('#lg_url') || {}).value || S.settings.workerUrl || '')).trim().replace(/\/+$/, ''), user = $('#lg_user').value.trim(), pass = $('#lg_pass').value, rem = $('#lg_rem').checked;
    UI.loginForm = { url, user };
    if (!url || !user || !pass) { UI.loginMsg = DEFAULT_WORKER_URL ? 'Completa usuario y contraseña.' : 'El administrador debe configurar la URL del Worker una sola vez en config.js.'; return render(); }
    const btn = $('#lg_btn'); btn.disabled = true; btn.textContent = 'Entrando…';
    try { await login(url, user, pass, rem); }
    catch (e) { UI.loginMsg = e.message; return render(); }
    UI.loginMsg = ''; render(); startTimers();
    const verified = await loadMe({ defer: true });
    if (!verified) { logout('No se pudo verificar tu cuenta con el servidor. Inicia sesión nuevamente.'); return; }
    if (C.me.mustChange) return render();
    if (!canViewModule(moduleForRoute())) UI.route = { v: homeRoute(), id: 'all' };
    await loadHealth(); loadAiModels(true);
    if (canSyncShared()) await syncShared();
    purgeForbidden(); softRender();
    startTimers(); await syncAll(true);
  },
  logout: () => { if (confirm('¿Cerrar sesión? Tus datos quedan en el servidor y se borran de este navegador.')) logoutClean(); },
  nav: d => go(d.v, d.id),
  backView: () => { const id = UI.route.id, f = UI.from[id]; navBack(id); if (f) UI.from[id] = f; render(); },
  bell: () => { UI.bell = !UI.bell; render(); },
  alertGo: d => { const a = S.notifications.find(x => x.id === d.aid); if (a) a.read = true; save(); UI.bell = false; if (a && a.kind === 'canal') return go('slackSearch'); d.id && S.tickets[d.id] ? go('ticket', d.id) : go(a && a.kind === 'cal' ? 'cal' : 'daily'); },
  alertsRead: () => { S.notifications.forEach(a => a.read = true); save(); render(); },
  openTicket: async d => {
    $('#modal').innerHTML = '';
    if (d.tab) UI.tab[d.id] = d.tab;
    const t = S.tickets[String(d.id)];
    if (!t) return toast('El ticket ya no está disponible. Actualiza Mis tickets.', 'err');
    if (!isAdmin() && t.slackId && canReadSlackData()) {
      try { await refreshSlack(t); }
      catch (e) {
        if (e.status === 403) { await syncShared(true).catch(() => {}); render(); return toast('Ya no tienes acceso al canal Slack asociado a este ticket.', 'err'); }
        return toast('No se pudo validar la conexión Slack: ' + e.message, 'err');
      }
    }
    go('ticket', d.id); render();
  },
  calNav: d => { const c = UI.cal, n = +d.n; if (!n) { c.y = new Date().getFullYear(); c.m = new Date().getMonth(); } else { const x = new Date(c.y, c.m + n, 1); c.y = x.getFullYear(); c.m = x.getMonth(); } render(); },
  calType: d => { const c = UI.cal; c.types = c.types.includes(d.t) ? c.types.filter(x => x !== d.t) : [...c.types, d.t]; render(); },
  calDay: d => { const list = calEvents(UI.cal).filter(e => e.date === d.d).sort((a, b) => KORD[a.kind] - KORD[b.kind]); openModal(`<div class="row sp"><h2>${esc(fmtDue(d.d))}</h2><button class="btn" data-act="closeModal">Cerrar</button></div><div style="margin-top:10px">${list.map(evChip).join('')}</div>`); },
  markAsked: d => { T_(d.id).dateAsked = Date.now(); save(); render(); },
  markAskedAll: () => { missingDelivery(calMissTypes()).forEach(t => { if (!t.dateAsked) t.dateAsked = Date.now(); }); save(); render(); },
  copyAskDate: () => copy(askDateMessage(missingDelivery(calMissTypes()))),
  calWho: d => { UI.cal.who = UI.cal.who === d.w ? '' : d.w; render(); },
  calClear: () => { UI.cal.who = ''; UI.cal.area = ''; render(); },
  closeTab: d => { closeRoute(d.id); render(); },
  refresh: () => { UI.forceMeta = true; syncAll(true, true); },
  refreshOne: async d => { const t = T_(d.id); if (isSlackOnlyRecord(t)) return ACT.slackOnlyRefresh(d); try { await refreshTicket(d.id, true); if (t.slackId) await refreshSlack(t); } catch (e) { toast(e.message, 'err'); } save(); render(); },
  /* dashboards */
  newFolder: () => { const n = prompt('Nombre de la carpeta (ej: Autónoma, Proyectos 2026)'); if (n && n.trim()) { S.folders.push({ id: uid(), name: n.trim(), open: true, dashboards: [] }); save(); render(); } },
  renFolder: d => { const f = S.folders.find(x => x.id === d.id), n = prompt('Nuevo nombre', f.name); if (n && n.trim()) { f.name = n.trim(); save(); render(); } },
  delFolder: d => { const f = S.folders.find(x => x.id === d.id); if (confirm(`¿Eliminar la carpeta «${f.name}» y sus ${f.dashboards.length} dashboard(s)? Los tickets no se borran.`)) { S.folders = S.folders.filter(x => x !== f); if (!findDash(UI.route.id)) UI.route.id = 'all'; save(); render(); } },
  newDash: d => { const f = S.folders.find(x => x.id === d.id), n = prompt('Nombre del dashboard'); if (n && n.trim()) { const nd = { id: uid(), name: n.trim(), filters: { types: [], q: '', status: '', client: '', owner: '', slack: '', attention: false } }; f.dashboards.push(nd); f.open = true; UI.route = { v: 'dash', id: nd.id }; save(); render(); } },
  renDash: d => { const x = findDash(d.id), n = prompt('Nuevo nombre', x.name); if (n && n.trim()) { x.name = n.trim(); save(); render(); } },
  delDash: d => { const x = findDash(d.id); if (confirm(`¿Eliminar el dashboard «${x.name}»?`)) { S.folders.forEach(f => f.dashboards = f.dashboards.filter(y => y.id !== d.id)); if (UI.route.id === d.id) UI.route.id = 'all'; save(); render(); } },
  toggleFolder: d => { const f = S.folders.find(x => x.id === d.id); f.open = !f.open; save(); render(); },
  selectDash: d => { UI.route = { v: 'dash', id: d.id }; render(); },
  purgeNow: () => { S.settings.purgeClosed = true; const ids = Object.values(S.tickets).filter(t => !zdOpen(t)).map(t => t.id); ids.forEach(purgeTicket); save(); render(); toast(`Se quitaron ${ids.length} ticket(s) cerrados`); },
  dfClear: () => { const dd = UI.route.id === 'all' ? null : findDash(UI.route.id), f = dd ? dd.filters : UI.fAll; for (const k of Object.keys(f)) f[k] = Array.isArray(f[k]) ? [] : typeof f[k] === 'boolean' ? false : ''; save(); render(); },
  dfType: d => { const dd = UI.route.id === 'all' ? null : findDash(UI.route.id), f = dd ? dd.filters : UI.fAll; f.types = f.types || []; f.types = f.types.includes(d.t) ? f.types.filter(x => x !== d.t) : [...f.types, d.t]; save(); render(); },
  /* ticket */
  ttab: async d => {
    UI.tab[d.id] = d.k; render();
    if (d.k === 'access' && !UI.ticketAcl[d.id]) await ACT.ticketAclLoad(d);
  },
  unlinkSlack: d => { if (!isAdmin()) return toast('Solo el administrador puede cambiar el canal asociado.', 'err'); const t = T_(d.id); t.slackId = ''; t.slackName = ''; t.slackManualOff = true; t.lastSlackTs = '0'; delete C.slack[d.id]; save(0, 'slack'); render(); },
  closeTicket: d => { const t = T_(d.id); if (t.readyToClose || confirm('Este ticket no figura como cerrado. ¿Generar resumen final y archivarlo de todas formas?')) closeAndArchive(d.id); },
  confirmArchive: d => confirmArchive(d.id),
  archiveOnly: d => {
    const t = T_(d.id); if (!t) return;
    if (!confirm(`¿Archivar ${tRef(t)} sin generar resumen? ${isSlackOnlyRecord(t) ? 'Podrás reabrirlo desde «Archivo de cierres».' : 'Se borrarán del navegador sus pendientes, reuniones, notas y mensajes.'}`)) return;
    archiveTicket(d.id, { text: `# ${esc(tRef(t))} — ${t.subject}\nCliente: ${t.client || '-'} · Tipo: ${kindName(t)} · Archivado: ${isoDay(new Date())}\n\nArchivado sin resumen.` });
    render(); toast(`${tRef(t)} archivado`);
  },
  closeModal: () => closeModal(),
  addStep: d => {
    const t = T_(d.id), text = $('#ns_text').value.trim(); if (!text) return toast('Escribe la descripción', 'err');
    const date = $('#ns_date').value, time = $('#ns_time').value;
    t.steps.push({ id: uid(), type: $('#ns_type').value, text, owner: $('#ns_owner').value, due: date ? (time ? `${date}T${time}` : date) : '', start: ($('#ns_start') || {}).value || '', area: ($('#ns_area') || {}).value || '', who: (($('#ns_who') || {}).value || '').trim() || (($('#ns_owner').value === 'cliente' ? contactName(t) : agentName(t)) || ''), done: false, src: 'manual', by: meName() });
    save(); render();
  },
  delStep: d => { const t = T_(d.id); t.steps = t.steps.filter(s => s.id !== d.sid); save(); render(); },
  addRem: d => {
    const t = T_(d.id), text = $('#rm_text').value.trim(), date = $('#rm_date').value, time = $('#rm_time').value || '09:00';
    if (!text || !date) return toast('Escribe qué recordar y la fecha', 'err');
    t.reminders.push({ id: uid(), text, due: `${date}T${time}`, done: false, source: 'manual' }); save(); render();
  },
  delRem: d => { const t = T_(d.id); t.reminders = t.reminders.filter(r => r.id !== d.rid); save(); render(); },
  remFromDate: d => {
    const t = T_(d.id), x = detectedFor(t)[+d.i]; if (!x) return;
    t.reminders.push({ id: uid(), text: trunc(x.snip, 130), due: `${x.date}T${x.time || '09:00'}`, done: false, source: x.src });
    t.converted[x.key] = 1; save(); render(); toast('Recordatorio creado');
  },
  /* reuniones */
  newMeeting: d => { const m = { id: uid(), title: 'Reunión ' + new Date().toLocaleDateString('es-PE'), date: isoDay(new Date()), transcript: '', summary: null, busy: '',  }; const c=clientKey(d.id); if(c){ (cfgOf(c).meetings=cfgOf(c).meetings||[]).push(m); UI.clientMeetings.client=c; } else { const t=T_(d.id); if(!t) return; (t.meetings=t.meetings||[]).push(m); } save(); render(); },
  delMeeting: d => { if (confirm('¿Eliminar esta reunión?')) { const c=clientKey(d.id); if(c){ const cfg=cfgOf(c); cfg.meetings=(cfg.meetings||[]).filter(m=>m.id!==d.mid); } else { const t=T_(d.id); t.meetings=(t.meetings||[]).filter(m=>m.id!==d.mid); } audioDelete(d.id,d.mid); save(); render(); } },
  recStart: d => recStart(d.id, d.mid, d.tab === '1'),
  recStop: () => recStop(),
  summarize: d => { if(!isAdmin()) return toast('Solo el administrador puede resumir con IA.','err'); summarizeMeeting(d.id, d.mid); },
  transcribeSaved: d => transcribeSaved(d.id,d.mid),
  downloadMeetingAudio: d => downloadMeetingAudio(d.id,d.mid),
  meetToSteps: d => {
    if(clientKey(d.id)) return toast('Esta reunión es general del cliente. Vincula los acuerdos a tickets desde cada ticket.');
    const t = T_(d.id), m = findMeeting(d.id, d.mid); let n = 0;
    (m.summary.pendientes || []).forEach(x => { if (pushStep(t, 'pendiente', x, 'reunión')) n++; });
    (m.summary.siguientes_pasos || []).forEach(x => { if (pushStep(t, 'siguiente', x, 'reunión')) n++; });
    save(); render(); toast(n ? `${n} elemento(s) agregados a Seguimiento` : 'Ya estaban agregados');
  },
  copyEl: d => { const el = document.getElementById(d.el); if (el) copy(el.value !== undefined && el.tagName === 'TEXTAREA' ? el.value : el.textContent); },
  /* plantillas del ticket */
  tplRegen: d => { UI.tpl[d.id].text = null; UI.tpl[d.id].edited = false; render(); },
  tplMail: d => {
    const t = T_(d.id), text = ($('#tplText') || {}).value || '';
    const subj = isSlackOnlyRecord(t) ? `Requerimiento Slack – ${tplVars(t).asunto}` : `Ticket ${esc(tRef(t))} – ${tplVars(t).asunto}`;
    if (text.length > 1800) { copy(text); toast('El texto es largo: se copió al portapapeles, pégalo en tu correo'); return; }
    location.href = `mailto:?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(text)}`;
  },
  tplPolish: async d => {
    const cur = UI.tpl[d.id]; UI.busy['pol' + d.id] = true; render();
    try { cur.edited = true; cur.text = (await ai('Eres un redactor de correos profesionales en español (Perú). Mejora la redacción del texto: claro, cordial y breve. Conserva todos los datos, listas, fechas y responsables. Devuelve solo el correo, sin comentarios.', ($('#tplText') || {}).value || cur.text, { json: false })).trim(); }
    catch (e) { toast('IA: ' + e.message, 'err'); }
    UI.busy['pol' + d.id] = false; render();
  },
  /* IA */
  analyze: d => analyzeTicket(T_(d.id), d.instr ? ($('#aiInstr') || {}).value : ''),
  aiState: d => { const t = T_(d.id); const from = statusOf(t); t.internal = t.ai.data.estado; const at = Date.now(); t.statusHistory = Array.isArray(t.statusHistory) ? t.statusHistory : []; t.statusHistory.push({ from, to: t.internal, by: meName(), at }); if (t.statusHistory.length > 100) t.statusHistory = t.statusHistory.slice(-100); if (t.internal === 'Cerrado') t.closedAt = at; stampSig(t, 'estado'); auditTicket(t, 'Cambió estado general del ticket', `${from} → ${t.internal}`); save(); render(); },
  aiAdd: d => { const t = T_(d.id), a = t.ai.data, x = (d.kind === 'siguiente' ? a.siguientes_pasos : a.pendientes)[+d.i]; toast(pushStep(t, d.kind, x, 'IA') ? 'Agregado a Seguimiento' : 'Ya estaba agregado'); save(); render(); },
  aiAddAll: d => { const t = T_(d.id), a = t.ai.data; let n = 0; (a.siguientes_pasos || []).forEach(x => pushStep(t, 'siguiente', x, 'IA') && n++); (a.pendientes || []).forEach(x => pushStep(t, 'pendiente', x, 'IA') && n++); save(); render(); toast(`${n} elemento(s) agregados`); },
  aiRemind: d => { const t = T_(d.id), f = t.ai.data.fechas[+d.i]; if (!validDate(f.fecha)) return toast('La IA no dio una fecha válida', 'err'); t.reminders.push({ id: uid(), text: f.texto, due: `${f.fecha}T${f.hora && /^\d{2}:\d{2}$/.test(f.hora) ? f.hora : '09:00'}`, done: false, source: 'IA' }); save(); render(); toast('Recordatorio creado'); },
  aiToTpl: d => { const t = T_(d.id); UI.tpl[d.id] = { id: (S.templates[0] || {}).id, text: t.ai.data.respuestas[+d.i].texto, edited: true }; UI.tab[d.id] = 'tpl'; render(); },
  /* pendientes y daily */
  owedF: d => { UI.owed[d.k] = d.v; render(); },
  owedAI: () => owedAdvice(),
  owedBatch: () => aiBatch(Object.values(S.tickets).filter(t => !t.zdClosed)),
  owedCopy: () => copy(owedText(false)),
  owedCopyBy: () => copy(owedText(true)),
  pendF: d => { UI.pend[d.k] = d.v; render(); },
  dailyCopy: () => copy(dailyRows().map(dailyLine).join('\n')),
  dailyCopyHTML: async () => {
    const rows = dailyRows(), th = ['Ticket', 'Tipo', 'Cliente', 'Estado', 'Siguiente paso', 'Resp.', 'Vence'];
    const html = `<table border="1" cellpadding="4" style="border-collapse:collapse;font-family:Arial;font-size:12px"><tr>${th.map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => `<tr><td>${esc(tRef(r.t))}</td><td>${kindOf(r.t).toUpperCase()}</td><td>${esc(r.t.client)}</td><td>${esc(r.st)}</td><td>${esc(r.ns ? r.ns.text : 'sin definir')}</td><td>${r.ns ? OWN[r.ns.owner] : ''}</td><td>${r.ns ? fmtDue(r.ns.due) : ''}</td></tr>`).join('')}</table>`;
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([rows.map(dailyLine).join('\n')], { type: 'text/plain' }) })]); toast('Tabla copiada'); }
    catch { copy(rows.map(dailyLine).join('\n')); }
  },
  dailyAI: async () => {
    UI.busy.daily = true; render();
    try { UI.dailyText = (await ai('Eres el asistente de un Project Manager. Con las líneas de estado de sus tickets redacta un update de cierre de día breve en español: primero 2-3 frases con lo más importante, luego una línea por ticket en el formato «#ticket – estado – siguiente paso (responsable cliente/Inference) – fecha». Marca con ⚠ lo vencido o que requiere acción hoy. No inventes datos.', `Hoy es ${todayStr()}.\n` + dailyRows().map(dailyLine).join('\n'), { json: false })).trim(); }
    catch (e) { toast('IA: ' + e.message, 'err'); }
    UI.busy.daily = false; render();
  },
  /* plantillas globales */
  tplSel: d => { UI.tplEdit = d.id; render(); },
  tplNew: () => { const t = { id: uid(), name: 'Nueva plantilla', body: 'Hola {{contacto}},\n\n\n\nSaludos,\n{{yo}}' }; S.templates.push(t); UI.tplEdit = t.id; save(); render(); },
  tplDel: d => { if (confirm('¿Eliminar esta plantilla?')) { S.templates = S.templates.filter(t => t.id !== d.id); UI.tplEdit = null; save(); render(); } },
  tplReset: () => { if (confirm('¿Restaurar las plantillas de fábrica? Se pierden tus cambios.')) { S.templates = defaultTemplates(); UI.tplEdit = null; save(); render(); } },
  /* archivo */
  archCopy: d => copy(S.archive[+d.i].summary),
  archDl: d => { const a = S.archive[+d.i]; download(`ticket-${a.id}.md`, a.summary, 'text/markdown'); },
  archDel: d => { if (confirm('¿Eliminar este resumen del archivo?')) { S.archive.splice(+d.i, 1); save(); render(); } },
  /* ajustes */
  aiModels: () => loadAiModels(false),
  aiTest: async () => {
    toast('Probando IA…');
    try { const t0 = Date.now(); await ai('Responde solo {"ok":true}', 'ping', { json: true, tries: 1 }); const l = C.aiLast || {}; render(); toast(`IA OK: ${l.provider} · ${l.model || ''} (${((Date.now() - t0) / 1000).toFixed(1)}s)`); }
    catch (e) { toast('IA: ' + e.message, 'err'); }
  },
  testConn: async () => { await loadHealth(); render(); C.health ? toast('Conexión correcta') : toast(UI.err || 'No se pudo conectar', 'err'); },
  askNotif: async () => { if ('Notification' in window) await Notification.requestPermission(); render(); },
  exportData: () => { const o = { settings: { ...S.settings } }; KV_KEYS.forEach(k => o[k] = S[k]); download(`pm-hub-${isoDay(new Date())}.json`, JSON.stringify(o, null, 1), 'application/json'); },
  syncNow: () => syncShared(true),
  aiBatch: () => { const d = curDash(); aiBatch(UI.route.v === 'status' ? statusList().list : filterTickets(d ? d.filters : UI.fAll)); },
  stAI: () => aiBatch(statusList().list),
  briefAI: () => { const d = curDash(); briefAI(UI.route.v === 'status' ? statusList().list : filterTickets(d ? d.filters : UI.fAll)); },
  briefClose: () => { UI.brief = null; render(); },
  usersReload: async () => { await loadUsers(true); render(); if (UI.um.kv) toast('Cuentas PM Hub actualizadas. Slack se reconoce por separado mediante la API.'); },
  clientCustomAdd: d => {
    const target = String(d.target || 'umClient');
    const input = document.getElementById(target + '_custom_client');
    const value = String(input && input.value || '').trim();
    if (!value) return toast('Escribe el nombre del cliente.', 'err');
    const list = target === 'umEditClient' ? (UI.um.edit && UI.um.edit.clients) : UI.um.draft.clients;
    if (!Array.isArray(list)) return;
    if (!list.some(x => cmp(x) === cmp(value))) list.push(value);
    if (target === 'umEditClient') accessModal(); else render();
    toast(`Cliente «${value}» agregado a los permisos.`);
  },
  userCreate: async () => {
    if (!isAdmin()) return toast('Solo el administrador principal puede crear usuarios.', 'err');
    const d = UI.um.draft; d.user = ($('#um_user') || {}).value || d.user || '';
    const u = norm(d.user).trim().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
    const pass = genPass(20);
    const pf = profDef(d.profile), custom = d.profile === 'custom';
    const clients = d.clients.slice();
    if (u.length < 2) return toast('Escribe un usuario válido (mínimo 2 caracteres)', 'err');
    if (/^[uw][a-z0-9]{7,}$/i.test(u)) return toast('Ese identificador corresponde a Slack. Crea un usuario PM Hub propio, por ejemplo nombre.apellido.', 'err');
    if (UI.um.users.some(x => String(x.user).toLowerCase() === u.toLowerCase())) return toast('Ya existe una cuenta PM Hub con ese usuario.', 'err');
    if (!clients.length) return toast('Selecciona al menos un cliente. El acceso global está reservado al administrador principal.', 'err');
    const baseRole = custom ? (d.role || 'editor') : pf.role;
    const roleNameValue = custom ? (d.roleName || 'Rol personalizado') : pf.roleName;
    const permissions = clonePerms(d.permissions || pf.permissions);
    if (baseRole === 'lector') Object.values(permissions.modules || {}).forEach(x => x.edit = false);
    try {
      await api('/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: u, password: pass, displayName: d.displayName || '', role: baseRole === 'admin' ? 'editor' : baseRole, roleName: roleNameValue, profile: d.profile, clients, ai: false, permissions: { ...permissions, ai: { enabled: false, modules: [] } }, slackUserId: d.slackUserId || '', email: d.email || '', areas: d.areas || [], inboxScope: d.inboxScope || inboxDefault(d.profile) }) });
      auditAdmin('Creó usuario',`${u} · ${roleNameValue} · ${clients.join(', ')}`); save(); UI.um.cred = { user: u, pass, role: baseRole, roleName: roleNameValue, clients };
      UI.um.draft = { user: '', displayName: '', email: '', profile: 'pm', clients: [], role: 'editor', roleName: 'Project Manager', permissions: profDef('pm').permissions, allClients: false, slackUserId: '' };
      UI.um.createOpen = false;
      await loadUsers(); render(); toast('Usuario creado. Entrégale la clave temporal.');
    } catch (e) { toast(e.message, 'err'); }
  },
  userAccess: d => {
    const u = UI.um.users.find(x => x.user === d.u); if (!u) return;
    const profile = profileOf(u.role, u.clients, u.profile);
    UI.um.edit = { user: u.user, displayName: u.displayName || '', profile, role: u.role, roleName: u.roleName || profDef(profile).roleName, clients: u.clients === '*' ? [] : (Array.isArray(u.clients) ? u.clients.slice() : []), permissions: clonePerms(u.permissions || profDef(profile).permissions), slackUserId: u.slackUserId || '', email: u.email || '', areas: (u.areas || []).slice(), inboxScope: u.inboxScope || '' };
    accessModal();
  },
  userAccessSave: async () => {
    const e = UI.um.edit; if (!e) return;
    const pf = profDef(e.profile), custom = e.profile === 'custom', allClients = false;
    if (!e.clients.length || e.clients === '*') return toast('Selecciona uno o más clientes. Solo el administrador principal puede ver todos.', 'err');
    const baseRole = custom ? (e.role || 'editor') : pf.role;
    const roleNameValue = custom ? (e.roleName || 'Rol personalizado') : pf.roleName;
    const permissions = clonePerms(e.permissions || pf.permissions);
    if (baseRole === 'lector') Object.values(permissions.modules || {}).forEach(x => x.edit = false);
    try {
      await api('/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: e.user, displayName: e.displayName || '', role: baseRole === 'admin' ? 'editor' : baseRole, roleName: roleNameValue, profile: e.profile, clients: e.clients, ai: false, permissions: { ...permissions, ai: { enabled: false, modules: [] } }, slackUserId: e.slackUserId || '', email: e.email || '', areas: e.areas || [], inboxScope: e.inboxScope || inboxDefault(e.profile) }) });
      auditAdmin('Actualizó permisos de usuario',`${e.user} · ${roleNameValue} · ${e.clients.join(', ')}`); closeModal(); save(); await loadUsers(); toast('Permisos actualizados');
    } catch (er) { toast(er.message, 'err'); }
  },
  userReset: d => {
    if (!isAdmin()) return toast('Solo el administrador principal puede asignar contraseñas.', 'err');
    const x = UI.um.users.find(z => z.user === d.u); if (!x) return;
    UI.um.resetTarget = x.user;
    openModal(`<div class="row sp"><div><h2>Generar nueva contraseña</h2><p class="muted sm">Cuenta: <b>${esc(x.displayName||prettyUser(x.user))}</b> · Usuario: ${esc(x.user)}</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
      <div class="notice-manual-ai">Se creará una clave aleatoria segura de 20 caracteres. La contraseña actual dejará de funcionar y la nueva se mostrará solo a ti al terminar.</div>
      <p class="muted sm">Al entrar, PM Hub le pedirá crear una contraseña propia que tú no verás.</p>
      <div class="row sp" style="margin-top:14px"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="userPasswordSave">Generar y mostrar contraseña</button></div>`);
  },
  userPasswordSave: async () => {
    if (!isAdmin()) return toast('Solo el administrador principal puede asignar contraseñas.', 'err');
    const user = String(UI.um.resetTarget || ''), pass = genPass(20);
    const x = UI.um.users.find(z => z.user === user);
    if (!x) return toast('No se encontró la cuenta que deseas actualizar.', 'err');
    try {
      await api('/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: x.user, password: pass, displayName: x.displayName || '', role: x.role === 'admin' ? 'editor' : x.role, roleName: x.roleName, profile: x.profile, clients: x.clients, ai: false, permissions: { ...(x.permissions || {}), ai: { enabled: false, modules: [] } }, slackUserId: x.slackUserId || '', email: x.email || '' }) });
      auditAdmin('Asignó nueva contraseña a usuario',x.user); save(); UI.um.cred = { user: x.user, pass, role: x.role, roleName: x.roleName, clients: x.clients }; UI.um.resetTarget = '';
      closeModal(); await loadUsers(); render(); toast('Contraseña aleatoria generada. Cópiala y entrégala al integrante.');
    } catch (e) { toast(e.message, 'err'); }
  },
  userActivate: async d => {
    const x=UI.um.users.find(z=>z.user===d.u); if(!x)return;
    try {
      await api('/users',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:x.user,displayName:x.displayName||'',role:x.role==='admin'?'editor':x.role,roleName:x.roleName,profile:x.profile,clients:x.clients,permissions:{...(x.permissions||{}),ai:{enabled:false,modules:[]}},slackUserId:x.slackUserId||'',email:x.email||'',active:true})});
      auditAdmin('Reactivó usuario',x.user);await loadUsers();render();toast('Cuenta reactivada.');
    } catch(e){toast(e.message,'err');}
  },
  userDel: async d => {
    if (!confirm(`¿Desactivar el acceso de ${d.u}? Su sesión se cerrará y podrá reactivarse después.`)) return;
    try { await api('/users/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: d.u }) }); auditAdmin('Desactivó usuario',d.u); save(); await loadUsers(); toast('Usuario desactivado'); }
    catch (e) { toast(e.message, 'err'); }
  },
  copyCred: () => { const c = UI.um.cred; if (c) copy(`Hola, estos son tus datos de acceso a PM Hub.\nURL: ${location.origin}${location.pathname}\nUsuario: ${c.user}\nContraseña: ${c.pass}\nRol: ${c.roleName || ROLE_LABEL[c.role]}\nAcceso: ${scopeTxt(c.clients)}\nLa clave es temporal: al entrar crearás la tuya.`); },
  /* v2.0 · IA bajo demanda, responsable técnico, firmas */
  noop: () => { },
  aiMenu: () => {
    const sc = currentScope(), v = UI.route.v;
    if (v === 'portfolio' && !sc.list.length) return toast(PORTFOLIO.aiMode === 'off' ? 'La IA está desactivada en esta vista.' : 'Selecciona uno o más proyectos para preparar el análisis.', 'err');
    UI.aiMenu = { label: sc.label, ids: sc.list.map(t => t.id), scope: 'novedades', acts: { analyze: v !== 'daily', tech: false, brief: false, owed: v === 'owed', daily: v === 'daily' } };
    openAiMenu();
  },
  aiRun: () => aiRun(),
  aiStop: () => { if (AUTO.batch) { AUTO.batch.stop = true; toast('Se detendrá al terminar la llamada en curso'); } },
  finalAI: d => finalAI(d.id),
  techEdit: d => { if (!canAssignTech()) return toast('No tienes permiso para asignar responsables técnicos.', 'err'); techModal(d.id); },
  techSave: d => { if (!canAssignTech()) return toast('No tienes permiso para asignar responsables técnicos.', 'err'); const t = T_(d.id), v = (($('#tech_name') || {}).value || '').trim(); if (v) setTech(t, v, 'manual', { ev: 'Escrito a mano' }); else setTech(t, '', ''); auditTicket(t,'Actualizó responsable técnico',v||'Sin responsable'); save(); techModal(d.id); render(); },
  techConfirm: d => { if (!canAssignTech()) return; const t = T_(d.id), x = techOf(t); if (!x.name) return; setTech(t, x.name, 'manual', { ev: x.ev ? 'Confirmado a mano. ' + x.ev : 'Confirmado a mano' }); auditTicket(t,'Confirmó responsable técnico',x.name); save(); techModal(d.id); render(); },
  techClear: d => { if (!canAssignTech()) return; const t=T_(d.id);setTech(t, '', '');auditTicket(t,'Retiró responsable técnico','');save();techModal(d.id);render(); },
  techRule: d => { if (!canAssignTech()) return; const t = T_(d.id); if (!techCandidates(t).length) return toast('No hay frases de «responsable» en los mensajes cargados', 'err'); autoTech(t, true); auditTicket(t,'Detectó responsable técnico desde conversación',''); save(); techModal(d.id); render(); },
  techUse: d => { if (!canAssignTech()) return; const t = T_(d.id), c = techCandidates(t)[+d.i]; if (!c) return; setTech(t, c.name, 'manual', { ev: `[${fmtTS(c.at)}] ${c.user}: ${trunc(c.text, 150)}` }); auditTicket(t,'Asignó responsable técnico desde conversación',c.name); save(); techModal(d.id); render(); },
  techRead: async d => {
    const t = T_(d.id); UI.busy['tech' + d.id] = true; techModal(d.id);
    try { (UI.techRes = UI.techRes || {})[d.id] = await techAI(t, { apply: false }); }
    catch (e) { toast('IA: ' + e.message, 'err'); }
    UI.busy['tech' + d.id] = false; techModal(d.id);
  },
  techApply: d => { if (!isAdmin()) return; const t = T_(d.id), r = (UI.techRes || {})[d.id]; if (!r || !r.name) return; setTech(t, r.name, d.sign ? 'manual' : 'ia', { ev: (d.sign ? 'Confirmado a mano tras lectura de IA. ' : '') + r.ev, conf: r.conf, basis: r.basis }); auditTicket(t,'Aplicó recomendación de responsable técnico',r.name);delete UI.techRes[d.id]; save(); techModal(d.id); render(); },
  sumEdit: d => { const t = T_(d.id); openModal(`<h2>Resumen · #${esc(d.id)}</h2><p class="muted sm">Tu texto reemplaza al de la IA en dashboards, Status y reportes, y queda firmado con tu nombre. Si luego la IA vuelve a analizar el ticket, tu texto se conserva.</p><textarea id="sumEditText" style="min-height:170px">${esc(sumOf(t).text)}</textarea><div class="row sp" style="margin-top:12px"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="sumSave" data-id="${esc(d.id)}">Guardar y firmar</button></div>`); },
  sumSave: d => { const t = T_(d.id), v = (($('#sumEditText') || {}).value || '').trim(); if (!v) return toast('El resumen no puede quedar vacío; usa «Volver al texto de la IA»', 'err'); t.sumManual = { text: v, by: meName(), at: Date.now(), ts: Date.now() }; auditTicket(t,'Actualizó resumen del Project Manager','Resumen manual firmado'); closeModal(); save(); render(); },
  sumSign: d => { const t = T_(d.id); stampSig(t, 'resumen', { h: hid(sumOf(t).text) }); auditTicket(t,'Firmó resumen del Project Manager',''); save(); render(); },
  sumReset: d => { const t = T_(d.id); t.sumManual = { text: '', by: meName(), at: Date.now(), ts: Date.now() }; auditTicket(t,'Restableció resumen a IA',''); save(); render(); },
  stepOk: d => { const t=T_(d.id),st=(t.steps||[]).find(x=>x.id===d.sid); if(st){st.ok=meName();auditTicket(t,'Validó actividad',st.text);save();render();} },
  /* v1.5 · status, gantt, vistas, usuarios */
  stType: d => { const s = UI.st; s.types = s.types.includes(d.t) ? s.types.filter(x => x !== d.t) : [...s.types, d.t]; render(); },
  statusManualAdd: () => statusManualModal(),
  statusManualEdit: d => statusManualModal(d.id),
  statusManualSave: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para modificar el Status.', 'err');
    const client = String(($('#sm_client') || {}).value || '').trim();
    const subject = String(($('#sm_subject') || {}).value || '').trim();
    if (!client || !subject) return toast('Completa el cliente y el nombre del requerimiento.', 'err');
    if (!isAdmin() && !myClients().some(x => cmp(x) === cmp(client))) {
      return toast('Solo puedes registrar tickets de los clientes que tienes asignados.', 'err');
    }
    const ticketNo = String(($('#sm_ticket_no') || {}).value || '').trim();
    const id = String(d.id || '');
    const duplicate = (S.statusManual || []).find(x => String(x.id) !== id && ticketNo && norm(x.client) === norm(client) && norm(x.ticketNo) === norm(ticketNo));
    if (duplicate) return toast('Ya existe un registro manual con ese número de ticket para este cliente.', 'err');
    const slackRef = d.slack ? slackRefOf(($('#sm_slack') || {}).value, d.slack === '-' ? '' : d.slack) : null;
    if (d.slack && !slackRef) return toast('Escribe el nombre o el enlace del canal de Slack.', 'err');
    if (slackRef && (S.statusManual || []).some(x => String(x.id) !== id && sameSlackRef(x.slackRef, slackRef))) return toast('Ese canal ya está registrado en Horas por cliente.', 'err');
    if (slackRef && Object.values(S.tickets).some(x => sameSlackRef({ id: x.slackId, name: x.slackName }, slackRef))) return toast('Ese canal ya tiene un ticket en PM Hub. Registra las horas en ese ticket.', 'err');
    let t = id ? (S.statusManual || []).find(x => String(x.id) === id) : null;
    if (id && !t) return toast('El registro que intentas editar ya no existe.', 'err');
    if (!t) {
      t = { id: 'manual-' + uid(), manualStatus: true, createdAt: Date.now(), steps: [], reminders: [], plan: [], meetings: [], fields: [], tags: [] };
      S.statusManual = S.statusManual || [];
      S.statusManual.push(t);
    }
    t.manualStatus = true;
    if (slackRef) t.slackRef = slackRef;
    t.ticketNo = ticketNo;
    t.client = client;
    t.subject = subject;
    t.type = MANUAL_TYPES.includes(($('#sm_type') || {}).value) ? $('#sm_type').value : 'evo';
    const r = repOf(t);
    r.estado = String(($('#sm_state') || {}).value || 'En evaluación');
    if (REP_CLOSED.includes(r.estado)) t.closedAt = t.closedAt || Date.now(); else delete t.closedAt;
    r.area = String(($('#sm_area') || {}).value || '').trim();
    r.resp = String(($('#sm_resp') || {}).value || '').trim();
    r.hEst = String(($('#sm_est') || {}).value || '').trim();
    r.sit = String(($('#sm_sit') || {}).value || '').trim();
    r.next = String(($('#sm_next') || {}).value || '').trim();
    auditTicket(t, id ? 'Actualizó registro manual de Status' : 'Creó registro manual de Status', `${client} · ${subject}`);
    const hours = String(($('#sm_hours') || {}).value || '').trim();
    if (hours === '') delete r.hours[UI.st.month];
    else r.hours[UI.st.month] = Math.max(0, Number(hours) || 0);
    cfgOf(client);
    UI.st.client = client;
    UI.st.types = [];
    UI.st.show = 'all'; UI.st.src = '';
    closeModal();
    save(1200);
    checkHourPackAlerts();
    render();
    toast(id ? 'Registro manual actualizado.' : 'Ticket agregado al Status.');
  },
  statusManualDelete: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para eliminar registros.', 'err');
    const t = (S.statusManual || []).find(x => String(x.id) === String(d.id));
    if (!t) return;
    if (!confirm(`¿Eliminar el registro manual ${t.ticketNo ? '#' + t.ticketNo : t.subject}? También se retirará su publicación de Status cliente.`)) return;
    S.statusManual = S.statusManual.filter(x => String(x.id) !== String(d.id));
    S.clientUpdates = (S.clientUpdates || []).filter(x => String(x.recordId) !== String(t.id));
    S.log=(S.log||[]).concat({id:uid(),at:Date.now(),by:meName(),client:t.client,txt:`Eliminó registro manual de Status · ${t.subject} · ${t.id}`}).slice(-200);
    save(1200); render(); toast('Registro manual eliminado.');
  },
  stShow: d => { UI.st.show = d.k; render(); },
  stMonth: d => { UI.st.month = ymAdd(UI.st.month, +d.n); render(); },
  stClient: d => { UI.st.client = d.c; render(); },
  hrCsv: () => hrCsv(),
  stReload: () => { zdMonthLoad(UI.st.month, true); checkZdStatus().then(softRender); render(); },
  stPrint: () => { setTimeout(() => window.print(), 150); },
  stFill: async () => {
    const { list } = statusList(); let n = 0;
    for (const t of list) { if (t.closedRec) continue; const r = repOf(t), d = repDerived(t); let changed=false; if (!r.sit && d.sit) { r.sit = d.sit; n++; changed=true; } if (!r.next && d.next) { r.next = d.next; n++; changed=true; } if (!r.area && d.area) { r.area = d.area; n++; changed=true; } if (!r.resp && d.resp) { r.resp = d.resp; n++; changed=true; } if(changed) auditTicket(t,'Autocompletó campos del Status','Se completaron datos a partir del seguimiento y Zendesk'); }
    save(1200); render(); toast(n ? `${n} campo(s) completados con lo que ya hay en Seguimiento y Zendesk` : 'No había nada que completar');
  },
  repAI: async d => {
    const t = T_(d.id); UI.busy['ai' + t.id] = true; render();
    try {
      const o = parseJSON(await ai('Eres el asistente de un Project Manager. Con los datos del ticket devuelve solo JSON: {"situacion":"situación actual en 1-2 frases, para un reporte al cliente","proxima":"próxima acción concreta, con responsable y fecha si existe"}. No inventes datos.', `Hoy es ${todayStr()}.\n` + ctxTicket(t, 4000, 2500)));
      const r = repOf(t); if (o.situacion) r.sit = String(o.situacion); if (o.proxima) r.next = String(o.proxima); auditTicket(t,'Actualizó situación y próximos pasos con IA','Revisar el contenido antes de publicarlo al cliente'); save(1200);
    } catch (e) { toast('IA: ' + e.message, 'err'); }
    UI.busy['ai' + t.id] = false; render();
  },
  gz: d => { UI.gz = Math.max(0.4, Math.min(4, UI.gz * (+d.n > 0 ? 1.4 : 1 / 1.4))); const g = $('.gantt'), x = g ? g.scrollLeft : 0; render(); const g2 = $('.gantt'); if (g2) { g2.dataset.done = 1; g2.scrollLeft = x; } },
  addPlan: d => {
    const t = T_(d.id), text = $('#pl_text').value.trim(), start = $('#pl_start').value, end = $('#pl_end').value || start, who = $('#pl_who').value.trim();
    if (!text || !who) return toast('Escribe el nombre de la actividad y asigna un responsable.', 'err');
    if (start && end && end < start) return toast('La fecha de fin no puede ser anterior al inicio.', 'err');
    const order = Math.max(0, ...(t.plan || []).map(p=>Number(p.order||0))) + 1;
    (t.plan = t.plan || []).push({ id: uid(), kind: $('#pl_kind').value, text, area: $('#pl_area').value, who, start, end, status: 'Por iniciar', order, done: false, updatedBy: meName(), updatedAt: Date.now() });
    t.ganttOrderMode = t.ganttOrderMode || 'date'; auditTicket(t, 'Agregó actividad al Gantt', `${text} · responsable: ${who}`);
    save(); render();
  },
  delPlan: d => { const t=T_(d.id);if(!t)return;const src=d.src||'plan',id=String(d.pid||'');let label=id;if(src==='plan'){const p=(t.plan||[]).find(x=>String(x.id)===id);if(!p)return;label=p.text;t.plan=t.plan.filter(x=>String(x.id)!==id);}else{const base=ticketItems(t,true).find(x=>String(x.id)===id);label=base?.title||id;t.ganttOverrides=t.ganttOverrides||{};t.ganttOverrides[id]={...(t.ganttOverrides[id]||{}),hidden:true,updatedBy:meName(),updatedAt:Date.now()};}auditTicket(t,'Eliminó u ocultó actividad del Gantt',`${src} · ${label}`);save();render(); },
  planMove: d => { const t=T_(d.id);if(!t)return;const a=ticketItems(t,true).sort((x,y)=>t.ganttOrderMode==='manual'?(Number(x.order||0)-Number(y.order||0)):String(x.start||'9999').localeCompare(String(y.start||'9999'))||String(x.end||'9999').localeCompare(String(y.end||'9999'))),i=a.findIndex(x=>String(x.id)===String(d.pid)),j=i+(+d.dir||0);if(i<0||j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];a.forEach((x,k)=>{if(x.src==='plan'){const p=(t.plan||[]).find(y=>String(y.id)===String(x.id));if(p)p.order=k+1;}else{t.ganttOverrides=t.ganttOverrides||{};t.ganttOverrides[x.id]={...(t.ganttOverrides[x.id]||{}),order:k+1,updatedBy:meName(),updatedAt:Date.now()};}});t.ganttOrderMode='manual';auditTicket(t,'Reordenó actividad del Gantt',`${a[j].title} ↔ ${a[i].title}`);save();render(); },
  planTemplateEdit: () => planTemplateModal(),
  planTemplateSave: () => { if(!isAdmin()) return; const tpl=S.planTemplate; if(!tpl) return; tpl.name=String(($('#pt_name')||{}).value||'Proyecto estándar').trim()||'Proyecto estándar'; if(!tpl.items.length||tpl.items.some(x=>!String(x.text||'').trim()||!String(x.who||'').trim())) return toast('Todas las actividades de la plantilla deben tener nombre y responsable.', 'err'); tpl.updatedAt=Date.now(); tpl.updatedBy=meName(); auditAdmin('Actualizó plantilla predeterminada de Gantt',`${tpl.name} · ${tpl.items.length} actividades`); save(1200); closeModal(); render(); toast('Plantilla predeterminada guardada.'); },
  planTemplateDelete: () => { if(!isAdmin()||!confirm('¿Eliminar la plantilla predeterminada? Los planes ya aplicados a tickets no se borrarán.')) return; const old=S.planTemplate; S.planTemplate=null; auditAdmin('Eliminó plantilla predeterminada de Gantt',old?.name||''); save(1200); closeModal(); render(); toast('Plantilla eliminada.'); },
  planTemplateAddItem: () => { if(!isAdmin()) return; const tpl=S.planTemplate||(S.planTemplate=defaultPlanTemplate()); tpl.items.push({id:uid(),text:'Nueva actividad',who:'Project Manager (por definir)',start:'',end:'',status:'Por iniciar',kind:'tarea',area:'Proyectos',order:tpl.items.length+1}); planTemplateModal(); },
  planTemplateDeleteItem: d => { if(!isAdmin()) return; const tpl=S.planTemplate; if(!tpl) return; tpl.items=tpl.items.filter(x=>String(x.id)!==String(d.id)); tpl.items.forEach((x,i)=>x.order=i+1); planTemplateModal(); },
  planTemplateMove: d => { if(!isAdmin()) return; const tpl=S.planTemplate, a=tpl?.items||[], i=a.findIndex(x=>String(x.id)===String(d.id)), j=i+(+d.dir||0); if(i<0||j<0||j>=a.length) return; [a[i],a[j]]=[a[j],a[i]]; a.forEach((x,k)=>x.order=k+1); planTemplateModal(); },
  planTemplateApply: d => { const t=T_(d.id), tpl=S.planTemplate; if(!t||!tpl) return; const have=new Set((t.plan||[]).map(p=>norm(p.text))); let n=0; (t.plan=t.plan||[]); for(const x of tpl.items||[]){ if(have.has(norm(x.text))) continue; t.plan.push({id:uid(),kind:x.kind||'tarea',text:x.text,area:x.area||'Proyectos',who:String(x.who||'Project Manager (por definir)'),start:x.start||'',end:x.end||x.start||'',status:x.status||'Por iniciar',order:t.plan.length+1,done:false,updatedBy:meName(),updatedAt:Date.now(),templateId:tpl.id}); n++; } t.ganttOrderMode='manual'; auditTicket(t,'Aplicó plantilla Gantt',`${tpl.name} · ${n} actividades nuevas`); save(1200); render(); toast(n?`Plantilla aplicada: ${n} actividad(es) agregadas.`:'El plan ya contiene todas las actividades de la plantilla.'); },
  viewEdit: () => viewEditor(),
  viewLevel: d => { curView().level = d.l; save(); render(); },
};

Object.assign(ACT, {
  myTicketsClearFilters: () => { UI.myTickets.q = ''; UI.myTickets.origin = 'all'; UI.myTickets.status = 'all'; UI.myTickets.client = 'all'; render(); },
});
Object.assign(ACT, CANCEL_ACT, REC_ACT, {
  timeEntryAdd: d => timeEntryModal(d.id, d.m),
  teMonth: d => timeEntryModal(d.id, d.m),
  teAdjSave: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para registrar horas.', 'err');
    const raw = String(($('#te_adj') || {}).value || '').trim().replace(',', '.'), h = Number(raw), m = UI.teMonth;
    if (!Number.isFinite(h) || h < 0) return toast('Las horas deben ser un número igual o mayor que cero.', 'err');
    const t = statusRecordForEdit(d.id); if (!t) return; const r = repOf(t); if (raw === '') delete r.hours[m]; else r.hours[m] = h;
    auditTicket(t, 'Actualizó Status', `ajuste de horas ${m}: ${fmtH(h)}`); save(900, 'status'); timeEntryModal(d.id, m); pendingRender = true; checkHourPackAlerts(); toast('Horas actualizadas.');
  },
  timeEntrySave: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para registrar horas.', 'err');
    const t = statusRecordById(d.id); if (!t) return toast('No se encontró el ticket o requerimiento.', 'err');
    const date = String(($('#te_date') || {}).value || '').trim();
    const dateEnd = String(($('#te_date_end') || {}).value || date).trim();
    const hoursRaw = String(($('#te_hours') || {}).value || '').trim().replace(',', '.');
    const hoursValue = Number(hoursRaw);
    const hours = Math.round(hoursValue * 100) / 100;
    const description = String(($('#te_description') || {}).value || '').trim();
    const today = isoDay(new Date());
    // Si las fechas caen fuera del mes que se está viendo, las horas van al mes de la fecha de inicio.
    const shown = UI.teMonth || today.slice(0, 7), period = date.slice(0, 7) <= shown && dateEnd.slice(0, 7) >= shown ? shown : date.slice(0, 7);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(dateEnd) || dateEnd < date) return toast('Selecciona fechas válidas: la fecha fin no puede ser anterior al inicio.', 'err');
    if (hoursRaw === '' || !Number.isFinite(hoursValue) || hours < 0 || hours > 1000) return toast('Indica las horas de esfuerzo reales (de 0 a 1.000 horas).', 'err');
    if (!description) return toast('Describe brevemente el trabajo realizado.', 'err');
    const w = statusRecordForEdit(d.id); if (!w) return;
    const r = repOf(w); r.timeEntries.push({ id: uid(), period, date, dateEnd, hours, description: description.slice(0, 500), by: meName(), createdAt: Date.now() });
    auditTicket(t, 'Registró horas de esfuerzo', `${date}${dateEnd !== date ? ' a ' + dateEnd : ''} · periodo ${period} · esfuerzo ${fmtH(hours)} · ${description.slice(0, 180)}`);
    save(900, 'status'); closeModal(); checkHourPackAlerts(); render(); toast(`Se registraron ${fmtH(hours)} de esfuerzo para ${t.client || 'el cliente'}${period !== shown ? ' en ' + monthName(period) : ''}.`);
  },
  timeEntryDelete: d => {
    const t = statusRecordForEdit(d.id); if (!t) return;
    const r = repOf(t), entry = r.timeEntries.find(x => String(x.id) === String(d.entry));
    if (!entry) return;
    if (!isAdmin() && norm(entry.by) !== norm(meName())) return toast('Solo puedes eliminar tus propios registros de horas.', 'err');
    if (!confirm(`¿Eliminar el registro de ${fmtH(entry.hours)} del ${fmtDue(entry.date)}?`)) return;
    r.timeEntries = r.timeEntries.filter(x => String(x.id) !== String(d.entry));
    auditTicket(t, 'Eliminó registro de horas', `${entry.date} · ${fmtH(entry.hours)} · ${entry.by || ''}`);
    save(900, 'status'); timeEntryModal(d.id, UI.teMonth); pendingRender = true; checkHourPackAlerts(); toast('Registro de horas eliminado.');
  }
});


Object.assign(ACT, {
  userCreateToggle: () => {
    if (!isAdmin()) return toast('Solo el administrador principal puede añadir usuarios.', 'err');
    if (!UI.um.kv) return toast('El alta necesita el almacenamiento compartido STATE configurado una sola vez para PM Hub.', 'err');
    UI.um.createOpen = !UI.um.createOpen;
    render();
    if (UI.um.createOpen) setTimeout(() => $('#um_user')?.focus(), 120);
  },
  userCreateFocus: () => {
    if (!isAdmin()) return toast('Solo el administrador principal puede añadir usuarios.', 'err');
    if (!UI.um.kv) return toast('El alta desde la página necesita el almacenamiento compartido STATE configurado una sola vez para PM Hub. No necesitas crear variables por usuario.', 'err');
    UI.um.createOpen = true; render();
    setTimeout(() => { $('#umCreatePanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#um_user')?.focus(); }, 120);
  },
  aiPanelToggle: () => {
    UI.aiPanelCollapsed = !UI.aiPanelCollapsed;
    try { localStorage.setItem('pm_ai_panel_collapsed_v1', JSON.stringify(UI.aiPanelCollapsed)); } catch {}
    render();
  },
  slackChannelFocus: () => { if (!UI.slackView.detail) return; const origin=UI.slackView.origin; UI.route = { v: origin === 'slackSearch' ? 'slackSearch' : origin === 'myTickets' ? 'myTickets' : 'slack', id: 'all' }; render(); },
  slackDetailTab: d => {
    UI.slackView.detailTab = d.tab === 'members' ? 'members' : 'activity';
    render();
  },
  historyDelete: d => {
    if (!isAdmin()) return toast('Solo el administrador principal puede eliminar entradas del historial.', 'err');
    const t = T_(d.tid);
    if (!t) return toast('No se encontró el ticket.', 'err');
    const source = d.source === 'log' ? 'log' : 'ticket';
    const id = String(d.hid || '');
    const at = Number(d.hat || 0);
    if (!confirm('¿Eliminar esta entrada del historial? Esta acción quedará registrada en la auditoría administrativa.')) return;
    let removed = false, detail = '';
    if (source === 'ticket') {
      const old = Array.isArray(t.audit) ? t.audit : [];
      const next = old.filter(x => {
        const match = id ? String(x.id || '') === id : Number(x.at || 0) === at;
        if (match && !removed) { removed = true; detail = `${x.action || 'Cambio'} · ${x.detail || ''}`; return false; }
        return true;
      });
      t.audit = next;
    } else {
      const old = Array.isArray(S.log) ? S.log : [];
      S.log = old.filter(x => {
        const match = String(x.tid || '') === String(t.id) && (id ? String(x.id || '') === id : Number(x.at || 0) === at);
        if (match && !removed) { removed = true; detail = x.txt || 'Actividad'; return false; }
        return true;
      });
    }
    if (!removed) return toast('La entrada ya no existe o fue actualizada.', 'err');
    auditAdmin('Eliminó una entrada del historial del ticket', `${esc(tRef(t))} · ${detail}`);
    save(500, 'ticket');
    render();
    toast('Entrada retirada. La eliminación quedó registrada en auditoría administrativa.');
  },
  ganttScope: d => {
    UI.ganttHitos = false;
    if (!isAdmin()) return;
    UI.globalGanttScope = d.mode === 'user' ? 'user' : 'all';
    if (!UI.globalGanttTargetUser) UI.globalGanttTargetUser = meName();
    go('gantt');
  }
});

const CH = {
  aiMenuAct: el => { UI.aiMenu.acts[el.dataset.k] = el.checked; openAiMenu(); },
  aiMenuScope: el => { UI.aiMenu.scope = el.value; openAiMenu(); },
  umDraft: el => {
    const d = UI.um.draft; d[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.dataset.k === 'areas' ? el.value.split(',').map(x => x.trim()).filter(Boolean) : el.value;
    if (el.dataset.k === 'profile') { d.inboxScope = ''; const p = profDef(d.profile); d.role = p.role; d.roleName = p.roleName; d.permissions = clonePerms(p.permissions); d.allClients = p.all !== false; if (!d.allClients) d.clients = []; render(); }
    if (el.dataset.k === 'baseRole') { d.role = el.value; if (d.role === 'lector') Object.values(d.permissions.modules || {}).forEach(x => x.edit = false); render(); }
  },
  umPerm: el => { updatePermissionDraft(UI.um.draft, el.dataset.module, el.dataset.perm, el.checked); render(); },
  umAll: el => { UI.um.draft.allClients = el.checked; if (el.checked) UI.um.draft.clients = []; render(); },
  umClient: el => { const d = UI.um.draft; d.clients = el.checked ? [...d.clients, el.dataset.c] : d.clients.filter(x => x !== el.dataset.c); },
  umEdit: el => {
    const e = UI.um.edit; e[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.dataset.k === 'areas' ? el.value.split(',').map(x => x.trim()).filter(Boolean) : el.value;
    if (el.dataset.k === 'profile') { e.inboxScope = ''; const p = profDef(e.profile); e.role = p.role; e.roleName = p.roleName; e.permissions = clonePerms(p.permissions); e.clients = p.all ? '*' : []; accessModal(); }
    if (el.dataset.k === 'baseRole') { e.role = el.value; if (e.role === 'lector') Object.values(e.permissions.modules || {}).forEach(x => x.edit = false); accessModal(); }
  },
  umEditPerm: el => { updatePermissionDraft(UI.um.edit, el.dataset.module, el.dataset.perm, el.checked); accessModal(); },
  umEditAll: el => { UI.um.edit.clients = el.checked ? '*' : []; accessModal(); },
  umEditClient: el => { const e = UI.um.edit; e.clients = el.checked ? [...e.clients, el.dataset.c] : e.clients.filter(x => x !== el.dataset.c); },
  aiQuick: el => { const [p, m] = el.value.split('|'); S.settings.aiProvider = p; if (p !== 'auto') S.settings[p + 'Model'] = m || ''; save(); render(); toast(p === 'auto' ? 'IA: automático' : `IA: ${p} · ${m || 'automático'}`); },
  owedSel: el => { UI.owed[el.dataset.k] = el.value; render(); },
  aiProv: el => { S.settings.aiProvider = el.value; save(); render(); if (el.value !== 'auto' && !C.aiModels && canEdit()) ACT.aiModels(); },
  aiModel: el => { S.settings[el.dataset.k] = el.value; save(); render(); },
  userRole: async el => {
    try { await api('/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: el.dataset.u, role: el.value }) }); await loadUsers(); toast('Rol actualizado'); }
    catch (e) { toast(e.message, 'err'); await loadUsers(); }
  },
  cfgField: el => {
    if (['totalEst','bolsa','alertAt','image'].includes(el.dataset.k) && !isAdmin()) return toast('Solo el administrador puede cambiar la bolsa, sus umbrales y la imagen del Status cliente.', 'err');
    const key = el.dataset.k, raw = String(el.value || '').trim();
    if (key === 'image' && raw && !/^https?:\/\//i.test(raw)) return toast('La imagen debe tener una URL HTTP o HTTPS válida.','err');
    if (['bolsa','alertAt'].includes(key) && raw !== '' && (!Number.isFinite(Number(raw)) || Number(raw) < 0)) return toast('Introduce un número válido igual o mayor que cero.', 'err');
    cfgOf(el.dataset.c)[key] = ['bolsa','alertAt','totalEst'].includes(key) ? (raw === '' ? '' : Math.max(0, Number(raw) || 0)) : raw;
    S.log=(S.log||[]).concat({id:uid(),at:Date.now(),by:meName(),client:el.dataset.c,txt:`Actualizó configuración de cliente · ${key}: ${raw}`}).slice(-200);
    save(900); checkHourPackAlerts(); softRender();
  },
  stSel: el => { if (el.dataset.k === 'month' && !/^\d{4}-\d{2}$/.test(el.value)) return render(); UI.st[el.dataset.k] = el.value; render(); },
  planDone: el => { const t=T_(el.dataset.id),src=el.dataset.src||'plan',id=String(el.dataset.gid||el.dataset.pid||'');if(!t)return;let p;if(src==='plan')p=(t.plan||[]).find(x=>String(x.id)===id);else if(src==='paso')p=(t.steps||[]).find(x=>String(x.id)===id);else{t.ganttOverrides=t.ganttOverrides||{};p=t.ganttOverrides[id]||(t.ganttOverrides[id]={});}if(!p)return;p.done=el.checked;p.status=el.checked?'Completado':'En curso';if(src==='paso')p.done=el.checked;p.doneAt=el.checked?Date.now():0;p.doneBy=el.checked?meName():'';p.updatedBy=meName();p.updatedAt=Date.now();auditTicket(t,el.checked?'Completó actividad del Gantt':'Reabrió actividad del Gantt',p.text||id);save();render(); },
  planField: el => {
    const t = T_(el.dataset.id); if (!t) return; const k = el.dataset.k, v = String(el.value || '').trim();
    const err = k === 'who' && !v ? 'Toda actividad debe tener un responsable.' : itemSet(t.id, String(el.dataset.gid || el.dataset.pid || ''), { [k]: v });
    if (err) { toast(err, 'err'); return render(); } save(1200); softRender();
  },
  ganttMode: el => { const t=T_(el.dataset.id);if(!t)return;t.ganttOrderMode=el.value==='manual'?'manual':'date';if(t.ganttOrderMode==='manual')(t.plan||[]).forEach((p,i)=>p.order=Number(p.order||i+1));auditTicket(t,'Cambió orden del Gantt',t.ganttOrderMode==='manual'?'Orden manual':'Orden por fecha de inicio');save();render(); },
  planTemplateField: el => { if(!isAdmin()||!S.planTemplate)return;const x=S.planTemplate.items.find(p=>String(p.id)===String(el.dataset.id));if(!x)return;const v=String(el.value||'').trim(),k=el.dataset.k;if(['text','who'].includes(k)&&!v)return toast(k==='who'?'La plantilla requiere responsable en todas las actividades.':'La actividad requiere nombre.','err');if(k==='end'&&x.start&&v&&v<x.start)return toast('La fecha de fin no puede ser anterior al inicio.','err');x[k]=v;if(k==='start'&&x.end&&v&&x.end<v)x.end=v;save(1200); },
  slackPrivacy: el => { UI.slackView.privacy = el.value || 'all'; render(); },
  slackSearch: el => { UI.slackView.q=String(el.value||''); },
  clientStatusSel: el => { UI.clientStatusClient=el.value;render(); },
  stepField: el => { const t = T_(el.dataset.id), k = el.dataset.k, v = el.value.trim(), s = (t.steps || []).find(x => x.id === el.dataset.sid); if (!s || (k === 'text' && !v)) return; const err = itemSet(t.id, s.id, k === 'text' ? { title: v } : k === 'time' ? { end: dueSplit(s.due).date, time: v } : { [k]: v }); if (err) { toast(err, 'err'); return render(); } save(); softRender(); },
  remField: el => { const t = T_(el.dataset.id), r = (t.reminders || []).find(x => x.id === el.dataset.rid); if (!r) return; const o = dueSplit(r.due), d = el.dataset.k === 'date' ? el.value : o.date; if (!d) { toast('El recordatorio necesita una fecha.', 'err'); return render(); } r.due = dueJoin(d, el.dataset.k === 'time' ? el.value : o.time); r.updatedBy = meName(); r.updatedAt = Date.now(); auditTicket(t, 'Cambió fecha de recordatorio', r.text); save(); softRender(); },
  viewLevel: el => { curView().level = el.value; save(); viewEditor(); render(); },
  viewCol: el => { const v = curView(), cur = colsOf(v).slice(); v.cols[v.level] = el.checked ? [...cur, el.dataset.k] : cur.filter(x => x !== el.dataset.k); save(); render(); },
  viewKpi: el => { const v = curView(); v.kpis = el.checked ? [...v.kpis, el.dataset.k] : v.kpis.filter(x => x !== el.dataset.k); save(); render(); },
  viewHide: el => { curView().hidePast = el.checked; save(); render(); },
  calSel: el => { UI.cal[el.dataset.k] = el.value; render(); },
  delivery: el => { const t=T_(el.dataset.id);t.deliveryManual=el.value||'';auditTicket(t,'Actualizó fecha de cierre',el.value||'Sin fecha');save();softRender(); },
  calOpt: el => { UI.cal[el.dataset.k] = el.checked; render(); },
  dfilter: el => { const d = UI.route.id === 'all' ? null : findDash(UI.route.id), f = d ? d.filters : UI.fAll; f[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; save(); render(); },
  linkSlack: el => { if (!isAdmin()) return toast('Solo el administrador puede vincular canales.', 'err'); const t = T_(el.dataset.id), c = C.channels.find(x => x.id === el.value); if (!c) return; if (c.is_member === false) return toast('Invita primero al bot de PM Hub a este canal de Slack.', 'err'); Object.assign(t, { slackId: c.id, slackName: c.name, slackAuto: false, slackManualOff: false, lastSlackTs: '0' }); S.slackNoTicket = (S.slackNoTicket || []).filter(id => String(id) !== String(c.id)); auditTicket(t,'Vinculó canal de Slack',`#${c.name}`); save(); render(); refreshSlack(t).then(() => { save(); render(); }).catch(e => toast(e.message, 'err')); },
  internal: el => {
    const t = T_(el.dataset.id); if (!t) return;
    const from = statusOf(t), next = String(el.value || '');
    t.internal = next;
    const at = Date.now(); t.statusHistory = Array.isArray(t.statusHistory) ? t.statusHistory : [];
    if (from !== statusOf(t)) { t.statusHistory.push({ from, to: statusOf(t), by: meName(), at }); if (t.statusHistory.length > 100) t.statusHistory = t.statusHistory.slice(-100); }
    if (statusOf(t) === 'Cerrado') t.closedAt = t.closedAt || at;
    else if (from === 'Cerrado') t.closedAt = 0;
    auditTicket(t, 'Cambió estado general del ticket', `${from} → ${statusOf(t)}`);
    if (next) stampSig(t, 'estado'); else if (t.sig && t.sig.estado) t.sig.estado = { by: '', at };
    save(1200); render();
  },
  stepDone: el => { const t = T_(el.dataset.id), s = (t.steps || []).find(x => x.id === el.dataset.sid); if (!s) return; s.done = el.checked; s.doneBy = meName(); s.doneAt = Date.now(); auditTicket(t, el.checked ? 'Completó actividad' : 'Reabrió actividad', s.text); save(); render(); },
  remDone: el => { const t=T_(el.dataset.id),r=(t.reminders||[]).find(x=>x.id===el.dataset.rid); if(!r)return;r.done=el.checked;r.doneBy=meName();r.doneAt=Date.now();auditTicket(t,el.checked?'Completó recordatorio':'Reabrió recordatorio',r.text);save();render(); },
  notes: el => { const t=T_(el.dataset.id); t.notes = el.value; auditTicket(t, 'Actualizó notas internas', 'Notas del ticket'); save(); },
  meetTitle: el => { const t=T_(el.dataset.id),m=findMeeting(el.dataset.id,el.dataset.mid);m.title=el.value;auditTicket(t,'Editó título de reunión',m.title);save(); },
  meetText: el => { const t=T_(el.dataset.id),m=findMeeting(el.dataset.id,el.dataset.mid);m.transcript=el.value;auditTicket(t,'Editó transcripción de reunión',m.title||'Reunión');save(); },
  audioFile: el => { const f = el.files[0]; el.value = ''; if (f) saveMeetingAudio(el.dataset.id, el.dataset.mid, f, f.name).then(() => render()); },
  tplPick: el => { UI.tpl[el.dataset.id] = { id: el.value, text: null, edited: false }; render(); },
  tplText: el => { const c = UI.tpl[el.dataset.id]; if (c) { c.text = el.value; c.edited = true; } },
  extra: el => { UI.extra[el.dataset.id] = el.value; },
  pendOver: el => { UI.pend.overdue = el.checked; render(); },
  dailyScope: el => { UI.daily.scope = el.value; UI.dailyText = ''; render(); },
  tplName: el => { const t = S.templates.find(x => x.id === el.dataset.id); t.name = el.value; save(); },
  tplBody: el => { const t = S.templates.find(x => x.id === el.dataset.id); t.body = el.value; save(); },
  set: el => { S.settings[el.dataset.k] = el.dataset.n ? (+el.value || 0) : el.value.trim(); if (['workerUrl', 'appKey'].includes(el.dataset.k)) { C.health = null; } save(); startTimers(); },
  setChk: el => { S.settings[el.dataset.k] = el.checked; save(); },
  importData: el => {
    const f = el.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { try { const o = JSON.parse(r.result); KV_KEYS.forEach(k => { if (o[k] !== undefined) S[k] = o[k]; }); if (o.settings) { const { appKey, workerUrl, ...rest } = o.settings; Object.assign(S.settings, rest); } save(); render(); toast('Copia importada'); } catch (e) { toast('Archivo inválido', 'err'); } };
    r.readAsText(f);
  },
};

/* ---------- acciones PM Hub v4 ---------- */
Object.assign(ACT, {
  clientUpdateEdit: d => clientStatusModal(d.id),
  clientBrandEdit: () => {
    if (!isAdmin()) return toast('Solo el administrador puede configurar el logo del cliente.', 'err');
    const client = String(UI.clientStatusClient || statusClients()[0] || '').trim();
    if (!client) return toast('Selecciona primero un cliente.', 'err');
    openModal(`<div class="row sp"><div><h2>Identidad visual · ${esc(client)}</h2><p class="muted sm">Pega la URL HTTPS del logo. Si lo dejas vacío, no se mostrará ningún recuadro ni iniciales.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div><label class="lb">URL del logo o imagen</label><input type="url" id="client_brand_url" value="${esc(cfgGet(client).image || '')}" placeholder="https://..."><div class="row sp" style="margin-top:14px"><span class="muted sm">La imagen se comparte con todos los usuarios del cliente.</span><button class="btn pri" data-act="clientBrandSave" data-client="${esc(client)}">Guardar logo</button></div>`);
  },
  clientBrandSave: d => {
    if (!isAdmin()) return toast('Solo el administrador puede configurar el logo del cliente.', 'err');
    const client = String(d.client || UI.clientStatusClient || '').trim();
    if (!client) return toast('Selecciona primero un cliente.', 'err');
    const image = String(($('#client_brand_url') || {}).value || '').trim();
    if (image && !/^https?:\/\//i.test(image)) return toast('La imagen debe tener una URL HTTP o HTTPS válida.', 'err');
    cfgOf(client).image = image; auditAdmin('Actualizó logo de Status cliente', client);
    save(900, 'status'); closeModal(); render(); toast(image ? 'Logo del cliente guardado.' : 'Logo retirado; no se mostrarán iniciales.');
  },
  clientStatusSave: d => {
    if (!canEditModule('status')) return toast('No tienes permiso para publicar el Status del cliente.', 'err');
    const t=statusRecordById(d.id); if(!t) return;
    const status=String(($('#cu_status')||{}).value||'En evaluación'), summary=String(($('#cu_summary')||{}).value||'').trim(), current=String(($('#cu_current')||{}).value||'').trim(), next=String(($('#cu_next')||{}).value||'').trim(), published=!!(($('#cu_publish')||{}).checked);
    if(published && (!summary||!current||!next)) return toast('Para publicar debes completar resumen, dónde estamos y siguientes pasos.', 'err');
    S.clientUpdates=S.clientUpdates||[]; let x=clientUpdateFor(t);
    if(!x){x={id:uid(),recordId:String(t.id),history:[]};S.clientUpdates.push(x);}
    const now=Date.now(), by=meName(); Object.assign(x,{client:t.client||'',ticketNo:t.ticketNo||'',subject:t.subject||'',status,summary,current,next,published,updatedAt:now,updatedBy:by});
    if(published){x.publishedAt=now;x.publishedBy=by;} else {x.publishedAt=0;x.publishedBy='';}
    x.history=Array.isArray(x.history)?x.history:[];x.history.push({id:uid(),at:now,by,action:published?'Publicó Status cliente':'Guardó borrador de Status cliente'});if(x.history.length>80)x.history=x.history.slice(-80);
    auditTicket(t,published?'Publicó Status cliente':'Actualizó borrador de Status cliente',`${t.client} · ${t.subject}`);save(1200);closeModal();render();toast(published?'Status publicado para el cliente.':'Borrador del Status cliente guardado.');
  },
  slackRefresh: () => { UI.slackView.loading = true; UI.slackErr = ''; render(); syncSlack(true); },
  slackRepair: () => repairSlackApprovals(),
  slackChannelAdd: d => toggleSlackNoTicket(d.id, true),
  slackChannelAddSave: d => {
    const id = String(d.id || ''), client = String(($('#slack_space_client') || {}).value || '').trim(), title = String(($('#slack_space_title') || {}).value || '').trim();
    toggleSlackNoTicket(id, true, client, title);
  },
  slackClientCreateOpen: d => {
    if (!isAdmin()) return toast('Solo la administradora principal puede crear clientes.', 'err');
    const id = String(d.id || '');
    const client = String(($('#slack_space_client') || {}).value || '').trim();
    const title = String(($('#slack_space_title') || {}).value || '').trim();
    slackClientCreateModal(id, { client, title });
  },
  slackClientCreateCancel: () => {
    const draft = UI.slackClientDraft || {};
    UI.slackClientDraft = null;
    if (draft.id) return slackChannelAssignModal(draft.id, draft);
    closeModal();
  },
  slackClientCreateSave: () => {
    if (!isAdmin()) return toast('Solo la administradora principal puede crear clientes.', 'err');
    const draft = UI.slackClientDraft || {};
    const id = String(draft.id || '');
    const rawName = String(($('#slack_new_client_name') || {}).value || '').trim().replace(/\s+/g, ' ');
    if (!id) return toast('No se identificó el canal al que se asignará el cliente.', 'err');
    if (rawName.length < 2) return toast('Escribe un nombre de cliente válido.', 'err');
    if (rawName.length > 100) return toast('El nombre del cliente no puede superar 100 caracteres.', 'err');
    const channel = (C.channels || []).find(c => String(c.id) === id);
    if (!channel) return toast('No se encontró el canal Slack. Actualiza los canales e inténtalo de nuevo.', 'err');
    if (channel.is_member !== true) return toast('El bot de PM Hub debe tener acceso al canal antes de asignarlo.', 'err');
    if (Object.values(S.tickets || {}).some(t => !isSlackOnlyRecord(t) && String(t.slackId || '') === id) || channel.linkedToZendesk) {
      return toast('Este canal ya está vinculado a un ticket Zendesk y no puede convertirse en Solo Slack.', 'err');
    }
    const existing = clientOptions().find(name => cmp(name) === cmp(rawName));
    const client = existing || rawName;
    if (!existing) {
      S.clientCfg = S.clientCfg || {};
      S.clientCfg[client] = {
        bolsa: '', plataforma: '', totalEst: '', alertAt: 2, image: '',
        createdAt: Date.now(), createdBy: meName()
      };
      S.log = (S.log || []).concat({
        id: uid(), tid: slackOnlyRecordId(id), at: Date.now(), by: meName(),
        client, txt: `Creó el cliente ${client} desde la asignación de Slack`
      }).slice(-200);
      auditAdmin('Creó cliente', client);
    }
    const title = String(draft.title || '').trim();
    UI.slackClientDraft = null;
    closeModal();
    toggleSlackNoTicket(id, true, client, title);
    if (!existing) toast(`Cliente «${client}» creado y asignado al canal.`);
  },
  slackChannelAssignSave: d => {
    if (!isAdmin()) return toast('Solo el administrador principal puede activar o editar tickets Slack.', 'err');
    const id = String(d.id || ''), title = String(($('#slack_space_title') || {}).value || '').trim();
    const typeCode = String(($('#slack_space_type') || {}).value || 'evo').toLowerCase();
    const channel = C.channels.find(c => String(c.id) === id);
    if (!channel || channel.is_member !== true) return toast('El bot de PM Hub debe pertenecer al canal antes de activarlo.', 'err');
    const prior = S.tickets[slackOnlyRecordId(id)] || {};
    const client = String(prior.client || channel.slackClient || channel.client || (manualOfChannel(channel) || {}).client || channel.name || '').trim();
    const approved = (S.slackNoTicket || []).map(String).includes(id);
    if (!approved) {
      closeModal();
      return toggleSlackNoTicket(id, true, client, title, typeCode);
    }
    S.slackSpaces = S.slackSpaces || {};
    S.slackSpaces[id] = { ...(S.slackSpaces[id] || {}), clients: client ? [client] : [], typeCode, ...(title ? { title } : {}), assignedBy: meName(), updatedAt: Date.now(), active: true };
    const record = ensureSlackOnlyTicket(channel, client, title);
    if (record) {
      record.client = client;
      record.slackTypeCode = typeCode;
      if (!record.ticketCode || !record.ticketCode.startsWith(`${typeCode.toUpperCase()}-SL-`)) record.ticketCode = nextSlackTicketCode(channel, client, typeCode);
      if (title) record.subject = title;
      auditTicket(record, 'Actualizó ticket Solo Slack', `#${channel.name} · ${record.ticketCode}`);
    }
    auditAdmin('Actualizó ticket Solo Slack', `#${channel.name} · ${record?.ticketCode || ''}`);
    save(700, 'slack'); closeModal(); openSlackOnlyWorkspace(slackOnlyRecordId(id));
  },
  slackChannelAssign: d => slackChannelAssignModal(d.id),
  slackChannelRemove: d => toggleSlackNoTicket(d.id, false),
  openSlackOnlyTicket: async d => openSlackOnlyWorkspace(String(d.id || '')),
  slackOnlyRefresh: async d => {
    try { const r = await refreshSlackOnlyTicket(String(d.id || UI.route.id), true); render(); toast(`Slack actualizado · ${r.messages} mensaje(s), ${r.members} integrante(s).`); }
    catch (e) { toast('No se pudo actualizar el ticket Slack: ' + e.message, 'err'); }
  },
  slackTab: d => { const next = d.tab === 'detail' && UI.slackView.detail ? 'detail' : 'channels'; UI.slackView.tab = next; render(); },
  slackChannelOpen: async d => {
    const c = C.channels.find(x => String(x.id) === String(d.id));
    if (!c) return toast('No se encontró el canal. Actualiza la lista de Slack.', 'err');
    if (c.is_member !== true) return toast('El bot de PM Hub no pertenece a este canal. Invítalo antes de consultar o activar el seguimiento.', 'err');
    const channelId = String(c.id);
    const linkedTicket = Object.values(S.tickets || {}).find(t => !isSlackOnlyRecord(t) && String(t.slackId || '') === channelId);
    if (linkedTicket) {
      try {
        await refreshSlack(linkedTicket);
        go('ticket', String(linkedTicket.id)); save(900, 'ticket'); render();
      } catch (e) {
        if (!isAdmin() && e.status === 403) { await syncShared(true).catch(() => {}); render(); return toast('No tienes membresía activa en el canal Slack de este ticket.', 'err'); }
        toast('No se pudo validar el canal Slack asociado: ' + e.message, 'err');
      }
      return;
    }
    const approved = (S.slackNoTicket || []).map(String).includes(channelId) || c.approvedAsSlackTicket === true;
    if (approved) return openSlackOnlyWorkspace(slackOnlyRecordId(channelId));
    if (!isAdmin()) return toast('Este canal todavía no está aprobado por el administrador.', 'err');
    UI.slackView.origin = UI.route.v; UI.slackView.selected = c.id; UI.slackView.loading = true; UI.slackView.detail = null; UI.slackView.tab = 'detail'; UI.slackView.detailTab = 'activity'; render();
    try {
      const j = await api('/slack/history?channel=' + encodeURIComponent(c.id) + '&limit=100');
      if (j.missing) throw new Error('El bot no puede leer este canal. Comprueba que esté agregado al canal.');
      UI.slackView.detail = { channel: c, messages: j.messages || [], users: j.users || {}, members: j.members || [], userNamesAvailable: j.userNamesAvailable };
    } catch (e) {
      toast('No se pudo abrir el canal: ' + e.message, 'err'); UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.tab = 'channels';
    }
    UI.slackView.loading = false; render();
  },
  slackChannelClose: () => { UI.slackView.selected='';UI.slackView.detail=null;UI.slackView.tab='channels';render(); },
  slackLinkTicketModal: d => slackLinkTicketModal(d.id),
  slackLinkTicketSave: d => {
    if(!isAdmin()) return; const id=String(($('#sl_ticket')||{}).value||''),t=T_(id),c=C.channels.find(x=>String(x.id)===String(d.channel));if(!t||isSlackOnlyRecord(t)||!c)return toast('Selecciona un ticket Zendesk válido.','err');if(c.is_member===false)return toast('Invita primero al bot de PM Hub a este canal de Slack.','err');
    Object.assign(t,{slackId:c.id,slackName:c.name,slackAuto:false,slackManualOff:false,lastSlackTs:'0'});S.slackNoTicket=(S.slackNoTicket||[]).filter(x=>String(x)!==String(c.id));auditTicket(t,'Vinculó canal de Slack',`#${c.name}`);save(1200);closeModal();UI.slackView.selected='';UI.slackView.detail=null;UI.slackView.tab='channels';render();refreshSlack(t).then(()=>{save();render();}).catch(e=>toast(e.message,'err'));toast('Canal vinculado al ticket.');
  },
  toggleRail: () => {
    UI.railCollapsed = !UI.railCollapsed;
    try { localStorage.setItem(RAIL_KEY, JSON.stringify(UI.railCollapsed)); } catch {}
    render();
  },
  portfolioSelectAll: () => {
    PORTFOLIO.selected = portfolioProjects().map(p => p.name);
    savePortfolio(); render();
  },
  portfolioClearSelection: () => {
    PORTFOLIO.selected = [];
    savePortfolio(); render();
  },
  portfolioOpenProject: d => {
    const client = String(d.client || '').trim();
    if (!client) return;
    UI.fAll = { ...(UI.fAll || {}), client, q: '', types: [], status: '', owner: '', slack: '', attention: false };
    go('tickets');
  },
  portfolioAI: () => {
    if (!isAdmin()) return toast('Solo el administrador principal puede ejecutar análisis con IA.', 'err');
    const projects = portfolioAIProjects();
    const ids = [...new Set(projects.flatMap(p => p.tickets.map(t => String(t.id))))];
    if (!ids.length) return toast(PORTFOLIO.aiMode === 'off' ? 'La IA está desactivada en esta vista.' : 'Selecciona al menos un proyecto o cambia el alcance de IA.', 'err');
    UI.aiMenu = { label: portfolioScopeLabel(projects), ids, scope: 'novedades', acts: { analyze: true, tech: false, brief: true, owed: false, daily: false } };
    openAiMenu();
  },
  triageEval: d => evaluateRequirement(T_(d.id)),
  reqComposer: d => {
    const t = T_(d.id);
    if (!t) return toast('No se encontró el ticket para completar el formato.', 'err');
    if (!canOpenTicket(t.id)) return toast('No tienes acceso a este ticket.', 'err');
    openModal(requirementComposerHTML(t));
  },
  reqComposerSave: d => {
    const t = T_(d.id);
    if (!t) return toast('No se encontró el ticket.', 'err');
    if (!canEditModule('ticket')) return toast('No tienes permiso para editar el formato.', 'err');
    const original = document.getElementById('reqComposerOriginal_' + String(d.id));
    const formatted = document.getElementById('reqComposerFormatted_' + String(d.id));
    t.requirement = t.requirement || defaultRequirement(t);
    if (original) t.requirement.originalRequest = String(original.value || '').slice(0, 30000);
    if (formatted) t.requirement.formattedRequest = String(formatted.value || '').slice(0, 30000);
    t.requirement.lastEditedAt = Date.now();
    t.requirement.lastEditedBy = meName();
    auditTicket(t, 'Guardó el formato del requerimiento', formatted ? 'Actualizó el texto original y la plantilla estructurada' : 'Guardó el texto original del cliente');
    save();
    render();
    openModal(requirementComposerHTML(t));
    toast('El texto y el formato quedaron guardados en el ticket.');
  },
  reqComposerOpenTicket: d => {
    const fn = ACT.openTicket;
    closeModal();
    if (fn) return fn({ id: d.id, tab: 'req' });
  },
  reqAnalyzeText: async d => {
    const t = T_(d.id);
    if (!t || !isAdmin()) return toast('Solo el administrador principal puede organizar requerimientos con IA.', 'err');
    const input = document.getElementById('reqComposerOriginal_' + String(d.id)) || document.getElementById('reqOriginalRequest_' + String(d.id));
    const original = String(input?.value ?? t.requirement?.originalRequest ?? '').trim();
    if (!original) return toast('Pega primero el texto original del requerimiento.', 'err');
    t.requirement = t.requirement || defaultRequirement(t);
    t.requirement.originalRequest = original.slice(0, 30000);
    auditTicket(t, 'Pegó texto original del requerimiento', `${t.requirement.originalRequest.length} caracteres guardados para evaluación`);
    save(900);
    const btn = Array.from(document.querySelectorAll('[data-act="reqAnalyzeText"]')).find(el => String(el.dataset.id) === String(d.id));
    if (btn) { btn.disabled = true; btn.textContent = 'Organizando con IA…'; }
    const ok = await evaluateRequirement(t, { force: true, applyTemplate: true });
    openModal(requirementComposerHTML(t));
    if (ok) toast('Documento completo generado. Revísalo y guarda el resultado en el ticket.');
  },
  triageCopy: d => { const t=T_(d.id), x=t?.triage?.data; if(!x) return; const msg=x.message_to_team||x.slack_message||`Buenas tardes, recibí el requerimiento de ${t.client||'este cliente'} (${esc(tRef(t))}). ${x.executive_summary||t.subject}\n\nRuta sugerida: ${ROUTE_LABEL[x.route?.decision]||x.route?.decision||'Por definir'}. Pendientes por confirmar: ${(x.quality?.missing||[]).join('; ')||'revisar con el equipo'}.`; copy(msg); },
  triageApply: d => { const t=T_(d.id), x=t?.triage?.data; if(!x) return; if(!confirm(`¿Confirmas clasificar el ticket ${esc(tRef(t))} como «${TRIAGE_LABEL[x.classification]||x.classification}»?`)) return; const map={proyecto_nuevo:'pry',evolutivo:'evo',deuda_tecnica:'dt'}; if(map[x.classification]) t.type=map[x.classification]; t.triage.appliedAt=Date.now(); t.triage.appliedBy=meName(); auditTicket(t,'Confirmó clasificación de requerimiento',TRIAGE_LABEL[x.classification]||x.classification); save(); render(); toast('Clasificación confirmada y registrada.'); },
  triageRoute: d => triageRouteModal(d.id),
  triageRouteSave: d => { const t=T_(d.id),x=t?.triage?.data;if(!t||!x)return;const routeCode=String(($('#triage_pm_route')||{}).value||''),owner=String(($('#triage_pm_owner')||{}).value||'').trim(),reason=String(($('#triage_pm_reason')||{}).value||'').trim();if(!routeCode||!owner||!reason)return toast('Completa ruta, responsable y justificación.','err');if(routeCode==='evaluacion_tecnica'&&!x.route?.ready_for_technology)return toast('La evaluación IA indica que aún no se cumplen las condiciones preliminares para derivar a Tecnología.','err');const route=ROUTE_LABEL[routeCode]||routeCode;t.triage.decision={routeCode,route,owner,reason,readyForTechnology:!!x.route?.ready_for_technology,at:Date.now(),by:meName()};t.requirement=t.requirement||defaultRequirement(t);t.requirement.workflowStage='decision';t.requirement.pmDecision=route;t.requirement.routeDecision=route;t.requirement.routeReason=reason;t.requirement.nextOwner=owner;t.requirement.decisionDate=isoDay(new Date());auditTicket(t,'Registró decisión de ruta PM',`${route} · responsable: ${owner} · ${reason}`);save();closeModal();render();toast('Decisión del Project Manager registrada.'); },
  reqStage: d => { const t=T_(d.id); if(!t||!isAdmin()) return; t.requirement=t.requirement||defaultRequirement(t); const now=Date.now(); if(d.stage==='received'){t.requirement.receivedAt=now;t.requirement.receivedBy=meName();t.requirement.workflowStage='received';auditTicket(t,'Registró recepción del formato de requerimiento','Formato recibido para revisión');} else if(d.stage==='understood'){if(!t.requirement.receivedAt)return toast('Primero registra la recepción del formato.','err');const r=t.requirement;if(!String(r.currentSituation||'').trim()||!String(r.problemNeed||'').trim()||!String(r.objective||'').trim())return toast('Antes de confirmar la comprensión, completa en el formato: situación actual, problema o necesidad y objetivo.','err');t.requirement.understoodAt=now;t.requirement.understoodBy=meName();t.requirement.workflowStage='understood';auditTicket(t,'Confirmó comprensión del requerimiento','Situación actual, problema/necesidad y objetivo revisados antes de la evaluación IA');} save();render();toast(d.stage==='received'?'Recepción del formato registrada.':'Comprensión del requerimiento confirmada.'); },
  triageDeriveTech: d => { const t=T_(d.id), x=t?.triage?.data; if(!t||!x||!t.triage?.decision)return; if(!x.route?.ready_for_technology||t.triage?.decision?.routeCode!=='evaluacion_tecnica'||!t.triage?.decision?.readyForTechnology)return toast('La evaluación y la decisión del PM no habilitan todavía la derivación formal a Tecnología.','err'); if(!confirm('¿Confirmas la derivación del requerimiento a Tecnología? Esta acción quedará registrada con tu usuario.'))return; t.requirement=t.requirement||defaultRequirement(t); t.requirement.workflowStage='technology';t.requirement.derivedAt=Date.now();t.requirement.derivedBy=meName();t.requirement.documentStatus='Para evaluación técnica';t.internal='Listo para Tecnología'; if(!(t.steps||[]).some(s=>norm(s.text)==='evaluacion tecnica del requerimiento'))pushStep(t,'siguiente',{texto:'Evaluación técnica del requerimiento',responsable:'inference',encargado:t.triage.decision.owner||'Tecnología'},'Manual'); auditTicket(t,'Derivó requerimiento a Tecnología',t.triage.decision.reason||'Derivación aprobada por el PM');save();render();toast('Derivación a Tecnología registrada.'); },
  pmPlaybookSave: () => { S.settings.pmPlaybook = String(($('#pmPlaybookDraft')||{}).value||'').trim().slice(0,3500); auditAdmin('Actualizó criterios del PM Assistant',''); save(); render(); toast('Criterios guardados. PM Assistant los utilizará en próximos análisis.'); },
  triageAddRule: d => { const t=T_(d.id), candidate=String(t?.triage?.data?.admin_recommendation?.learning_candidate||'').trim(); if(!candidate) return; const cur=String(S.settings.pmPlaybook||''); if(cur.toLowerCase().includes(candidate.toLowerCase())) return toast('Ese criterio ya está guardado.'); if(!confirm('¿Guardar este criterio para futuras evaluaciones? Solo se añadirá si lo confirmas.')) return; S.settings.pmPlaybook=(cur?cur+'\n':'')+'- '+candidate; S.settings.pmPlaybook=S.settings.pmPlaybook.slice(0,3500); auditAdmin('Añadió criterio de aprendizaje del PM Assistant',candidate); save(); render(); toast('Criterio guardado para próximas evaluaciones.'); },
  reqFromTriage: d => { const t=T_(d.id), x=t?.triage?.data; if(!x) return; const r=t.requirement=t.requirement||defaultRequirement(t); r.client=t.client||r.client; r.title=t.subject||r.title; r.serviceType=TRIAGE_LABEL[x.classification]||r.serviceType; applyTriageTemplateToRequirement(t,{onlyEmpty:false}); auditTicket(t,'Trasladó recomendación de IA al formato de requerimientos','Revisar y completar antes de derivar'); save(); render(); toast('Datos y estructura de la evaluación trasladados a la ficha. Revisa y completa.'); },
  reqExport: d => { const t=T_(d.id); if(!t) return; download(`Requerimiento-${t.id}-${(t.client||'Cliente').replace(/[^a-z0-9]+/gi,'-')}.doc`, requirementDocHTML(t), 'application/msword'); },
  ticketAclLoad: async d => { if(!canOpenTicket(d.id)) return; try { const j=await api('/ticket-access?ticket='+encodeURIComponent(d.id)); UI.ticketAcl[d.id]=j; render(); } catch(e) { toast('No se pudo cargar el acceso: '+e.message,'err'); } },
  ticketAclSave: async d => { if(!isAdmin()) return; const channelId=($('#acl_channel')||{}).value||''; const selectedChannel=C.channels.find(c=>String(c.id)===String(channelId)); if(channelId && (!selectedChannel || selectedChannel.is_member===false)) return toast('Invita primero al bot de PM Hub al canal seleccionado.','err'); try { await api('/ticket-access',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({ticket:d.id,channelId,manualUsers:[]})}); const j=await api('/ticket-access?ticket='+encodeURIComponent(d.id)); UI.ticketAcl[d.id]=j; const t=T_(d.id); if(t){t.slackId=channelId; const ch=C.channels.find(x=>x.id===channelId); t.slackName=ch?ch.name:''; if(channelId) S.slackNoTicket=(S.slackNoTicket||[]).filter(x=>String(x)!==String(channelId)); save();} render(); toast('Canal de Slack actualizado. El acceso depende de la membresía real.'); } catch(e) { toast('No se pudo guardar el canal: '+e.message,'err'); } },
  clientMeetingsGo: d => { UI.clientMeetings.client=d.client||''; go('meetings'); },
});

Object.assign(ACT, {
  ticketStatusAdd: () => {
    if(!isAdmin()) return;
    const el=$('#ticketStatusNew'), value=String(el?.value||'').trim();
    if(!value) return toast('Escribe el nombre del nuevo estado.','err');
    if(ticketStatusOptions().some(x=>cmp(x)===cmp(value))) return toast('Ese estado ya existe.','err');
    S.customTicketStatuses=S.customTicketStatuses||[]; S.customTicketStatuses.push(value);
    auditAdmin('Añadió estado general de ticket',value); save(800); render(); toast('Estado añadido.');
  },
  ticketStatusRename: d => {
    if(!isAdmin()) return;
    const i=Number(d.index), old=(S.customTicketStatuses||[])[i]; if(!old)return;
    const value=String(prompt('Nuevo nombre del estado',old)||'').trim();
    if(!value||value===old)return;
    if(ticketStatusOptions().some(x=>cmp(x)===cmp(value)))return toast('Ya existe un estado con ese nombre.','err');
    S.customTicketStatuses[i]=value;
    for(const t of [...Object.values(S.tickets||{}),...(S.statusManual||[])]) if(t.internal===old){const at=Date.now();t.internal=value;t.statusHistory=Array.isArray(t.statusHistory)?t.statusHistory:[];t.statusHistory.push({from:old,to:value,by:meName(),at});auditTicket(t,'Renombró estado general',`${old} → ${value}`);}
    auditAdmin('Renombró estado general',`${old} → ${value}`);save(800);render();toast('Estado actualizado.');
  },
  ticketStatusDelete: d => {
    if(!isAdmin())return;
    const i=Number(d.index), value=(S.customTicketStatuses||[])[i]; if(!value)return;
    const used=[...Object.values(S.tickets||{}),...(S.statusManual||[])].some(t=>t.internal===value);
    if(used)return toast('No se puede quitar: hay tickets que todavía utilizan este estado. Cambia primero esos tickets.','err');
    if(!confirm(`¿Quitar el estado «${value}»? No se eliminará el historial anterior.`))return;
    S.customTicketStatuses.splice(i,1);auditAdmin('Quitó estado general',value);save(800);render();toast('Estado retirado.');
  },
  globalPlanTemplateApply: () => globalPlanTemplateModal(),
  globalPlanTemplateConfirm: () => {
    if(!isAdmin())return;
    const client=String($('#gpt_client')?.value||'').trim(), project=String($('#gpt_project')?.value||'').trim(), assignedUser=String($('#gpt_assigned_user')?.value||'').trim();
    if(!client||!project)return toast('Completa cliente y proyecto para aplicar la plantilla.','err');
    const tpl=S.planTemplate||defaultPlanTemplate();
    const existing=new Set((S.globalPlan||[]).filter(x=>cmp(x.client)===cmp(client)&&cmp(x.project)===cmp(project)).map(x=>norm(x.title)));
    let added=0;
    S.globalPlan=S.globalPlan||[];
    for(const phase of tpl.items||[]){
      if(existing.has(norm(phase.text)))continue;
      S.globalPlan.push({id:uid(),title:phase.text,client,project,who:String(phase.who||'Project Manager (por definir)'),assignedUser,start:phase.start||'',end:phase.end||phase.start||'',area:phase.area||'Proyectos',kind:phase.kind||'tarea',status:phase.status||'Por iniciar',done:false,source:'template',order:S.globalPlan.length+1,templateId:tpl.id,createdAt:Date.now(),createdBy:meName(),updatedAt:Date.now(),updatedBy:meName()});
      added++;
    }
    auditAdmin('Aplicó plantilla Gantt al proyecto',`${tpl.name} · ${project} · ${client} · ${added} fases`);
    save(900);closeModal();render();toast(added?`Se agregaron ${added} fases al Gantt general.`:'La plantilla ya estaba aplicada a ese proyecto.');
  },
  planTemplateRestore: () => { if(!isAdmin())return; if(!confirm('¿Restaurar la plantilla predeterminada de 15 fases?'))return; S.planTemplate=defaultPlanTemplate();auditAdmin('Restauró plantilla predeterminada Gantt',S.planTemplate.name);save(800);render(); },
  slackAddToGantt: d => { UI.ganttPrefillChannel=String(d.id||''); go('gantt'); },
  slackChannelRefresh: async d => { const c=C.channels.find(x=>String(x.id)===String(d.id)); if(!c)return; UI.slackView.loading=true;render(); try{const j=await api('/slack/history?channel='+encodeURIComponent(c.id)+'&limit=100');UI.slackView.detail={channel:c,messages:j.messages||[],users:j.users||{},members:j.members||[],userNamesAvailable:j.userNamesAvailable};}catch(e){toast('No se pudo actualizar el canal: '+e.message,'err');} UI.slackView.loading=false;render(); },
  globalPlanAdd: () => {
    if(!canEditModule('gantt'))return;
    const title=String($('#gpl_title')?.value||'').trim(),client=String($('#gpl_client')?.value||'').trim(),project=String($('#gpl_project')?.value||'').trim(),who=String($('#gpl_who')?.value||'').trim(),start=String($('#gpl_start')?.value||''),end=String($('#gpl_end')?.value||''),source=String($('#gpl_source')?.value||'manual'),channelId=String($('#gpl_channel')?.value||''),ticketId=String($('#gpl_ticket')?.value||'');
    if(!title||!client||!who)return toast('Completa actividad, cliente y responsable.','err');
    if(!isAdmin()&&!clientOk(client))return toast('No puedes crear actividades para un cliente no asignado.','err');
    if(start&&end&&end<start)return toast('La fecha de cierre no puede ser anterior al inicio.','err');
    if(source==='slack'&&!channelId)return toast('Selecciona el canal de Slack de origen.','err');
    if(source==='zendesk'&&!ticketId)return toast('Selecciona el ticket Zendesk relacionado.','err');
    const ch=C.channels.find(x=>x.id===channelId), t=ticketId?S.tickets[ticketId]:null;
    const assignedUser=String($('#gpl_assigned_user')?.value||'').trim();const item={id:uid(),title,client,project:project||(t?t.subject:'Actividad general'),who,assignedUser,start,end,area:String($('#gpl_area')?.value||'Proyectos').trim(),kind:String($('#gpl_kind')?.value||'tarea'),status:String($('#gpl_status')?.value||'Por iniciar'),done:String($('#gpl_status')?.value||'Por iniciar')==='Completado',doneAt:String($('#gpl_status')?.value||'Por iniciar')==='Completado'?Date.now():0,doneBy:String($('#gpl_status')?.value||'Por iniciar')==='Completado'?meName():'',source:['slack','zendesk','status','meeting'].includes(source)?source:'manual',channelId:source==='slack'?channelId:'',channelName:ch?.name||'',ticketId:source==='zendesk'?ticketId:'',order:(S.globalPlan||[]).length+1,createdAt:Date.now(),createdBy:meName(),updatedAt:Date.now(),updatedBy:meName()};
    S.globalPlan=S.globalPlan||[];S.globalPlan.push(item);S.log=(S.log||[]).concat({id:uid(),at:Date.now(),by:meName(),client,txt:`Agregó actividad al Gantt general: ${title}`}).slice(-200);save(900);render();toast('Actividad agregada al Gantt general.');
  },
  globalPlanDelete: d => {
    if(!canEditModule('gantt'))return;
    const p=(S.globalPlan||[]).find(x=>String(x.id)===String(d.id));if(!p)return;
    if(!confirm(`¿Eliminar la actividad «${p.title}» del Gantt general?`))return;
    S.globalPlan=S.globalPlan.filter(x=>String(x.id)!==String(d.id));
    S.log=(S.log||[]).concat({id:uid(),at:Date.now(),by:meName(),client:p.client||'',txt:`Eliminó del Gantt general: ${p.title}`}).slice(-200);
    auditAdmin('Eliminó actividad del Gantt general',p.title);save(900);render();
  },
  globalPlanMove: d => {
    if(!canEditModule('gantt'))return;
    const list=(S.globalPlan||[]).slice().sort((a,b)=>Number(a.order||0)-Number(b.order||0));
    const i=list.findIndex(x=>String(x.id)===String(d.id)),j=i+Number(d.dir||0);
    if(i<0||j<0||j>=list.length)return;
    [list[i],list[j]]=[list[j],list[i]];
    list.forEach((x,n)=>{x.order=n+1;x.updatedBy=meName();x.updatedAt=Date.now();});
    S.globalPlan=list;save(900);render();
  },
  kpiTab: d => { UI.kpiTab=['tickets','hitos','history','dashboard','catalog','gantt'].includes(d.tab)?d.tab:'tickets';if(d.tab==='history')UI.kf.hist=null;render(); },
  kpiGanttConfig: () => { UI.kpiTab='gantt'; go('kpis'); },
  kpiAdd: () => kpiEditModal(),
  kpiEdit: d => (S.kpiCatalog||[]).some(k=>k.id===d.id&&k.source==='facts') ? ACT.kfEdit(d) : kpiEditModal(d.id),
  hitoAdd: () => hitoAddModal(),
  hitoAddSave: () => hitoAddSave(),
  phaseKpiAdd: d => hitoAddSave(d.key),
  hitoPick: () => { closeModal(); UI.ganttHitos = true; UI.globalGanttScope = 'all'; go('gantt'); },
  ganttHitos: () => { UI.ganttHitos = true; render(); },
  kpiTabs: () => kpiTabsModal(),
  kpiTabsSave: () => kpiTabsSave(),
  hitoDone: d => hitoDoneModal(d.id),
  hitoDoneSave: d => hitoDoneSave(d.id),
  kpiDelete: d => {
    if(!isAdmin())return;
    const k=(S.kpiCatalog||[]).find(x=>x.id===d.id);if(!k)return;
    if(!confirm(`¿Archivar el KPI «${k.name}»? Deja de mostrarse, pero conserva sus mediciones y cierres.`))return;
    k.archived=true;k.active=false;k.updatedAt=Date.now();k.updatedBy=meName();auditAdmin('Archivó KPI',k.name);save(500);render();
  },
  kpiMeasure: d => { if(!canEditModule('kpis'))return;kpiMeasureModal(d.id); },
  kpiDetail: d => kpiDetailModal(d.id, d.period || UI.kpiPeriod, d.client || UI.kpiClient || '*'),
  kpiSnapshotSave: () => kpiSnapshotSave(),
  kpiMeasureSave: d => {
    if(!canEditModule('kpis'))return;
    const k=(S.kpiCatalog||[]).find(x=>x.id===d.id);if(!k)return;
    const period=String($('#kpm_period')?.value||''), raw=String($('#kpm_value')?.value||'').trim(), scope=String($('#kpm_client')?.value||'*'), note=String($('#kpm_note')?.value||'').trim(), analysis=String($('#kpm_analysis')?.value||'').trim();
    if(!/^\d{4}-\d{2}$/.test(period)||raw===''||!Number.isFinite(Number(raw)))return toast('Completa un periodo y un valor numérico válido.','err');
    if(!isAdmin()&&(!scope||scope==='*'||!clientOk(scope)))return toast('Selecciona un cliente que tengas asignado.','err');
    const client=scope==='*'?'':scope;
    S.kpiMeasurements=S.kpiMeasurements||[];
    let m=S.kpiMeasurements.find(x=>x.kpiId===k.id&&x.period===period&&String(x.client||'')===client);
    const now=Date.now(),by=meName();
    if(!m){m={id:uid(),kpiId:k.id,period,client};S.kpiMeasurements.push(m);}
    Object.assign(m,{value:Number(raw),note,analysis,by,recordedBy:by,evaluatedBy:by,at:now});
    UI.kpiPeriod=period;UI.kpiClient=scope;
    S.log=(S.log||[]).concat({id:uid(),at:now,by,client:client||'',txt:`Registró y evaluó KPI: ${k.name} · ${period} · ${raw}${k.unit||''}`}).slice(-200);
    auditAdmin('Registró medición KPI',`${k.name} · ${period} · ${raw}${k.unit||''}`);
    save(900);closeModal();render();toast('Medición guardada con usuario y fecha.');
  },
  kpiCatalogSave: d => {
    if(!isAdmin())return;
    const name=String($('#kpe_name')?.value||'').trim(),source=String($('#kpe_source')?.value||'manual'),metric=String($('#kpe_metric')?.value||'manual'),unit=String($('#kpe_unit')?.value||'').trim(),targetRaw=String($('#kpe_target')?.value||'').trim(),direction=String($('#kpe_direction')?.value||'min'),frequency=String($('#kpe_frequency')?.value||'Mensual').trim(),owner=String($('#kpe_owner')?.value||'').trim(),iso=String($('#kpe_iso')?.value||'').trim(),formula=String($('#kpe_formula')?.value||'').trim();
    if(!name||!unit||!owner||!formula)return toast('Completa nombre, unidad, responsable y fórmula.','err');
    if(source==='gantt'&&!['completion','onTime','overdue','unassigned','coverage','milestones','cycleTime'].includes(metric)&&!isHitoMetric(metric))return toast('Selecciona una métrica Gantt válida.','err');
    const id=String(d.id||uid()),old=(S.kpiCatalog||[]).find(x=>x.id===id),k={id,name,source,metric:source==='gantt'?metric:'manual',unit,target:targetRaw===''?null:Number(targetRaw),direction,frequency,owner,iso,formula,group:source==='gantt'?(isHitoMetric(metric)?'Hitos':'Planificación'):'SGSI',active:old?old.active!==false:true,createdAt:old?.createdAt||Date.now(),createdBy:old?.createdBy||meName(),updatedAt:Date.now(),updatedBy:meName()};
    if(targetRaw!==''&&!Number.isFinite(k.target))return toast('La meta debe ser numérica.','err');
    S.kpiCatalog=S.kpiCatalog||[];const idx=S.kpiCatalog.findIndex(x=>x.id===id);if(idx>=0)S.kpiCatalog[idx]=k;else S.kpiCatalog.push(k);
    auditAdmin(old?'Editó KPI':'Creó KPI',name);save(900);closeModal();UI.kpiTab='catalog';render();toast('KPI guardado.');
  }
});

Object.assign(CH, {
  intakeSearch: el => { UI.intakeSearch = String(el.value || ''); },
  intakeFilter: el => { UI.intakeFilter = el.value; render(); },
});
Object.assign(CH, {
  myTicketsOrigin: el => { UI.myTickets.origin = el.value; render(); },
  myTicketsStatus: el => { UI.myTickets.status = el.value; render(); },
  myTicketsClient: el => { UI.myTickets.client = el.value; render(); },
});
Object.assign(CH, {
  reqField: el => { const t=T_(el.dataset.id); if(!t) return; t.requirement=t.requirement||defaultRequirement(t); t.requirement[el.dataset.k]=el.value; auditTicket(t, 'Actualizó formato de requerimiento', el.dataset.k); save(); },
  pmPlaybookDraft: el => { UI.pmPlaybookDraft = el.value; },
  clientMeetingsSel: el => { UI.clientMeetings.client=el.value; render(); },
  portfolioToggleProject: el => {
    const client = String(el.dataset.client || '').trim();
    if (!client) return;
    const i = PORTFOLIO.selected.findIndex(x => cmp(x) === cmp(client));
    if (el.checked && i < 0) PORTFOLIO.selected.push(client);
    if (!el.checked && i >= 0) PORTFOLIO.selected.splice(i, 1);
    savePortfolio(); render();
  },
  portfolioSearch: el => { PORTFOLIO.q = String(el.value || ''); savePortfolio(); softRender(); },
  portfolioViewMode: el => { PORTFOLIO.viewMode = el.value === 'selected' ? 'selected' : 'all'; savePortfolio(); render(); },
  portfolioAiMode: el => {
    if (!isAdmin()) return toast('Solo el administrador principal puede cambiar el alcance de IA.', 'err');
    PORTFOLIO.aiMode = ['all','selected','off'].includes(el.value) ? el.value : 'selected';
    savePortfolio(); render();
  },
});


Object.assign(CH, {
  globalGanttMode: el => { UI.globalGanttMode=el.value==='manual'?'manual':'date';render(); },
  globalGanttTargetUser: el => { UI.globalGanttTargetUser=String(el.value||meName());render(); },
  globalTicketItemField: el => {
    if (!canEditModule('gantt') && !canEditModule('ticket')) return;
    const err = itemSet(String(el.dataset.id || ''), String(el.dataset.item || ''), { [el.dataset.k]: String(el.value || '').trim() });
    if (err) toast(err, 'err'); else save(900); render();
  },
  globalPlanField: el => {
    const p=(S.globalPlan||[]).find(x=>String(x.id)===String(el.dataset.id));if(!p)return;
    const k=el.dataset.k,v=String(el.value||'').trim();if(k==='kind')p.kindSet=true;
    if(['title','client','who'].includes(k)&&!v)return toast('Actividad, cliente y responsable son obligatorios.','err');
    if(k==='client'&&!isAdmin()&&!clientOk(v))return toast('No puedes reasignar la actividad a un cliente no asignado.','err');
    if(k==='end'&&p.start&&v&&v<p.start)return toast('La fecha de cierre no puede ser anterior al inicio.','err');
    if(k==='start'&&p.end&&v&&v>p.end)p.end=v;
    p[k]=v;
    if(k==='status'){p.done=v==='Completado';p.doneAt=p.done?(p.doneAt||Date.now()):0;p.doneBy=p.done?meName():'';}
    p.updatedBy=meName();p.updatedAt=Date.now();
    S.log=(S.log||[]).concat({id:uid(),at:p.updatedAt,by:meName(),client:p.client||'',txt:`Editó Gantt general: ${p.title} · ${k}=${v||'vacío'}`}).slice(-200);
    auditAdmin('Editó actividad del Gantt general',`${p.title} · ${k}: ${v||'vacío'}`);save(900);softRender();
  },
  globalGanttSource: el => { UI.globalGanttSource=el.value||'all'; render(); },
  globalGanttClient: el => { UI.globalGanttClient=el.value||'*'; render(); },
  globalPlanDone: el => {
    const p=(S.globalPlan||[]).find(x=>String(x.id)===String(el.dataset.id));if(!p)return;
    p.done=el.checked;p.status=el.checked?'Completado':'En curso';p.doneAt=el.checked?Date.now():0;p.doneBy=el.checked?meName():'';p.updatedBy=meName();p.updatedAt=Date.now();
    S.log=(S.log||[]).concat({id:uid(),at:p.updatedAt,by:meName(),client:p.client||'',txt:`${el.checked?'Completó':'Reabrió'} actividad del Gantt general: ${p.title}`}).slice(-200);
    auditAdmin(el.checked?'Completó actividad del Gantt general':'Reabrió actividad del Gantt general',p.title);save(900);render();
  },
  kpiPeriod: el => { UI.kpiPeriod=el.value;render(); },
  kpiClient: el => { UI.kpiClient=el.value;render(); },
  kpiHito: el => { UI.kpiHito=el.value;render(); },
  phaseHito: el => {
    if (!isAdmin() || !S.planTemplate) return; const x = S.planTemplate.items.find(p => String(p.id) === String(el.dataset.id)); if (!x || phaseKpi(x)) return render();
    x.hito = el.checked; if (!el.checked && x.kind === 'hito') x.kind = 'tarea'; S.planTemplate.updatedAt = Date.now(); S.planTemplate.updatedBy = meName(); hitoSet = null;
    auditAdmin(el.checked ? 'Marcó hito del Gantt' : 'Quitó hito del Gantt', x.text); save(400); render();
  },
  hitoOff: el => hitoOff(el.dataset.id,el.value),
  kpiActive: el => {
    if(!isAdmin())return;
    const k=(S.kpiCatalog||[]).find(x=>x.id===el.dataset.id);if(!k)return;
    k.active=el.checked;k.updatedAt=Date.now();k.updatedBy=meName();auditAdmin(el.checked?'Activó KPI':'Desactivó KPI',k.name);save(900);render();
  }
});

document.addEventListener('scroll', e => {
  if (e.target && e.target.classList && e.target.classList.contains('nav-scroll')) {
    UI.navScroll = e.target.scrollTop || 0;
    try { localStorage.setItem('pm_hub_nav_scroll_v1', JSON.stringify(UI.navScroll)); } catch {}
  }
}, true);

document.addEventListener('click', e => {
  if (UI.bell && !e.target.closest('.bellmenu') && !e.target.closest('[data-act="bell"]')) { UI.bell = false; render(); }
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.tagName === 'A') e.preventDefault();
  if (!roGuard('act', el.dataset.act, el)) return;
  const fn = ACT[el.dataset.act]; if (fn) fn(el.dataset, el, e);
});
document.addEventListener('input', e => {
  if (e.target && ['te_date','te_date_end'].includes(e.target.id)) {
    const startDate = $('#te_date')?.value || '';
    const endDate = $('#te_date_end');
    if (endDate) { endDate.min = startDate; if (endDate.value < startDate) endDate.value = startDate; }
  }
  const intakeSearch = e.target.closest('[data-ch="intakeSearch"]');
  if (intakeSearch) {
    UI.intakeSearch = String(intakeSearch.value || '');
    const q = norm(UI.intakeSearch);
    $$('.triage-card').forEach(card => { card.hidden = !!q && !norm(card.dataset.triageSearch || '').includes(q); });
    return;
  }
  const myTicketsSearch = e.target.closest('[data-ch="myTicketsSearch"]');
  if (myTicketsSearch) {
    UI.myTickets.q = String(myTicketsSearch.value || '');
    const q = norm(UI.myTickets.q);
    const origin = UI.myTickets.origin || 'all', status = UI.myTickets.status || 'all', client = UI.myTickets.client || 'all';
    const rows = $$('.my-ticket-row'); let visible = 0;
    rows.forEach(row => {
      const show = (!q || norm(row.dataset.ticketSearch || '').includes(q))
        && (origin === 'all' || row.dataset.origin === origin)
        && (status === 'all' || norm(row.dataset.status || '') === norm(status))
        && (client === 'all' || row.dataset.client === client);
      row.hidden = !show; if (show) visible++;
    });
    const count = $('[data-my-ticket-count]'); if (count) count.textContent = `${visible} requerimiento(s)`;
    const table = $('.my-ticket-unified-table')?.closest('.table-scroll'); if (table) table.hidden = visible === 0;
    const empty = $('[data-my-ticket-empty]'); if (empty) empty.hidden = visible > 0;
    return;
  }
  const el = e.target.closest('[data-ch="slackSearch"],[data-ch="slackAllSearch"]');
  if (!el) return;
  const all = el.dataset.ch === 'slackAllSearch';
  if (all) UI.slackSearch.q = UI.cr.q = String(el.value || ''); else UI.slackView.q = String(el.value || '');
  const q = norm(slackQ(el.value));
  const cards = all ? $$('.slack-all-channel-card') : $$('.slack-channel-card');
  let visible = 0;
  cards.forEach(card => {
    const show = !q || norm(card.dataset.channelName || '').includes(q);
    card.hidden = !show;
    if (show) visible++;
  });
  const count = all ? $('[data-slack-all-count]') : $('[data-slack-count]');
  if (count) count.textContent = `${visible} de ${cards.length} canal(es)`;
  const empty = all ? $('[data-slack-all-empty]') : $('[data-slack-empty]');
  if (empty) empty.hidden = visible > 0;
});

document.addEventListener('change', e => {
  const el = e.target.closest('[data-ch]'); if (!el) return;
  if (!roGuard('ch', el.dataset.ch, el)) return;
  const fn = CH[el.dataset.ch]; if (fn) fn(el);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
  if (e.target.dataset.ch === 'dfilter') e.target.blur();
  if (e.target.closest('.login')) ACT.doLogin();
});
document.addEventListener('focusout', () => setTimeout(() => {
  if (!pendingRender) return; const a = document.activeElement;
  if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !$('#modal').innerHTML) render();
}, 200));
window.addEventListener('pagehide', flushSave);
window.addEventListener('pagehide', navSave);
window.addEventListener('beforeunload', e => { flushSave(); if (REC.on || (session() && isPending() && navigator.onLine)) { e.preventDefault(); e.returnValue = ''; } });

/* =====================================================================
   v6 — KPIs persistentes, mesa de ayuda, modo Admin y versiones
   ===================================================================== */
const hasDb = () => !!(C.health && C.health.db);
const post = (path, body) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
const ymNow = () => isoDay(new Date()).slice(0, 7);
const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ymEnd = ym => { const [y, m] = ym.split('-').map(Number); return isoDay(new Date(y, m, 0)); };
const ymSpan = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1 + 1; };
const ymLabel = ym => { const [y, m] = String(ym).split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-PE', { month: 'short', year: '2-digit' }).replace('.', ''); };
const setSession = patch => { const s = session(); if (!s) return; Object.assign(s, patch); localStorage.setItem(SESS, JSON.stringify(s)); };
const needDbHTML = what => `<div class="notice-manual-ai"><b>${esc(what)} necesita Supabase.</b> Falta configurar SUPABASE_URL y SUPABASE_KEY en el Worker (paso 1 de la guía). El resto de la web sigue funcionando.</div>`;

/* ---------- modo Admin ---------- */
const adminMode = () => isOwner() && C.me.mode === 'admin' && Number(C.me.adminUntil) > Date.now();
function modePill() {
  if (!isOwner()) return '';
  const on = adminMode();
  return `<button class="mode-pill ${on ? 'on' : ''}" data-act="${on ? 'adminOff' : 'adminOn'}" title="${on ? 'Volver a modo PM' : 'Pide tu contraseña y habilita cuentas, permisos, auditoría y correo'}">${ic(on ? 'shield' : 'user', 13)} ${on ? `Modo Admin · ${Math.max(1, Math.ceil((C.me.adminUntil - Date.now()) / 60000))} min` : 'Modo PM'}</button>`;
}
function adminLockHTML(what) {
  return `<div class="card admin-lock"><div class="access-icon">${ic('shield', 26)}</div><h3>${esc(what)} requiere el modo Admin</h3><p class="muted">Trabajas como PM. Las tareas que afectan a cuentas, permisos y registros se habilitan por un tiempo corto con tu contraseña.</p><button class="btn pri" data-act="adminOn">Activar modo Admin</button></div>`;
}
function elevateModal() {
  openModal(`<h2>Activar modo Admin</h2><p class="muted sm">Escribe tu contraseña. El modo se apaga solo y la activación queda en la auditoría.</p>
    <label class="lb">Contraseña<input type="password" id="el_pass" autocomplete="current-password"></label><div id="el_err"></div>
    <div class="row sp" style="margin-top:14px"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="adminConfirm">Activar</button></div>`);
  setTimeout(() => $('#el_pass')?.focus(), 60);
}
function passwordHTML(forced) {
  return `<h1 style="font-size:20px">${forced ? 'Crea tu contraseña' : 'Cambiar contraseña'}</h1><p class="muted sm">${forced ? 'La clave que recibiste es temporal. ' : ''}Usa 12 caracteres o más. Al guardarla se cierran tus sesiones en otros equipos.</p>
    <label class="lb">Contraseña actual<input type="password" id="pw_cur" autocomplete="current-password"></label>
    <label class="lb">Nueva contraseña<input type="password" id="pw_new" autocomplete="new-password"></label>
    <label class="lb">Repite la nueva contraseña<input type="password" id="pw_rep" autocomplete="new-password"></label><div id="pw_err"></div>
    <div class="row sp" style="margin-top:14px"><button class="btn" data-act="${forced ? 'logout' : 'closeModal'}">${forced ? 'Salir' : 'Cancelar'}</button><button class="btn pri" data-act="pwSave">Guardar contraseña</button></div>`;
}

/* ---------- fichas de medición que sobreviven al ticket ---------- */
function kfOf(t) {
  const old = t.kf || {}, rep = t.rep || {}, dv = deliveryOf(t), est = parseFloat(repHoursEst(t));
  const used = (Array.isArray(rep.timeEntries) ? rep.timeEntries : []).reduce((a, x) => a + (Number(x.hours) || 0), 0) + Object.values(rep.hours || {}).reduce((a, x) => a + (Number(x) || 0), 0);
  return { due: (dv && String(dv.date || '').slice(0, 10)) || old.due || '', hest: Number.isFinite(est) ? est : (old.hest ?? null), huse: used ? Math.round(used * 100) / 100 : (old.huse ?? null), who: techOf(t).name || agentName(t) || old.who || '', area: rep.area || old.area || '' };
}
/* Antes de quitar un ticket se guardan sus actividades ya medidas: los KPIs del Gantt no cambian al limpiar. */
function keepKpiItems(t) {
  const id = String(t.id), rows = ticketItems(t, true).map(x => ({
    id: `${id}::${x.id}`, ticketId: id, client: t.client || '', project: t.subject || '', title: String(x.title || '').slice(0, 160), kind: x.kind || 'tarea', src: x.src || '', zdDate: x.zdDate || '',
    start: String(x.start || '').slice(0, 10), end: String(x.end || '').slice(0, 10), who: x.who || '', area: x.area || '', done: !!x.done, doneAt: x.doneAt || 0, status: x.status || ''
  }));
  rows.push({ id: `${id}::_`, ticketId: id, client: t.client || '', project: t.subject || '', title: t.subject || '', kind: '_ticket', type: kindOf(t), zd: t.zdStatus || '', who: agentName(t) || '', created: t.createdAt || '', closed: t.closedAt || (!zdOpen(t) && new Date(t.updatedAt || 0).getTime()) || Date.now(), ...(zdStDone(zdStateOf(id)) && zdStateOf(id).solved_at ? { solved: zdStateOf(id).solved_at } : {}), ...(cancelOf(t) ? { cancel: true } : {}), rep: packRep(t), rec: 1 });
  S.kpiItems = (S.kpiItems || []).filter(x => x.ticketId !== id).concat(rows);
}
const keptItems = () => (S.kpiItems || []).filter(x => !S.tickets[x.ticketId] || slackDone(S.tickets[x.ticketId]));
const kpiGanttItems = () => globalGanttItems().concat(keptItems().filter(x => x.kind !== '_ticket').map(x => ({ ...x, recordId: x.ticketId, sourceLabel: 'Ticket cerrado' })));
const kpiClosedTickets = () => Object.values(S.tickets || {}).filter(t => !slackDone(t)).concat(keptItems().filter(x => x.kind === '_ticket').map(x => ({ id: x.ticketId, subject: x.title, client: x.client, createdAt: x.created, closedAt: x.closed, _who: x.who })));

/* ---------- KPIs de tickets ---------- */
const KF_LBL = { client: 'cliente', type: 'tipo', area: 'área', assignee: 'responsable', status: 'estado', priority: 'prioridad', source: 'origen', subject: 'asunto', is_open: 'abierto', on_time: 'cerrado a tiempo', overdue: 'vencido', reopened: 'reabierto', has_assignee: 'con responsable', has_due: 'con fecha comprometida', resolution_hours: 'horas hasta el cierre', resolution_days: 'días hasta el cierre', first_reply_hours: 'horas hasta la primera respuesta', age_days: 'días de antigüedad', late_days: 'días de retraso', reopens: 'reaperturas', hours_est: 'horas estimadas', hours_used: 'horas usadas', month: 'mes', week: 'semana', day: 'día' };
const KF_METRIC = { count: 'Cantidad de tickets', pct: 'Porcentaje de tickets', sum: 'Suma de', avg: 'Promedio de', median: 'Mediana de', p90: 'Percentil 90 de' };
const KF_DATE = { created: 'creados en el periodo', resolved: 'cerrados en el periodo', due: 'con vencimiento en el periodo', backlog: 'pendientes al final del periodo' };
const KF_GROUPS = [['', 'Según el KPI'], ['none', 'Sin agrupar'], ['month', 'Mes'], ['week', 'Semana'], ['client', 'Cliente'], ['type', 'Tipo'], ['area', 'Área'], ['assignee', 'Responsable'], ['priority', 'Prioridad'], ['status', 'Estado'], ['source', 'Origen']];
UI.kf = { from: ymAdd(ymNow(), -5), to: ymNow(), client: '', type: '', area: '', assignee: '', group: '', res: {}, key: '', loading: false, dims: null, err: '', ask: '', draft: null, busy: '', hist: null, fill: '' };
const kfList = () => (S.kpiCatalog || []).filter(k => k.source === 'facts' && k.active !== false && !k.archived);
function kfCond(c) {
  const f = KF_LBL[c.f] || c.f;
  if (typeof c.v === 'boolean') return c.v ? f : `no ${f}`;
  const v = Array.isArray(c.v) ? c.v.join(', ') : c.v;
  return `${f} ${({ in: 'es', eq: 'es', nin: 'no es', neq: 'no es', contains: 'contiene', lt: '<', lte: '≤', gt: '>', gte: '≥' })[c.op] || c.op} ${v}`;
}
function kfExplain(s) {
  return `${KF_METRIC[s.metric]}${s.measure ? ' ' + KF_LBL[s.measure] : ''}${s.metric === 'pct' ? ' que cumplen: ' + s.cond.map(kfCond).join(' y ') : ''}, sobre tickets ${KF_DATE[s.date]}${s.filters.length ? ', solo si ' + s.filters.map(kfCond).join(' y ') : ''}${s.group && s.group !== 'none' ? `, por ${KF_LBL[s.group]}` : ''}.`;
}
function kfJob(k, over = {}) {
  const f = UI.kf, from = over.from || f.from, to = over.to || f.to, extra = ['type', 'area', 'assignee'].filter(x => f[x]).map(x => ({ f: x, op: 'in', v: [f[x]] }));
  const own = k.spec.group && k.spec.group !== 'none' ? k.spec.group : (ymSpan(from, to) > 1 && k.spec.date !== 'backlog' ? 'month' : 'none');
  return { spec: { ...k.spec, group: over.group || f.group || own }, from: from + '-01', to: ymEnd(to), client: f.client, extra, rows: !!over.rows };
}
async function kfLoad(force) {
  const f = UI.kf, list = kfList(), key = JSON.stringify([f.from, f.to, f.client, f.type, f.area, f.assignee, f.group, list.map(k => [k.id, k.spec])]);
  if (!hasDb() || f.loading || (!force && f.key === key)) return;
  f.key = key; f.loading = true; f.err = '';
  const n = ymSpan(f.from, f.to), prev = { from: ymAdd(f.from, -n), to: ymAdd(f.from, -1), group: 'none' };
  try {
    if (!f.dims || force) f.dims = await api('/kpi/dims');
    const jobs = list.flatMap(k => [kfJob(k), kfJob(k, prev)]), out = [];
    for (let i = 0; i < jobs.length; i += 24) out.push(...(await post('/kpi/run', { jobs: jobs.slice(i, i + 24) })).results);
    if (f.key === key) { f.res = {}; list.forEach((k, i) => f.res[k.id] = { cur: out[i * 2], prev: out[i * 2 + 1], group: jobs[i * 2].spec.group }); }
  } catch (e) { f.err = e.message; }
  f.loading = false;
  if (UI.route.v === 'kpis') { softRender(); if (f.key !== key) kfLoad(); }
}
/* Un solo color: la magnitud la da la longitud. La meta es una línea neutra. */
function kfChart(res, k, group) {
  const g = (res.groups || []).filter(x => x.v !== null), time = ['month', 'week', 'day'].includes(group);
  if (!g.length || group === 'none') return '';
  const lab = x => group === 'month' ? ymLabel(x.k) : time ? x.k.slice(5) : x.k, tip = x => esc(`${lab(x)}: ${kpiFmt(x.v, k.unit)} · ${x.n} ticket(s)`), target = k.target;
  if (!time) {
    const top = g.slice(0, 8), max = Math.max(...top.map(x => Number(x.v)), 0) || 1;
    return `<div class="kf-bars">${top.map(x => `<div class="kf-bar" data-tip="${tip(x)}"><span class="kf-l">${esc(lab(x))}</span><span class="kf-t"><i style="width:${Math.max(0, Number(x.v) / max * 100).toFixed(1)}%"></i></span><b>${kpiFmt(x.v, k.unit)}</b></div>`).join('')}${g.length > 8 ? `<small class="muted">y ${g.length - 8} más en «Ver detalle»</small>` : ''}</div>`;
  }
  const W = 320, H = 118, L = 6, R = 34, T = 12, B = 20, max = Math.max(...g.map(x => Number(x.v)), target ?? 0, k.unit === '%' ? 100 : 0) || 1;
  const x = i => g.length === 1 ? (W - R + L) / 2 : L + i * (W - L - R) / (g.length - 1), y = v => T + (H - T - B) * (1 - v / max), last = g[g.length - 1], step = Math.ceil(g.length / 6);
  const ly = y(Number(last.v)), ty = target == null ? null : y(target);
  return `<svg class="kf-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(k.name)}: ${g.map(tip).join('; ')}"><line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="ax"/>
    ${ty == null ? '' : `<line x1="${L}" x2="${W - R}" y1="${ty}" y2="${ty}" class="goal"/>${Math.abs(ty - ly) > 11 ? `<text x="${W - R + 5}" y="${ty + 3}">meta</text>` : ''}`}
    <polyline points="${g.map((p, i) => `${x(i).toFixed(1)},${y(Number(p.v)).toFixed(1)}`).join(' ')}"/>
    ${g.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(Number(p.v)).toFixed(1)}" r="4"/>${i % step === 0 || i === g.length - 1 && i % step > step / 2 ? `<text x="${x(i).toFixed(1)}" y="${H - 5}" text-anchor="${g.length > 1 && i === 0 ? 'start' : 'middle'}">${esc(lab(p))}</text>` : ''}<rect x="${(x(i) - 14).toFixed(1)}" y="0" width="28" height="${H}" data-tip="${tip(p)}"/>`).join('')}
    <text x="${W - R + 5}" y="${ly + 3}" class="val">${kpiFmt(last.v, k.unit).replace(/ (días|h)$/, '')}</text></svg>`;
}
function kfBody(k, r) {
  if (!r || !r.cur) return '<div class="kpi-value">…</div>';
  if (r.cur.error) return `<div class="login-err">${esc(r.cur.error)}</div>`;
  const v = r.cur.value, p = r.prev && r.prev.value, d = v != null && p != null ? Math.round((v - p) * 10) / 10 : null;
  return `<div class="kpi-value">${kpiFmt(v, k.unit)}</div><div class="kpi-target">${k.target == null ? 'Sin meta' : `Meta: ${k.direction === 'max' ? 'hasta' : 'desde'} ${kpiFmt(k.target, k.unit)}`} · ${r.cur.n} ticket(s)${d === null ? '' : ` · ${d > 0 ? '+' : ''}${d}${k.unit === '%' ? ' pts' : ''} frente al periodo anterior`}</div>
    ${v === null ? `<p>No hay tickets con el dato necesario en este periodo.${k.spec.cond && k.spec.cond.some(c => c.f === 'on_time') ? ' Este KPI necesita tickets con fecha de cierre comprometida.' : ''}</p>` : kfChart(r.cur, k, r.group)}`;
}
function kfCard(k) {
  const r = UI.kf.res[k.id], st = kpiState(k, r && r.cur ? r.cur.value : null), cls = st === 'Cumple' ? 'good' : st === 'Fuera de meta' ? 'bad' : 'neutral';
  return `<article class="kpi-card ${cls}"><div class="row sp"><span class="kpi-group">Tickets</span><span class="pill ${cls === 'good' ? 'p-green' : cls === 'bad' ? 'p-red' : 'p-grey'}">${st}</span></div><h3>${esc(k.name)}</h3>${kfBody(k, r)}
    <div class="row wrap kpi-card-actions"><button class="btn sm" data-act="kfDetail" data-id="${esc(k.id)}">Ver detalle</button>${isAdmin() ? `<button class="btn sm" data-act="kfEdit" data-id="${esc(k.id)}">${ic('edit', 12)} Ajustar</button>` : ''}</div></article>`;
}
const kfOpts = (list, cur, all) => `<option value="">${all}</option>` + [...new Set([...(list || []), ...(cur ? [cur] : [])])].sort((a, b) => a.localeCompare(b, 'es')).map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
function kfFilters() {
  const f = UI.kf, d = f.dims || {}, sel = (k, list, all, l) => `<label>${l}<select data-ch="kfSet" data-k="${k}">${kfOpts(list, f[k], all)}</select></label>`;
  return `<div class="kf-filters"><label>Desde<input type="month" data-ch="kfSet" data-k="from" value="${f.from}"></label><label>Hasta<input type="month" data-ch="kfSet" data-k="to" value="${f.to}"></label>
    ${sel('client', d.client, 'Todos', 'Cliente')}${sel('type', d.type, 'Todos', 'Tipo')}${sel('area', d.area, 'Todas', 'Área')}${sel('assignee', d.assignee, 'Todos', 'Responsable')}
    <label>Agrupar por<select data-ch="kfSet" data-k="group">${KF_GROUPS.map(([v, l]) => `<option value="${v}" ${v === f.group ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`;
}
function kfAskBox() {
  const f = UI.kf;
  return `<div class="card kf-ask"><h3>${ic('spark', 15)} Pide un KPI con tus palabras</h3>
    <textarea id="kf_text" rows="2" maxlength="1500" data-ch="kfAskText" placeholder="Ej. Porcentaje de evolutivos cerrados a tiempo por cliente, meta 90 %">${esc(f.ask)}</textarea>
    <div class="kf-ex"><span class="muted sm">Ejemplos:</span>${['Tickets cerrados por mes', 'Tiempo promedio de cierre por cliente', 'Porcentaje cerrado a tiempo por área, meta 90 %'].map(q => `<button class="chip" data-act="kfExample" data-q="${q}">${q}</button>`).join('')}</div>
    <div class="row wrap"><button class="btn pri" data-act="kfAsk" ${f.busy === 'ask' ? 'disabled' : ''}>${f.busy === 'ask' ? 'Preparando…' : 'Crear KPI'}</button><button class="btn" data-act="kfNew">Definirlo a mano</button><span class="muted sm">Verás el resultado antes de guardarlo. Consultarlo después no gasta IA.</span></div></div>`;
}
function kfTicketsView() {
  if (!hasDb()) return needDbHTML('El registro histórico de KPIs');
  const f = UI.kf, list = kfList(), d = f.dims;
  setTimeout(kfLoad, 0);
  return `${isAdmin() ? kfAskBox() : ''}${kfFilters()}${f.err ? `<div class="login-err">${esc(f.err)}</div>` : ''}
    <div class="row sp wrap kf-base"><span class="muted sm">${d ? `${d.total} ticket(s) registrados para KPIs${d.desde ? `, desde ${ymLabel(d.desde.slice(0, 7))}` : ''}. Este registro no se borra al cerrar o limpiar tickets.` : 'Cargando…'}</span>${isAdmin() ? `<button class="btn sm" data-act="kfFill" ${f.fill ? 'disabled' : ''}>${ic('down', 13)} ${f.fill || 'Traer cerrados de Zendesk del periodo'}</button>` : ''}</div>
    <div class="kpi-grid ${f.loading ? 'is-loading' : ''}">${list.map(kfCard).join('') || `<div class="empty">Todavía no hay KPIs de tickets. ${isAdmin() ? 'Escribe arriba el que necesitas.' : 'El PM responsable puede crearlos.'}</div>`}</div>`;
}
function kfDraftModal() {
  const f = UI.kf, k = f.draft; if (!k) return;
  const s = k.spec, opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === (cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join(''), num = ['sum', 'avg', 'median', 'p90'].includes(s.metric);
  const cond = (name, title) => `<div class="kf-conds"><b class="sm">${title}</b>${(s[name] || []).map((c, i) => `<span class="ztag">${esc(kfCond(c))} <button class="ibtn" data-act="kfCondDel" data-n="${name}" data-i="${i}" aria-label="Quitar">${ic('x', 11)}</button></span>`).join('') || '<span class="muted sm">ninguno</span>'}
    <div class="row wrap"><select id="kfc_${name}_f">${['on_time', 'overdue', 'is_open', 'reopened', 'has_assignee', 'has_due', 'client', 'type', 'area', 'assignee', 'priority', 'status', 'source', 'subject', 'resolution_days', 'resolution_hours', 'first_reply_hours', 'age_days', 'late_days', 'reopens', 'hours_est', 'hours_used'].map(x => `<option value="${x}">${KF_LBL[x]}</option>`).join('')}</select><select id="kfc_${name}_o"><option value="eq">es / sí</option><option value="neq">no es / no</option><option value="lte">≤</option><option value="gte">≥</option><option value="contains">contiene</option></select><input type="text" id="kfc_${name}_v" placeholder="valor (vacío si es sí/no)"><button class="btn sm" data-act="kfCondAdd" data-n="${name}">Agregar</button></div></div>`;
  openModal(`<div class="row sp"><div><h2>${k.id ? 'Ajustar KPI' : 'Nuevo KPI'}</h2><p class="muted sm">${k.via === 'reglas' ? 'Definido sin IA porque no había cupo. Revisa que sea lo que pediste.' : k.via === 'ia' ? 'Definido por la IA. Revisa y guarda.' : 'Define qué se mide.'}</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
    ${k.note ? `<div class="notice-manual-ai">${esc(k.note)}</div>` : ''}${(k.dropped || []).length ? `<div class="login-err">No se pudo usar: ${esc(k.dropped.join('; '))}</div>` : ''}
    <div class="kf-explain">${esc(kfExplain(s))}</div><div class="kpi-card kf-prev">${kfBody(k, f.prevRes)}</div>
    <label class="lb">Nombre<input type="text" data-ch="kfD" data-k="name" maxlength="100" value="${esc(k.name)}"></label>
    <div class="kf-form"><label class="lb">Medida<select data-ch="kfS" data-k="metric">${opt(Object.entries(KF_METRIC), s.metric)}</select></label>
      ${num ? `<label class="lb">Dato<select data-ch="kfS" data-k="measure">${opt(['resolution_days', 'resolution_hours', 'first_reply_hours', 'age_days', 'late_days', 'reopens', 'hours_est', 'hours_used'].map(x => [x, KF_LBL[x]]), s.measure)}</select></label>` : ''}
      <label class="lb">Tickets<select data-ch="kfS" data-k="date">${opt(Object.entries(KF_DATE), s.date)}</select></label>
      <label class="lb">Agrupar por<select data-ch="kfS" data-k="group">${opt(KF_GROUPS.slice(1), s.group || 'none')}</select></label>
      <label class="lb">Meta<input type="number" step="0.1" data-ch="kfD" data-k="target" value="${esc(k.target ?? '')}"></label>
      <label class="lb">Cumple si es<select data-ch="kfD" data-k="direction">${opt([['min', 'igual o mayor que la meta'], ['max', 'igual o menor que la meta']], k.direction)}</select></label></div>
    ${s.metric === 'pct' ? cond('cond', 'Qué debe cumplirse') : ''}${cond('filters', 'Solo tickets con')}
    <label class="lb">Pedir un cambio a la IA<div class="row"><input type="text" id="kf_change" placeholder="Ej. que sea por área y sin deuda técnica"><button class="btn" data-act="kfChange" ${f.busy ? 'disabled' : ''}>${f.busy === 'change' ? 'Ajustando…' : 'Ajustar'}</button></div></label>
    <div class="row sp" style="margin-top:16px"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="kfSave">Guardar KPI</button></div>`);
}
async function kfPreview() {
  const f = UI.kf, k = f.draft; if (!k) return;
  try { const c = (await post('/kpi/check', k)).kpi; k.spec = c.spec; k.unit = c.unit; f.prevRes = null; const job = kfJob(k, { group: k.spec.group === 'none' ? '' : k.spec.group }); f.prevRes = { cur: await post('/kpi/run', job), group: job.spec.group }; }
  catch (e) { f.prevRes = { cur: { error: e.message } }; }
  if (f.draft === k) kfDraftModal();
}
const kfCell = x => x == null || x === '' ? '—' : x === true ? 'Sí' : x === false ? 'No' : esc(x);
const kfDay = v => v ? new Date(v).toLocaleDateString('es-PE') : '—';
async function kfDetail(id) {
  const k = (S.kpiCatalog || []).find(x => x.id === id); if (!k) return;
  openModal('<div class="empty">Cargando detalle…</div>');
  try {
    const job = kfJob(k, { rows: true }), r = await post('/kpi/run', job);
    if (r.error) throw new Error(r.error);
    UI.kf.csv = { name: k.name, rows: r.rows };
    openModal(`<div class="row sp"><div><h2>${esc(k.name)}</h2><p class="muted sm">${esc(kfExplain(job.spec))} ${ymLabel(UI.kf.from)} a ${ymLabel(UI.kf.to)}.</p></div><div class="row"><button class="btn" data-act="kfCsv">${ic('down', 13)} CSV</button><button class="btn" data-act="closeModal">Cerrar</button></div></div>
      <div class="kpi-detail-summary"><b>${esc(kpiFmt(r.value, k.unit))}</b><span>${esc(kpiState(k, r.value))} · ${r.n} ticket(s)</span></div>
      ${r.groups.length ? `<div class="table-scroll"><table class="tb"><thead><tr><th>${esc(KF_LBL[job.spec.group] || 'Grupo')}</th><th>Valor</th><th>Tickets</th></tr></thead><tbody>${r.groups.map(g => `<tr><td>${esc(g.k)}</td><td><b>${kpiFmt(g.v, k.unit)}</b></td><td>${g.n}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <h3 style="margin:16px 0 8px">Tickets que lo componen</h3>${r.rows.length ? `<div class="table-scroll"><table class="tb"><thead><tr><th>Ticket</th><th>Cliente</th><th>Responsable</th>${k.spec.cond ? '<th>Cumple</th>' : ''}<th>Creado</th><th>Cerrado</th><th>Días</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${(t => `<b>${esc(t ? tRef(t) : '#' + x.ticket_id)}</b> ${esc(trunc(x.subject, 70))}${t && !t.zdClosed && isAdmin() ? `<div class="sm">${editBtn(t.id, 'close', 'Fecha comprometida: ' + (deliveryOf(t) ? fmtDue(deliveryOf(t).date) : 'sin fecha'))}</div>` : ''}`)(S.tickets[x.ticket_id])}</td><td>${kfCell(x.client)}</td><td>${kfCell(x.assignee)}</td>${k.spec.cond ? `<td>${kfCell(x.cumple)}</td>` : ''}<td>${kfDay(x.created_at)}</td><td>${kfDay(x.resolved_at)}</td><td>${kfCell(x.resolution_days)}</td></tr>`).join('')}</tbody></table></div>${r.rows.length === 500 ? '<p class="muted sm">Se muestran los 500 más recientes.</p>' : ''}` : '<div class="empty">Sin tickets en este periodo.</div>'}`);
  } catch (e) { openModal(`<div class="login-err">${esc(e.message)}</div><button class="btn" data-act="closeModal">Cerrar</button>`); }
}
function kfHistoryView() {
  if (!hasDb()) return needDbHTML('El historial de cierres');
  const f = UI.kf;
  if (!f.hist) { f.hist = { items: null }; api('/kpi/history').then(r => { f.hist.items = r.items; softRender(); }).catch(e => { f.hist.err = e.message; softRender(); }); }
  if (f.hist.err) return `<div class="login-err">${esc(f.hist.err)}</div>`;
  if (!f.hist.items) return '<div class="empty">Cargando…</div>';
  const cl = f.histClient || '', all = f.hist.items, clients = [...new Set(all.map(x => x.client).filter(Boolean))], rows = all.filter(x => isAdmin() || x.client).filter(x => cl ? x.client === cl : (isAdmin() ? !x.client : true));
  const months = [...new Set(rows.map(x => x.period))].sort().slice(-12), names = [...new Map(rows.map(x => [x.kpi_id + '|' + x.client, x])).values()];
  return `<div class="section-head"><div><h2>Cierres mensuales</h2><p class="muted sm">Valor congelado de cada KPI de tickets. El mes anterior se cierra solo cada madrugada; no cambia aunque se borren tickets o se archive el KPI.</p></div><div class="row"><select data-ch="kfHistClient" style="width:160px"><option value="">${isAdmin() ? 'Global' : 'Mis clientes'}</option>${clients.map(c => `<option ${c === cl ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>${isAdmin() ? `<input type="month" id="kf_close" value="${ymAdd(ymNow(), -1)}" style="width:150px"><button class="btn" data-act="kfClose">Cerrar mes</button>` : ''}</div></div>
    ${names.length ? `<div class="table-scroll"><table class="tb"><thead><tr><th>KPI</th>${months.map(m => `<th>${ymLabel(m)}</th>`).join('')}</tr></thead><tbody>${names.map(n => `<tr><td><b>${esc(n.name)}</b><div class="muted xs">${esc(n.client || 'Global')}${n.target != null ? ` · meta ${kpiFmt(n.target, n.unit)}` : ''}</div></td>${months.map(m => { const x = rows.find(z => z.kpi_id === n.kpi_id && z.client === n.client && z.period === m); return `<td title="${x ? esc(`${x.n} ticket(s) · cerrado por ${x.closed_by}`) : ''}">${x ? kpiFmt(x.value, x.unit) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="empty">Todavía no hay meses cerrados.</div>'}`;
}

/* ---------- mesa de ayuda ---------- */
const IN_ST = ['Nuevo', 'Abierto', 'Pendiente', 'En espera', 'Resuelto', 'Cerrado'], IN_PR = ['Baja', 'Normal', 'Alta', 'Urgente'];
UI.inbox = { f: { estado: 'abiertos', q: '', client: '', area: '', assignee: '' }, list: null, counts: {}, cur: null, id: 0, people: null, err: '', busy: false, draft: {} };
const isClient = () => (session() || {}).profile === 'client';
async function inLoad(quiet) {
  const b = UI.inbox; if (!hasDb() || !canViewModule('inbox') || b.busy) return;
  b.busy = true;
  try {
    const r = await api('/inbox?' + new URLSearchParams(Object.entries(b.f).filter(x => x[1])));
    b.list = r.tickets; b.counts = r.counts; b.scope = r.scope; b.err = '';
    if (!b.people && !isClient()) b.people = (await api('/inbox/people')).people;
    if (b.id && quiet) { const c = await api('/inbox/' + b.id); if (c.ticket.version !== (b.cur && b.cur.ticket.version)) b.cur = c; }
  } catch (e) { b.err = e.message; if (!b.list) b.list = []; }
  b.busy = false; if (UI.route.v === 'inbox') softRender();
}
const inWho = u => { const p = (UI.inbox.people || []).find(x => x.user === u); return p ? p.name : prettyUser(u); };
const inPill = s => `<span class="pill ${({ Nuevo: 'p-red', Abierto: 'p-inference', Pendiente: 'p-cliente', Resuelto: 'p-green' })[s] || 'p-grey'}">${esc(s)}</span>`;
const inLate = t => t.due_at && !['Resuelto', 'Cerrado'].includes(t.status) && new Date(t.due_at) < new Date();
const SCOPE_TXT = { todo: 'todos los tickets', cliente: 'los tickets de tus clientes', area: 'los tickets de tu área', propios: 'tus tickets' };
function inboxView() {
  const b = UI.inbox;
  if (!hasDb()) return `<div class="page"><h1>Mesa de ayuda</h1>${needDbHTML('La mesa de ayuda')}</div>`;
  if (!b.list) { setTimeout(inLoad, 0); return '<div class="page"><div class="empty">Cargando…</div></div>'; }
  if (b.id) return inTicketView();
  const f = b.f, c = b.counts || {}, quick = (label, n, k, v) => `<button class="card in-count ${f[k] === v ? 'on' : ''}" data-act="inQuick" data-k="${k}" data-v="${esc(v)}"><b>${n || 0}</b><span>${label}</span></button>`;
  return `<div class="page wide-page"><div class="section-head"><div><h1>${isClient() ? 'Mis solicitudes' : 'Mesa de ayuda'}</h1><p class="lead">Tickets abiertos por correo o desde la web. Ves ${SCOPE_TXT[b.scope] || 'tus tickets'}${isClient() || b.scope === 'todo' ? '.' : ' y los que tengas asignados.'}</p></div><div class="row">${isOwner() ? `<button class="btn" data-act="inRules">${ic('mail', 14)} Correo</button>` : ''}${canEditModule('inbox') || isClient() ? `<button class="btn pri" data-act="inNew">${ic('plus', 14)} Nuevo ticket</button>` : ''}</div></div>
    ${b.err ? `<div class="login-err">${esc(b.err)}</div>` : ''}
    ${isClient() ? '' : `<div class="in-counts">${quick('Abiertos', c.abiertos, 'assignee', '')}${quick('Sin asignar', c.sin_asignar, 'assignee', '-')}${quick('Asignados a mí', c.mios, 'assignee', meName())}<div class="card in-count ${c.vencidos ? 'late' : ''}"><b>${c.vencidos || 0}</b><span>Vencidos</span></div></div>`}
    <div class="kf-filters"><input type="text" data-ch="inSet" data-k="q" placeholder="Buscar asunto, persona o PM-1001" value="${esc(f.q)}"><select data-ch="inSet" data-k="estado"><option value="abiertos">Abiertos</option>${IN_ST.map(s => `<option ${f.estado === s ? 'selected' : ''}>${s}</option>`).join('')}<option value="todos" ${f.estado === 'todos' ? 'selected' : ''}>Todos</option></select>
      ${isClient() ? '' : `<select data-ch="inSet" data-k="client">${kfOpts([...clientOptions(), ...b.list.map(x => x.client).filter(Boolean)], f.client, 'Todos los clientes')}</select><select data-ch="inSet" data-k="area">${kfOpts(allAreas(), f.area, 'Todas las áreas')}</select>`}</div>
    ${b.list.length ? `<div class="table-scroll"><table class="tb"><thead><tr><th>Ticket</th><th>Estado</th><th>Prioridad</th>${isClient() ? '' : '<th>Solicitante</th><th>Cliente</th><th>Área</th><th>Responsable</th>'}<th>Vence</th><th>Actualizado</th></tr></thead><tbody>${b.list.map(t => `<tr class="click" data-act="inOpen" data-id="${t.id}"><td><b>PM-${t.id}</b> ${esc(t.subject)} ${t.source === 'correo' ? ic('mail', 12) : ''}${t.restricted ? ' <span class="pill p-grey">Restringido</span>' : ''}</td><td>${inPill(t.status)}</td><td>${esc(t.priority)}</td>${isClient() ? '' : `<td class="sm">${esc(t.requester_name || t.requester_email || prettyUser(t.created_by))}</td><td>${kfCell(t.client)}</td><td>${kfCell(t.area)}</td><td>${t.assignee ? esc(inWho(t.assignee)) : '<span class="muted">Sin asignar</span>'}</td>`}<td>${t.due_at ? `<span class="${inLate(t) ? 'pill p-red' : ''}">${kfDay(t.due_at)}</span>` : '—'}</td><td class="muted sm">${ago(t.updated_at)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hay tickets con estos filtros.</div>'}</div>`;
}
const inSel = (k, list, cur, dis) => `<select data-ch="inPatch" data-k="${k}" ${dis ? 'disabled' : ''}>${list.map(([v, l]) => `<option value="${esc(v)}" ${v === (cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const withCur = (list, cur, none) => [['', none], ...[...new Set([...list, ...(cur ? [cur] : [])])].map(x => [x, x])];
function inTicketView() {
  const b = UI.inbox, d = b.cur; if (!d) return '<div class="page"><div class="empty">Cargando…</div></div>';
  const t = d.ticket, ed = canEditModule('inbox'), dr = b.draft[t.id] || {}, closed = t.status === 'Cerrado';
  const people = (b.people || []).map(p => [p.user, p.name]); if (t.assignee && !people.some(p => p[0] === t.assignee)) people.push([t.assignee, prettyUser(t.assignee)]);
  return `<div class="page wide-page"><button class="btn sm" data-act="inBack">Volver a la lista</button>
    <div class="in-head"><h1>${esc(t.subject)}</h1><p class="muted sm">PM-${t.id} · ${inPill(t.status)} · abierto ${ago(t.created_at)} por ${esc(t.requester_name || t.requester_email || prettyUser(t.created_by))}${t.source === 'correo' ? ' por correo' : ''}</p></div>
    <div class="in-split"><div class="in-thread">${d.messages.map(m => `<article class="in-msg ${m.public ? m.direction : 'note'}"><header><b>${esc(m.direction === 'in' || String(m.author).includes('@') ? m.author : inWho(m.author))}</b><span>${m.public ? '' : 'Nota interna · '}${esc(fmtTS(m.created_at))}${m.mail_state === 'pendiente' || m.mail_state === 'enviando' ? ' · correo en cola' : m.mail_state === 'enviado' ? ' · enviado por correo' : ''}</span></header><p>${esc(m.body)}</p>${(m.attachments || []).length ? `<small>${ic('file', 12)} Adjuntos en el buzón: ${esc(m.attachments.map(a => a.name || a).join(', '))}</small>` : ''}${m.mail_state === 'error' ? `<div class="login-err">No se envió: ${esc(m.mail_error)} <button class="btn sm" data-act="inRetry" data-id="${m.id}">Reintentar</button></div>` : ''}</article>`).join('') || '<div class="empty">Sin mensajes.</div>'}
      ${(ed || isClient()) && !closed ? `<div class="card in-reply"><textarea id="in_body" rows="4" data-ch="inDraft" placeholder="${isClient() ? 'Escribe tu mensaje' : dr.note ? 'Nota que solo ve el equipo' : 'Respuesta al solicitante'}">${esc(dr.body || '')}</textarea><div class="row sp wrap">${isClient() ? '<span></span>' : `<div class="row wrap"><label class="row sm"><input type="checkbox" data-ch="inNote" ${dr.note ? 'checked' : ''}> Nota interna</label>${t.requester_email && !dr.note ? `<label class="row sm"><input type="checkbox" id="in_mail" ${C.health.mail ? 'checked' : 'disabled'}> Enviar a ${esc(t.requester_email)}</label>` : ''}</div>`}<button class="btn pri" data-act="inReply">${dr.note ? 'Guardar nota' : 'Responder'}</button></div></div>` : closed ? '<p class="muted sm">El ticket está cerrado. Cámbialo a Abierto para responder.</p>' : ''}</div>
      ${isClient() ? '' : `<aside class="card in-side"><label class="lb">Estado${inSel('status', IN_ST.map(x => [x, x]), t.status, !ed)}</label><label class="lb">Prioridad${inSel('priority', IN_PR.map(x => [x, x]), t.priority, !ed)}</label><label class="lb">Responsable${inSel('assignee', [['', 'Sin asignar'], ...people], t.assignee, !ed)}</label><label class="lb">Área${inSel('area', withCur(allAreas(), t.area, 'Sin área'), t.area, !ed)}</label><label class="lb">Cliente${inSel('client', withCur(clientOptions(), t.client, 'Sin cliente'), t.client, !ed)}</label><label class="lb">Vence<input type="date" data-ch="inPatch" data-k="due_at" value="${t.due_at ? isoDay(new Date(t.due_at)) : ''}" ${ed ? '' : 'disabled'}></label>
        <label class="row sm"><input type="checkbox" data-ch="inPatch" data-k="restricted" ${t.restricted ? 'checked' : ''} ${ed ? '' : 'disabled'}> Restringido: solo lo ven el responsable, quien lo abrió, los observadores y el PM</label>
        <label class="lb">Observadores<select data-ch="inWatch" ${ed ? '' : 'disabled'}><option value="">Agregar persona…</option>${people.filter(p => !(t.watchers || []).includes(p[0])).map(p => `<option value="${esc(p[0])}">${esc(p[1])}</option>`).join('')}</select></label><div>${(t.watchers || []).map(w => `<span class="ztag">${esc(inWho(w))}${ed ? ` <button class="ibtn" data-act="inUnwatch" data-u="${esc(w)}" aria-label="Quitar">${ic('x', 11)}</button>` : ''}</span>`).join(' ')}</div>
        <details><summary>Historial (${d.log.length})</summary>${d.log.map(l => `<p class="sm"><b>${esc(prettyUser(l.actor))}</b> ${esc(l.change)} <span class="muted">${esc(fmtTS(l.at || l.created_at))}</span></p>`).join('')}</details></aside>`}</div></div>`;
}
async function inPatch(patch) {
  const b = UI.inbox, t = b.cur.ticket, seen = Object.fromEntries(Object.keys(patch).map(k => [k, t[k]]));
  try { await post(`/inbox/${t.id}/update`, { patch, seen }); toast('Cambio guardado'); } catch (e) { toast(e.message, 'err'); }
  try { b.cur = await api('/inbox/' + t.id); } catch (e) { b.id = 0; b.cur = null; toast('Con este cambio el ticket dejó de estar a tu alcance.'); }
  render(); inLoad(true);
}
function inRulesModal(r) {
  UI.inbox.rules = r; const x = r.rules, rows = Object.entries(x.domains || {});
  openModal(`<div class="row sp"><h2>Tickets por correo</h2><button class="btn" data-act="closeModal">Cerrar</button></div>${mailBoxHTML(r)}
    <p class="muted sm">El dominio del remitente decide a qué cliente y área entra el ticket. Un remitente sin regla entra sin cliente: solo lo ves tú y quien tenga alcance total o del área.</p>
    <label class="lb">Reglas, una por línea: dominio, cliente, área<textarea id="ir_dom" rows="6" placeholder="acme.com, Acme, Operaciones">${esc(rows.map(([d, v]) => [d, v.client, v.area].join(', ')).join('\n'))}</textarea></label>
    <label class="lb">Área para remitentes sin regla<input type="text" id="ir_area" value="${esc(x.area || '')}"></label>
    <label class="lb">Dominios de tu equipo (sus correos cuentan como respuesta, no como solicitud)<input type="text" id="ir_team" value="${esc((x.team || []).join(', '))}"></label>
    <label class="row sm" style="margin-top:10px"><input type="checkbox" id="ir_ack" ${x.ack ? 'checked' : ''}> Enviar acuse de recibo automático</label>
    <div class="row sp" style="margin-top:14px"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="inRulesSave">Guardar</button></div>`);
}

/* ---------- auditoría y versiones ---------- */
UI.audit = null;
function auditView() {
  if (!UI.audit) { UI.audit = { items: null }; api('/audit').then(r => { UI.audit.items = r.items; softRender(); }).catch(e => { UI.audit = null; toast(e.message, 'err'); }); }
  const it = UI.audit && UI.audit.items;
  if (!it) return '<div class="empty">Cargando…</div>';
  return `<div class="card"><p class="muted sm">Registro del servidor. Nadie puede editarlo ni borrarlo desde PM Hub.</p><div class="table-scroll"><table class="tb"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Sobre</th><th>Detalle</th><th>IP</th></tr></thead><tbody>${it.map(x => `<tr><td class="sm" style="white-space:nowrap">${esc(new Date(x.at).toLocaleString('es-PE'))}</td><td><b>${esc(x.actor)}</b></td><td>${esc(x.action)}</td><td>${esc(x.target || '—')}</td><td class="sm">${esc(x.detail || '')}</td><td class="muted sm">${esc(x.ip || '')}</td></tr>`).join('') || '<tr><td colspan="6">Sin registros.</td></tr>'}</tbody></table></div></div>`;
}
async function versionsModal(id) {
  openModal('<div class="empty">Cargando versiones…</div>');
  try {
    const items = (await api(`/history?kind=T&id=${encodeURIComponent(id)}`)).items; UI.versions = { id, items };
    openModal(`<div class="row sp"><div><h2>Versiones de #${esc(id)}</h2><p class="muted sm">Copias guardadas antes de cada cambio. Recuperar una crea un cambio nuevo; la actual también queda guardada.</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>
      ${items.length ? items.map((v, i) => `<div class="card kf-ver"><div class="row sp"><b>${esc(fmtTS(v.at))}</b><span class="muted sm">reemplazada por ${esc(prettyUser(v.by || ''))}</span><button class="btn sm" data-act="verRestore" data-i="${i}">Recuperar</button></div><p class="sm">${esc(trunc((v.data && v.data.notes) || 'Sin notas', 260))}</p><p class="muted xs">${((v.data && v.data.steps) || []).length} paso(s) · ${((v.data && v.data.plan) || []).length} actividad(es) · ${((v.data && v.data.meetings) || []).length} reunión(es)</p></div>`).join('') : '<div class="empty">Todavía no hay versiones anteriores.</div>'}`);
  } catch (e) { openModal(`<div class="login-err">${esc(e.message)}</div><button class="btn" data-act="closeModal">Cerrar</button>`); }
}
function healthCard() {
  const h = C.health, w = (h && h.warnings) || [], a = UI.aiStat;
  if (!a && isOwner() && configured()) { UI.aiStat = {}; api('/ai/status').then(r => { UI.aiStat = r; softRender(); }).catch(() => { }); }
  const NAME = { groq: 'Groq', gemini: 'Gemini', cloudflare: 'Cloudflare', openrouter: 'OpenRouter' };
  return `<div class="card stack" style="margin-bottom:16px"><h3>Estado del sistema</h3><div class="row wrap"><span class="pill ${hasDb() ? 'p-green' : 'p-red'}">Supabase ${hasDb() ? 'conectado' : 'sin configurar'}</span><span class="pill ${h && h.mail ? 'p-green' : 'p-grey'}">Correo ${h && h.mail ? 'listo' : 'sin configurar'}</span></div>
    ${w.length ? `<div class="login-err"><b>Seguridad por corregir</b><ul class="clean">${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : h ? '<div class="muted sm">Sin avisos de seguridad en la configuración del Worker.</div>' : ''}
    ${a && a.providers ? `<div><b class="sm">IA de hoy</b><div class="table-scroll"><table class="tb"><thead><tr><th>Proveedor</th><th>Respuestas</th><th>Fallos</th><th>Estado</th></tr></thead><tbody>${a.providers.map(p => { const u = (a.today || []).filter(x => x.provider === p), z = a.paused.filter(x => x.provider === p); return `<tr><td>${NAME[p] || p}</td><td>${u.reduce((s, x) => s + (x.calls || 0), 0)}</td><td>${u.reduce((s, x) => s + (x.errors || 0), 0)}</td><td class="sm">${z.length ? `${z.length} modelo(s) en pausa hasta ${esc(fmtTS(Math.min(...z.map(x => x.until))))}` : 'Disponible'}</td></tr>`; }).join('')}</tbody></table></div>${a.missing.length ? `<div class="muted sm">Respaldos gratuitos sin activar: ${esc(a.missing.join(', '))}.</div>` : ''}</div>` : ''}</div>`;
}

Object.assign(ACT, {
  reload: () => location.reload(),
  adminOn: () => elevateModal(),
  adminConfirm: async () => {
    try { const r = await post('/elevate', { password: $('#el_pass').value }); setSession({ token: r.token, exp: r.exp }); C.me.mode = 'admin'; C.me.adminUntil = r.adminUntil; closeModal(); UI.audit = null; loadUsers(); render(); toast('Modo Admin activo'); }
    catch (e) { const x = $('#el_err'); if (x) x.innerHTML = `<div class="login-err">${esc(e.message)}</div>`; }
  },
  adminOff: async () => { try { const r = await post('/elevate', { off: true }); setSession({ token: r.token, exp: r.exp }); } catch (e) { return toast(e.message, 'err'); } C.me.mode = 'pm'; C.me.adminUntil = 0; UI.um.cred = null; render(); },
  pwOpen: () => openModal(passwordHTML(false)),
  pwSave: async () => {
    const bad = m => { $('#pw_err').innerHTML = `<div class="login-err">${esc(m)}</div>`; };
    if ($('#pw_new').value !== $('#pw_rep').value) return bad('Las dos contraseñas nuevas no coinciden.');
    try { const r = await post('/password', { current: $('#pw_cur').value, next: $('#pw_new').value }); setSession({ token: r.token, exp: r.exp }); location.reload(); } catch (e) { bad(e.message); }
  },
  kfAsk: async () => {
    const f = UI.kf; f.ask = $('#kf_text').value.trim(); if (f.ask.length < 4) return toast('Describe el KPI que necesitas.', 'err');
    f.busy = 'ask'; render();
    try { const r = await post('/kpi/ask', { text: f.ask, provider: S.settings.aiProvider }); f.draft = { ...r.kpi, via: r.via, request: f.ask }; f.prevRes = null; f.busy = ''; render(); kfDraftModal(); kfPreview(); }
    catch (e) { f.busy = ''; render(); toast(e.message, 'err'); }
  },
  kfNew: () => { const f = UI.kf; f.draft = { name: 'Tickets cerrados', unit: 'tickets', target: null, direction: 'min', spec: { metric: 'count', date: 'resolved', filters: [], group: 'none' } }; f.prevRes = null; kfDraftModal(); kfPreview(); },
  kfEdit: d => { const k = (S.kpiCatalog || []).find(x => x.id === d.id); if (!k) return; UI.kf.draft = JSON.parse(JSON.stringify(k)); UI.kf.prevRes = UI.kf.res[k.id]; kfDraftModal(); },
  kfChange: async () => {
    const f = UI.kf, text = $('#kf_change').value.trim(); if (!text) return; f.busy = 'change'; kfDraftModal();
    try { const r = await post('/kpi/ask', { text, current: { name: f.draft.name, target: f.draft.target, direction: f.draft.direction, ...f.draft.spec } }); f.draft = { ...f.draft, ...r.kpi, via: 'ia' }; } catch (e) { toast(e.message, 'err'); }
    f.busy = ''; kfDraftModal(); kfPreview();
  },
  kfCondDel: d => { UI.kf.draft.spec[d.n].splice(+d.i, 1); if (d.n === 'cond' && !UI.kf.draft.spec.cond.length) return kfDraftModal(); kfPreview(); },
  kfCondAdd: d => {
    const s = UI.kf.draft.spec, f = $(`#kfc_${d.n}_f`).value, op = $(`#kfc_${d.n}_o`).value, raw = $(`#kfc_${d.n}_v`).value.trim(), bool = /^(on_time|overdue|is_open|reopened|has_assignee|has_due)$/.test(f);
    if (!bool && !raw) return toast('Escribe el valor de la condición.', 'err');
    s[d.n] = s[d.n] || []; s[d.n].push({ f, op: bool ? 'eq' : op, v: bool ? op !== 'neq' : raw }); kfPreview();
  },
  kfSave: async () => {
    const f = UI.kf, k = f.draft; if (!isAdmin() || !k) return;
    let c; try { c = (await post('/kpi/check', k)).kpi; } catch (e) { return toast(e.message, 'err'); }
    const old = (S.kpiCatalog || []).find(x => x.id === k.id), now = Date.now(), { dropped, ...clean } = c;
    const row = { ...(old || {}), ...clean, id: k.id || uid(), source: 'facts', metric: clean.spec.metric, group: 'Tickets', frequency: 'Mensual', owner: (old && old.owner) || 'Project Manager', iso: (old && old.iso) || '9.1', formula: kfExplain(clean.spec), request: k.request || (old && old.request) || '', active: true, archived: false, createdAt: (old && old.createdAt) || now, createdBy: (old && old.createdBy) || meName(), updatedAt: now, updatedBy: meName() };
    S.kpiCatalog = (S.kpiCatalog || []).filter(x => x.id !== row.id).concat(row);
    auditAdmin(old ? 'Editó KPI' : 'Creó KPI', row.name); f.draft = null; f.ask = ''; save(500); closeModal(); render(); toast('KPI guardado');
  },
  kfDetail: d => kfDetail(d.id),
  kfCsv: () => { const c = UI.kf.csv; if (!c || !c.rows.length) return; const cols = Object.keys(c.rows[0]), q = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }; download(`${norm(c.name).replace(/[^a-z0-9]+/g, '-')}.csv`, '\ufeff' + [cols.join(','), ...c.rows.map(r => cols.map(x => q(r[x])).join(','))].join('\r\n'), 'text/csv'); },
  kfFill: async () => {
    const f = UI.kf, n = Math.min(24, ymSpan(f.from, f.to)); let total = 0;
    try { for (let i = 0; i < n; i++) { const m = ymAdd(f.from, i); let page = 1; do { f.fill = `Leyendo ${ymLabel(m)}…`; render(); const r = await post('/kpi/backfill', { month: m, page, keywords: S.settings.keywords }); total += r.saved; page = r.next; } while (page); } toast(`${total} ticket(s) cerrados registrados`); }
    catch (e) { toast(`Se registraron ${total}. ${e.message}`, 'err'); }
    f.fill = ''; f.dims = null; f.key = ''; render();
  },
  kfClose: async () => { const m = $('#kf_close').value, has = UI.kf.hist.items.some(x => x.period === m); if (has && !confirm('Ese mes ya está cerrado. ¿Recalcularlo con los datos actuales?')) return; try { const r = await post('/kpi/close', { period: m, force: has }); toast(`${r.saved} valor(es) guardados`); UI.kf.hist = null; render(); } catch (e) { toast(e.message, 'err'); } },
  kpiRestore: d => { const k = S.kpiCatalog.find(x => x.id === d.id); if (!k) return; k.archived = false; k.active = true; k.updatedAt = Date.now(); auditAdmin('Restauró KPI', k.name); save(500); render(); },
  inQuick: d => { const b = UI.inbox; b.f[d.k] = d.v; b.f.estado = 'abiertos'; inLoad(); render(); },
  inOpen: async d => { const b = UI.inbox; b.id = +d.id; b.cur = null; render(); try { b.cur = await api('/inbox/' + b.id); } catch (e) { b.id = 0; toast(e.message, 'err'); } render(); },
  inBack: () => { UI.inbox.id = 0; UI.inbox.cur = null; render(); inLoad(); },
  inNew: () => {
    const c = isClient();
    openModal(`<div class="row sp"><h2>Nuevo ticket</h2><button class="btn" data-act="closeModal">Cerrar</button></div><label class="lb">Asunto<input type="text" id="in_subject" maxlength="300"></label><label class="lb">Descripción<textarea id="in_desc" rows="5"></textarea></label>
      <div class="kf-form"><label class="lb">Prioridad<select id="in_prio">${IN_PR.map(p => `<option ${p === 'Normal' ? 'selected' : ''}>${p}</option>`).join('')}</select></label>${c ? '' : `<label class="lb">Cliente<select id="in_client"><option value="">Sin cliente (interno)</option>${clientOptions().filter(clientOk).map(x => `<option>${esc(x)}</option>`).join('')}</select></label><label class="lb">Área<select id="in_area"><option value="">Sin área</option>${allAreas().map(x => `<option>${esc(x)}</option>`).join('')}</select></label><label class="lb">Vence<input type="date" id="in_due"></label><label class="lb">Nombre del solicitante<input type="text" id="in_rname"></label><label class="lb">Correo del solicitante<input type="email" id="in_rmail"></label>`}</div>
      ${c ? '' : '<label class="row sm" style="margin-top:10px"><input type="checkbox" id="in_res"> Restringido</label>'}<div class="row sp" style="margin-top:14px"><button class="btn" data-act="closeModal">Cancelar</button><button class="btn pri" data-act="inCreate">Crear ticket</button></div>`);
  },
  inCreate: async (d, el) => {
    const v = i => ($('#' + i) || {}).value || ''; if (!v('in_subject').trim()) return toast('Escribe el asunto.', 'err'); el.disabled = true;
    try { const r = await post('/inbox', { subject: v('in_subject'), body: v('in_desc'), priority: v('in_prio'), client: v('in_client'), area: v('in_area'), due_at: v('in_due') ? new Date(v('in_due') + 'T23:59:00').toISOString() : '', requester_name: v('in_rname'), requester_email: v('in_rmail'), restricted: !!($('#in_res') || {}).checked }); closeModal(); toast(`Ticket PM-${r.id} creado`); inLoad(); ACT.inOpen({ id: r.id }); }
    catch (e) { el.disabled = false; toast(e.message, 'err'); }
  },
  inReply: async (d, el) => {
    const b = UI.inbox, id = b.id, dr = b.draft[id] || {}, body = $('#in_body').value.trim(); if (!body) return; el.disabled = true;
    try { await post(`/inbox/${id}/reply`, { body, public: !dr.note, mail: !!($('#in_mail') || {}).checked }); delete b.draft[id]; b.cur = await api('/inbox/' + id); render(); inLoad(true); } catch (e) { el.disabled = false; toast(e.message, 'err'); }
  },
  inRetry: async d => { try { await post(`/inbox/${UI.inbox.id}/retry`, { message: d.id }); UI.inbox.cur = await api('/inbox/' + UI.inbox.id); render(); } catch (e) { toast(e.message, 'err'); } },
  inUnwatch: d => inPatch({ watchers: UI.inbox.cur.ticket.watchers.filter(x => x !== d.u) }),
  inRules: async () => { try { const [r, o] = await Promise.all([api('/inbox/rules'), api('/inbox/outlook')]); UI.ms = o; inRulesModal(r); } catch (e) { toast(e.message, 'err'); } },
  inRulesSave: async () => {
    const domains = {}; $('#ir_dom').value.split('\n').map(l => l.split(',').map(x => x.trim())).filter(x => x[0]).forEach(([d, client, area]) => domains[d] = { client: client || '', area: area || '' });
    try { await post('/inbox/rules', { domains, area: $('#ir_area').value, team: $('#ir_team').value.split(',').map(x => x.trim()).filter(Boolean), ack: $('#ir_ack').checked }); closeModal(); toast('Reglas guardadas'); } catch (e) { toast(e.message, 'err'); }
  },
  versions: d => versionsModal(d.id),
  verRestore: d => {
    const v = UI.versions.items[+d.i], t = S.tickets[UI.versions.id]; if (!v || !t || !confirm('¿Recuperar esta versión del ticket?')) return;
    SH_T.filter(k => !['zdStatus', 'updatedAt', 'zdClosed', 'audit', 'subject'].includes(k)).forEach(k => { if (v.data[k] === undefined) delete t[k]; else t[k] = JSON.parse(JSON.stringify(v.data[k])); });
    ['steps', 'reminders', 'meetings'].forEach(k => { if (!Array.isArray(t[k])) t[k] = []; }); auditTicket(t, 'Recuperó una versión anterior', fmtTS(v.at)); save(500); closeModal(); render(); toast('Versión recuperada');
  }
});
Object.assign(CH, {
  kfSet: el => { const f = UI.kf; f[el.dataset.k] = el.value || (el.type === 'month' ? f[el.dataset.k] : ''); if (f.from > f.to) el.dataset.k === 'from' ? f.to = f.from : f.from = f.to; render(); },
  kfAskText: el => { UI.kf.ask = el.value; },
  kfHistClient: el => { UI.kf.histClient = el.value; render(); },
  kfD: el => { const k = UI.kf.draft, v = el.value; k[el.dataset.k] = el.dataset.k === 'target' ? (v === '' ? null : Number(v)) : v; if (el.dataset.k !== 'name') kfDraftModal(); },
  kfS: el => { const s = UI.kf.draft.spec; s[el.dataset.k] = el.value; if (['sum', 'avg', 'median', 'p90'].includes(s.metric)) s.measure = s.measure || 'resolution_days'; else delete s.measure; if (s.metric === 'pct') { if (!(s.cond || []).length) s.cond = [{ f: 'on_time', op: 'eq', v: true }]; } else delete s.cond; kfPreview(); },
  inSet: el => { UI.inbox.f[el.dataset.k] = el.value; inLoad(); },
  inPatch: el => { const k = el.dataset.k; inPatch({ [k]: el.type === 'checkbox' ? el.checked : k === 'due_at' ? (el.value ? new Date(el.value + 'T23:59:00').toISOString() : null) : el.value }); },
  inWatch: el => { if (el.value) inPatch({ watchers: [...(UI.inbox.cur.ticket.watchers || []), el.value] }); },
  inDraft: el => { const b = UI.inbox; (b.draft[b.id] = b.draft[b.id] || {}).body = el.value; },
  inNote: el => { const b = UI.inbox, d = b.draft[b.id] = b.draft[b.id] || {}; d.body = $('#in_body').value; d.note = el.checked; render(); }
});
['adminOn', 'adminConfirm', 'adminOff', 'pwOpen', 'pwSave', 'kfDetail', 'kfCsv', 'inQuick', 'inOpen', 'inBack', 'inNew', 'inCreate', 'inReply', 'inRetry', 'versions'].forEach(x => VIEW_ACT.add(x));
['kfSet', 'kfHistClient', 'inSet', 'inDraft', 'inNote'].forEach(x => VIEW_CH.add(x));

/* Consulta barata cada 20 s: solo descarga datos si alguien guardó algo. */
async function pollRev() {
  if (document.hidden || !session() || !C.identityVerified || (C.me && C.me.mustChange)) return;
  if (hasDb() && canSyncShared() && !SH.busy) { try { const r = await api('/rev'); if (r.rev !== SH.rev) await syncShared(); } catch (e) { SH.err = e.message; } }
  pollRev.n++;
  if (UI.route.v === 'inbox' && UI.inbox.list && pollRev.n % 3 === 0) inLoad(true);
  if (pollRev.n % 3 === 0) crLoad();
}
pollRev.n = 0;
let tipEl = null;
document.addEventListener('pointermove', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (!el) { if (tipEl) tipEl.hidden = true; return; }
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'kf-tip'; document.body.appendChild(tipEl); }
  tipEl.textContent = el.dataset.tip; tipEl.hidden = false;
  tipEl.style.left = Math.min(innerWidth - tipEl.offsetWidth - 8, e.clientX + 12) + 'px'; tipEl.style.top = Math.max(8, e.clientY - 34) + 'px';
});
document.addEventListener('error', e => { const v = e.target.closest && e.target.closest('.client-portal-visual'); if (v) v.style.display = 'none'; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'el_pass') ACT.adminConfirm(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollRev(); });

/* ---------- Inicio: qué hacer ahora, en palabras simples ---------- */
const HOME_WHY = { venc: 'Vencido', resp: 'Esperan respuesta', paso: 'Próximo' };
UI.navMore = !!loadJSON('pm_nav_more_v1', false);
function homeView() {
  const h = new Date().getHours(), hola = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  const open = Object.values(S.tickets).filter(t => !t.zdClosed && showTicket(t) && canOpenTicket(t.id)), ids = new Set(open.map(t => t.id));
  const rows = owedRows().filter(r => ids.has(r.t.id)), soon = isoDay(new Date(Date.now() + 7 * 864e5)), today = isoDay(new Date());
  const late = rows.filter(r => r.kind === 'venc'), wait = rows.filter(r => r.kind === 'resp');
  const next = rows.filter(r => r.kind === 'paso' && r.due && String(r.due).slice(0, 10) <= soon);
  const noDate = rows.filter(r => r.kind === 'dato' && /fecha de cierre/.test(r.what)).length;
  const per = new Map(); [...late, ...wait, ...next].forEach(r => { if (!per.has(r.t.id)) per.set(r.t.id, r); });
  const list = [...per.values()].slice(0, 8);
  const inb = UI.inbox.counts || {}, canIn = hasDb() && canViewModule('inbox');
  if (canIn && !UI.inbox.list && !UI.inbox.busy) setTimeout(() => inLoad(true), 0);
  const card = (n, label, help, act, hot) => `<button class="card home-n ${hot && n ? 'hot' : ''}" ${act}><b>${n}</b><span>${label}</span><small>${help}</small></button>`;
  const go = v => `data-act="nav" data-v="${v}"`, owed = k => canViewModule('owed') ? `data-act="homeOwed" data-k="${k}"` : `data-act="nav" data-v="myTickets"`;
  const quick = [
    canIn && canEditModule('inbox') && ['data-act="homeTicket"', 'plus', 'Crear un ticket', 'Registra una solicitud nueva'],
    isAdmin() && hasDb() && [go('kpis'), 'spark', 'Pedir un KPI', 'Escríbelo con tus palabras'],
    canViewModule('daily') && [go('daily'), 'table', 'Resumen del día', 'Listo para copiar y enviar'],
    canViewModule('status') && [go('status'), 'chart', 'Horas por cliente', 'Avance y horas del mes, con abiertos y cerrados'],
    canViewModule('cal') && [go('cal'), 'cal', 'Ver calendario', 'Entregas y tareas por fecha']
  ].filter(Boolean).slice(0, 4);
  const loading = !open.length && !S.lastSync;
  return `<div class="page home"><h1>${hola}, ${esc(prettyUser(meName()))}</h1><p class="lead">${loading ? 'Cargando tus tickets…' : late.length + wait.length ? `Tienes ${late.length + wait.length} asunto${late.length + wait.length === 1 ? '' : 's'} que atender primero.` : 'No hay nada vencido ni clientes esperando respuesta.'}</p>
    ${crHomeHTML()}<div class="home-ns">${card(wait.length, 'Clientes esperando', 'Escribieron y nadie respondió', owed('resp'), 1)}${card(late.length, 'Actividades vencidas', 'Ya pasó su fecha', owed('venc'), 1)}${card(next.length, 'Vencen en 7 días', 'Actividades con fecha próxima', owed('paso'))}${canIn ? card(inb.abiertos || 0, 'Mesa de ayuda', `${inb.sin_asignar || 0} sin responsable`, go('inbox')) : card(open.length, 'Tickets abiertos', 'Los que puedes ver', go('myTickets'))}</div>
    <div class="home-2"><section class="card"><h3>Atiende primero</h3>${list.length ? `<ul class="home-list">${list.map(r => { const d = r.due ? String(r.due).slice(0, 10) : ''; return `<li><button data-act="openTicket" data-id="${esc(r.t.id)}"><span class="pill ${r.kind === 'paso' ? 'p-inference' : 'p-red'}">${r.kind === 'paso' && d === today ? 'Hoy' : HOME_WHY[r.kind]}</span><span class="ht"><b>${esc(r.t.subject)}</b><small>${esc([r.t.client || 'Sin cliente', tRef(r.t), r.kind !== 'resp' && r.what, d && 'fecha ' + d.split('-').reverse().join('/')].filter(Boolean).join(' · '))}</small></span>${ic('chev', 14)}</button></li>`; }).join('')}</ul>` : `<div class="empty">${loading ? 'Cargando…' : 'Todo al día.'}</div>`}
      ${noDate && canViewModule('owed') ? `<button class="btn sm" data-act="homeOwed" data-k="dato">${noDate} ticket${noDate === 1 ? '' : 's'} sin fecha de cierre: completar</button>` : ''}</section>
    <section class="card"><h3>Accesos rápidos</h3><div class="home-q">${quick.map(q => `<button ${q[0]}>${ic(q[1], 18)}<span><b>${q[2]}</b><small>${q[3]}</small></span></button>`).join('')}</div></section></div></div>`;
}
/* Correo: qué falta y los dos valores que hay que copiar, sin salir de la pantalla. */
function mailSetupHTML(r) {
  const url = String(DEFAULT_WORKER_URL || S.settings.workerUrl || '').replace(/\/+$/, ''), seen = r.seen ? new Date(r.seen) : null, alive = seen && Date.now() - seen < 20 * 60000;
  if (alive) return `<div class="mail-ok">${ic('check', 14)} Conectado. Última revisión del buzón: ${esc(ago(r.seen))}.</div>`;
  if (!UI.mailKey) { const a = crypto.getRandomValues(new Uint8Array(24)); UI.mailKey = [...a].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[x % 56]).join(''); }
  const val = (id, v) => `<div class="mail-val"><code id="${id}">${esc(v)}</code><button class="btn sm" data-act="copyEl" data-el="${id}">Copiar</button></div>`;
  return `<div class="mail-steps"><b>${seen ? `El buzón dejó de revisarse ${esc(ago(r.seen))}` : 'El correo todavía no está conectado'}</b><ol>
    <li class="${r.ready ? 'done' : ''}">${r.ready ? 'MAIL_SECRET ya está en el Worker.' : `En Cloudflare, crea el secreto <b>MAIL_SECRET</b> con este valor y guárdalo un momento, lo usarás otra vez:${val('mk_key', UI.mailKey)}`}</li>
    <li>En script.google.com, con la cuenta del buzón, pega <b>gmail-script.gs</b>.</li>
    <li>En sus propiedades agrega <b>MAIL_SECRET</b> con el mismo valor y <b>WORKER_URL</b> con:${val('mk_url', url)}</li>
    <li>Ejecuta <b>instalar</b>. Al volver aquí debe decir «Conectado».</li></ol></div>`;
}
const copyRow = (id, v) => `<div class="mail-val"><code id="${id}">${esc(v)}</code><button class="btn sm" data-act="copyEl" data-el="${id}">Copiar</button></div>`;
function outlookHTML() {
  const o = UI.ms || {}, url = String(DEFAULT_WORKER_URL || S.settings.workerUrl || '').replace(/\/+$/, ''), old = o.ok && Date.now() - o.ok > 15 * 60000;
  if (o.connected) return `<div class="${o.error ? 'login-err' : 'mail-ok'}">${o.error ? `<b>Outlook necesita atención.</b><br>${esc(o.error)}` : `${ic('check', 14)} Conectado a ${esc(o.mail)}`}</div>
    <p class="sm">Abren ticket los correos de la carpeta <b>${esc(o.folder)}</b>. Última revisión: ${o.ok ? esc(ago(o.ok)) : 'todavía ninguna'}.</p>${old && !o.error ? '<div class="login-err">No se está revisando solo. En Cloudflare agrega el Cron Trigger <b>*/5 * * * *</b>.</div>' : ''}
    <div class="row wrap"><button class="btn pri" data-act="msRun">Revisar ahora</button>${o.error ? '<button class="btn" data-act="msStart">Conectar de nuevo</button>' : ''}${o.error ? '' : '<button class="btn" data-act="msStart">Cambiar de cuenta</button>'}<button class="btn" data-act="msOff">Desconectar</button></div><p class="muted sm">Al cambiar de cuenta, los tickets se conservan y las respuestas salen desde el correo nuevo. La cuenta actual sigue activa hasta que termines.</p>`;
  if (UI.msUrl) return `<div class="mail-steps"><b>Falta un paso</b><p>Inicia sesión con la cuenta que recibirá los tickets y acepta los permisos.</p><div class="row wrap"><a class="btn pri" href="${esc(UI.msUrl)}" target="_blank" rel="noopener noreferrer">Continuar en Microsoft</a><button class="btn" data-act="msCheck">Ya acepté</button></div></div>`;
  return `<div class="mail-steps"><b>Conectar Outlook</b><ol><li class="${o.ready ? 'done' : ''}">${o.ready ? 'Las claves de Microsoft ya están en el Worker.' : `Registra PM Hub en Microsoft y guarda sus tres claves en el Worker. Los pasos están en <b>OUTLOOK.md</b>. La dirección de redirección es:${copyRow('ms_red', url + '/mail/outlook')}`}</li>
    <li>Carpeta de Outlook que abrirá tickets. Si no existe, se crea:<input type="text" id="ms_folder" maxlength="60" value="${esc(o.folder || 'Tickets')}" style="margin-top:5px"></li></ol>
    <div class="row" style="margin-top:10px"><button class="btn pri" data-act="msStart" ${o.ready ? '' : 'disabled'}>Conectar Outlook</button></div></div>`;
}
function mailBoxHTML(r) {
  const tab = UI.mailTab || (!(UI.ms || {}).connected && (r.seen || r.ready) && !(UI.ms || {}).ready ? 'gmail' : 'outlook'), t = (k, l) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="mailTab" data-k="${k}">${l}</button>`;
  return `<div class="fbar" style="margin:12px 0">${t('outlook', 'Outlook / Microsoft 365')}${t('gmail', 'Gmail')}</div>${tab === 'gmail' ? mailSetupHTML(r) : outlookHTML()}`;
}
/* Redibuja el estado del correo sin perder lo que se esté escribiendo en las reglas. */
const msRedraw = () => {
  const ids = ['ir_dom', 'ir_area', 'ir_team', 'ir_ack'], keep = ids.map(i => $('#' + i)).map(x => x && (x.type === 'checkbox' ? x.checked : x.value)); if (keep[0] == null) return;
  inRulesModal(UI.inbox.rules);
  ids.forEach((i, n) => { const x = $('#' + i); if (x) x.type === 'checkbox' ? x.checked = keep[n] : x.value = keep[n]; });
};
Object.assign(ACT, {
  mailTab: d => { UI.mailTab = d.k; msRedraw(); },
  msStart: async () => {
    if (!adminMode()) return toast('Activa primero el modo Admin, arriba a la derecha.', 'err');
    try { UI.msUrl = (await post('/inbox/outlook/start', { folder: ($('#ms_folder') || {}).value || (UI.ms || {}).folder })).url; UI.ms.connected = false; msRedraw(); } catch (e) { toast(e.message, 'err'); }
  },
  msCheck: async () => { try { UI.ms = await api('/inbox/outlook'); if (UI.ms.connected) UI.msUrl = ''; else toast('Todavía no aparece conectado. Termina el inicio de sesión en la otra pestaña.', 'err'); msRedraw(); } catch (e) { toast(e.message, 'err'); } },
  msRun: async (d, el) => { el.disabled = true; el.textContent = 'Revisando…'; try { UI.ms = await post('/inbox/outlook/run', {}); msRedraw(); inLoad(true); } catch (e) { el.disabled = false; toast(e.message, 'err'); } },
  msOff: async () => {
    if (!adminMode()) return toast('Activa primero el modo Admin, arriba a la derecha.', 'err');
    if (!confirm('¿Desconectar Outlook? Los tickets se conservan, pero no entrarán correos nuevos.')) return;
    try { UI.ms = await post('/inbox/outlook/off', {}); UI.msUrl = ''; msRedraw(); } catch (e) { toast(e.message, 'err'); }
  },
  navMore: () => { UI.navMore = !UI.navMore; try { localStorage.setItem('pm_nav_more_v1', JSON.stringify(UI.navMore)); } catch { } render(); },
  moreFilters: () => { UI.moreFilters = !UI.moreFilters; render(); },
  homeOwed: d => { UI.owed.kind = d.k; go('owed'); },
  homeTicket: () => { go('inbox'); ACT.inNew(); },
  kfExample: d => { UI.kf.ask = d.q; render(); const x = $('#kf_text'); if (x) x.focus(); },
  passShow: (d, el) => { const x = $('#lg_pass'), on = x.type === 'password'; x.type = on ? 'text' : 'password'; el.textContent = on ? 'Ocultar' : 'Mostrar'; }
});
['navMore', 'moreFilters', 'homeOwed', 'homeTicket', 'passShow'].forEach(x => VIEW_ACT.add(x));

/* ---------- Slack: todos los canales, con el motivo por el que alguno no se puede leer ---------- */
const SL_F = [['all', 'Todos'], ['private', 'Privados'], ['public', 'Públicos'], ['zd', 'Con ticket de Zendesk'], ['nobot', 'Sin acceso del bot'], ['arch', 'Archivados']];
/* También se puede pegar el enlace del canal o su ID. */
const slackQ = v => (String(v || '').match(/(?:archives\/|client\/\w+\/)([CG][A-Z0-9]{6,})/) || [0, String(v || '')])[1];
const slackNum = c => (String(c.name).match(/(?:^|[-_])(\d{3,7})(?=[-_]|$)/) || [])[1] || '';
const slackTicketOf = c => Object.values(S.tickets || {}).find(t => !isSlackOnlyRecord(t) && String(t.slackId || '') === String(c.id));
function slackSearchView() {
  if (!isAdmin()) return crAskView();
  const st = UI.slackSearch, f = st.f || 'all', all = (C.channels || []).map(c => ({ c, zt: slackTicketOf(c) }));
  const is = { all: () => true, private: x => x.c.private, public: x => !x.c.private, zd: x => x.zt || x.c.linkedToZendesk, nobot: x => x.c.is_member !== true && !x.c.archived, arch: x => x.c.archived };
  const list = all.filter(is[f]).sort((a, b) => !!a.c.archived - !!b.c.archived || a.c.name.localeCompare(b.c.name, 'es')), q = norm(slackQ(st.q));
  const saved = new Set([...(S.slackNoTicket || []).map(String), ...(C.channels || []).filter(c => c.approvedAsSlackTicket === true).map(c => String(c.id))]);
  const hay = c => norm([c.name, c.id, c.topic, c.purpose].join(' ')), shown = list.filter(x => !q || hay(x.c).includes(q)).length;
  const selected = UI.slackView.detail && UI.slackView.detail.channel, bot = c => c.is_member === true;
  const card = ({ c, zt }) => {
    const id = String(c.id), rid = slackOnlyRecordId(id), rec = S.tickets[rid], approved = saved.has(id), num = slackNum(c);
    const client = slackSpaceClient((S.slackSpaces || {})[id] || {}, rec, c), ready = !!(rec && isSlackOnlyRecord(rec) && rec.slackOnlyActive !== false && client);
    const b = (act, label, pri, x = id) => `<button class="btn sm ${pri ? 'pri' : ''}" data-act="${act}" data-id="${esc(x)}">${label}</button>`;
    let state = '', acts = '';
    if (zt) { state = `<span class="pill p-green">Ticket #${esc(zt.id)}</span>`; acts = b('openTicket', 'Abrir ticket', 1, String(zt.id)); }
    else if (slackDone(rec)) { state = '<span class="pill p-grey">Ticket cerrado</span>'; acts = bot(c) ? b('slackReopen', 'Reabrir ticket', 1, rid) : b('slackConnect', 'Conectar bot', 1); }
    else if (approved) { state = `<span class="pill p-green">${ready ? 'Ticket activo' : client ? 'Falta recuperar la ficha' : 'Falta asignar cliente'}</span>`; if (bot(c)) acts = client ? b('openSlackOnlyTicket', ready ? 'Abrir ticket' : 'Reparar ficha', 1, rid) : b('slackChannelAssign', 'Asignar cliente', 1); else if (!c.archived) acts = b('slackConnect', 'Conectar bot', 1); }
    else if (c.archived) acts = bot(c) ? b('slackChannelOpen', 'Ver canal') : '';
    else if (!bot(c) && (c.via || []).length) { state += `<span class="pill p-inference">Está ${esc(c.via.map(prettyUser).join(', '))}</span>`; acts = noAccessBtns(c); }
    else if (!bot(c)) acts = b('slackConnect', 'Conectar bot', 1) + noAccessBtns(c);
    else acts = b('slackChannelAdd', 'Activar ticket', 1) + b('slackChannelOpen', 'Ver canal');
    if (!zt && !approved && num && !S.tickets[num] && /^(ticket|dt|evo|evolutivo|pry|proyecto|deuda)/i.test(c.name)) acts += `<button class="btn sm" data-act="slackBring" data-id="${esc(id)}" data-n="${num}">Traer #${num} de Zendesk</button>`;
    return `<article class="slack-channel-card slack-all-channel-card" data-channel-name="${esc(hay(c))}"><div class="row wrap"><span class="pill ${c.private ? 'p-cliente' : 'p-grey'}">${c.private ? 'Privado' : 'Público'}</span>${c.archived ? '<span class="pill p-grey">Archivado</span>' : ''}${bot(c) ? '' : '<span class="pill p-red">Sin acceso del bot</span>'}${state}</div><h3>#${esc(c.name)}</h3><p class="muted sm">${esc([c.topic || c.purpose || (c.num_members ? c.num_members + ' integrantes' : ''), c.created ? 'creado el ' + new Date(c.created * 1000).toLocaleDateString('es-PE') : ''].filter(Boolean).join(' · '))}</p>${(c.via || []).length && !bot(c) ? `<p class="sm">Pídele a ${esc(prettyUser(c.via[0]))} que lo solicite aquí o envíale el mensaje para que dé acceso.</p>` : ''}<div class="sl-acts">${acts}</div></article>`;
  };
  const note = (C.slackUserErr ? `<div class="login-err">No se pudieron leer tus canales privados: ${esc(C.slackUserErr)}</div>` : '') + slackAccessHTML(all);
  return `<div class="page wide-page slack-search-page"><div class="section-head"><div><h1>Canales de Slack</h1><p class="lead">Todos los canales que Slack entrega a PM Hub. Activa uno para seguirlo como ticket.</p></div><div class="row wrap"><button class="btn" data-act="slackRefresh">${ic('refresh', 14)} Actualizar canales</button><button class="btn" data-act="slackRepair">Reparar aprobaciones</button></div></div>
    ${UI.slackErr ? `<div class="login-err">${esc(UI.slackErr)}</div>` : ''}${note}
    ${selected ? '' : crInboxHTML() + smHTML()}${selected ? slackChannelDetailHTML() : C.channels.length ? `<div class="slack-list-toolbar"><input type="search" class="sl-q" data-ch="slackAllSearch" value="${esc(st.q)}" placeholder="Buscar por nombre, número o enlace del canal" aria-label="Buscar canales"><span class="muted sm" data-slack-all-count>${shown} de ${list.length} canal(es)</span></div>
    ${crModeHTML()}<div class="fbar" style="margin-bottom:14px">${SL_F.map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="slackF" data-k="${k}">${l} <b>${all.filter(is[k]).length}</b></button>`).join('')}</div>
    <div class="slack-channel-grid">${list.map(x => card(x).replace('<article ', q && !hay(x.c).includes(q) ? '<article hidden ' : '<article ')).join('')}<div class="empty" data-slack-all-empty ${shown ? 'hidden' : ''}>No aparece con ese texto y filtro. Si es privado, Slack no lo muestra hasta que alguien del canal dé acceso. Usa <b>Registrar un canal que no veo</b> para contar sus horas mientras tanto.</div></div>` : '<div class="empty">Todavía no hay canales cargados. Pulsa «Actualizar canales».</div>'}</div>`;
}
/* ---------- Canales sin acceso ----------
   Slack solo entrega un canal privado a quien está dentro (tú o el bot): ninguna API lo evita.
   Aquí se resuelve lo que sí se puede: conectar los públicos de una vez, pedir el acceso con un
   mensaje listo y contar las horas del canal aunque todavía no se pueda leer. */
const slackAs = () => C.slackAs || { kind: 'bot', name: '' };
/* Acepta el nombre, el enlace o el ID del canal. */
function slackRefOf(raw, id = '') {
  const v = String(raw || '').trim(), hit = slackQ(v), byId = /^[CG][A-Z0-9]{6,}$/.test(hit) ? hit : '', cid = byId || id, ch = cid ? (C.channels || []).find(c => String(c.id) === cid) : null;
  const name = ch ? ch.name : byId ? '' : v.replace(/^#/, '').trim().toLowerCase();
  return cid || name ? { id: cid, name } : null;
}
const sameSlackRef = (a, b) => !!(a && b && ((a.id && b.id) ? String(a.id) === String(b.id) : a.name && b.name && norm(a.name) === norm(b.name)));
const manualOfChannel = c => c ? (S.statusManual || []).find(t => sameSlackRef(t.slackRef, c)) || null : null;
/* Al activar el canal, el registro provisional pasa a la ficha real con sus horas. */
function adoptManualSlack(record) {
  const old = manualOfChannel({ id: record.slackId, name: record.slackName }); if (!old || !isAdmin()) return;
  record.rep = joinRep(record.rep, old.rep);
  S.statusManual = S.statusManual.filter(x => x !== old);
  (S.clientUpdates || []).forEach(x => { if (String(x.recordId) === String(old.id)) x.recordId = record.id; });
  auditTicket(record, 'Unió el registro sin acceso', `${old.subject} · horas conservadas`);
}
const slackInviteText = c => {
  const a = slackAs(), who = a.name ? '@' + a.name : a.kind === 'user' ? 'a mi usuario' : '@ y elige el bot de PM Hub';
  return `Hola, ¿me ayudas con el canal #${c.name}? Necesito darle seguimiento en PM Hub. Solo escribe esto dentro del canal:\n/invite ${who}`;
};
const slackChannelUrl = c => C.teamId ? `https://app.slack.com/client/${encodeURIComponent(C.teamId)}/${encodeURIComponent(c.id)}` : '';
const noAccessBtns = c => `<button class="btn sm" data-act="slackInvite" data-id="${esc(c.id)}">Copiar mensaje para pedir acceso</button>${manualOfChannel(c) ? '<span class="pill p-green">Sus horas ya cuentan</span>' : `<button class="btn sm" data-act="slackTrack" data-id="${esc(c.id)}">Contar horas sin acceso</button>`}${slackChannelUrl(c) ? `<a class="btn sm" href="${esc(slackChannelUrl(c))}" target="_blank" rel="noopener">Abrir en Slack</a>` : ''}`;
function slackAccessHTML(all) {
  const off = all.filter(x => x.c.is_member !== true && !x.c.archived).map(x => x.c), pub = off.filter(c => !c.private), a = slackAs(), b = UI.slackJoin;
  const who = a.kind === 'user' ? `tu usuario${a.name ? ' <b>@' + esc(a.name) + '</b>' : ''}` : `el bot${a.name ? ' <b>@' + esc(a.name) + '</b>' : ' de PM Hub'}`;
  return `<section class="cr-box"><h3>Canales sin acceso${off.length ? ` (${off.length})` : ''}</h3>
    <p>${a.kind === 'user' ? 'Los canales públicos se leen aunque no estés dentro.' : pub.length ? `Hay ${pub.length} público(s) donde el bot todavía no está. Se pueden conectar todos a la vez.` : 'El bot ya está en todos los canales públicos.'} En los privados, Slack exige que ${who} esté dentro. Lo puede agregar cualquier integrante con <code>/invite</code>, sin cambiar permisos.</p>
    ${b && b.msg ? `<p class="${b.err ? 'cr-warn' : 'muted sm'}">${esc(b.msg)}</p>` : ''}
    <div class="row wrap">${pub.length && a.kind !== 'user' ? `<button class="btn pri" data-act="slackJoinAll" ${b && b.busy ? 'disabled' : ''}>Conectar los ${pub.length} públicos</button>` : ''}<button class="btn" data-act="slackTrack">Registrar un canal que no veo</button></div></section>`;
}
Object.assign(ACT, {
  slackInvite: d => { const c = (C.channels || []).find(x => String(x.id) === String(d.id)); if (c) copy(slackInviteText(c)); },
  slackTrack: d => { const c = d.id ? (C.channels || []).find(x => String(x.id) === String(d.id)) : null; statusManualModal('', c ? { id: String(c.id), name: c.name } : { id: '', name: '' }); },
  slackJoinAll: async () => {
    const list = (C.channels || []).filter(c => !c.private && !c.archived && c.is_member !== true); if (!list.length || (UI.slackJoin && UI.slackJoin.busy)) return;
    if (!confirm(`El bot entrará a ${list.length} canal(es) público(s). En cada uno sus integrantes verán el aviso en Slack. ¿Continuar?`)) return;
    const j = UI.slackJoin = { busy: true, msg: '', err: false }; let done = 0, fail = 0, waits = 0, q = list.map(c => String(c.id));
    try {
      while (q.length) {
        j.msg = `Conectando… ${done} de ${list.length}`; softRender();
        const r = await post('/slack/connect', { channels: q.slice(0, 20) }), ok = new Set(r.ok || []);
        (C.channels || []).forEach(c => { if (ok.has(String(c.id))) c.is_member = true; });
        done += ok.size; fail += (r.failed || []).length;
        const seen = new Set([...ok, ...(r.failed || []).map(x => String(x.id))]); q = q.filter(id => !seen.has(id));
        if (r.stop) throw new Error(r.stop);
        if (q.length && r.wait) { if (++waits > 20) throw new Error('Slack pidió esperar demasiadas veces. Vuelve a intentarlo en unos minutos.'); await sleep(Math.min(60, Number(r.wait) || 30) * 1000); }
        else if (!seen.size) break;
      }
      j.msg = `${done} canal(es) conectado(s).${fail ? ` ${fail} no se pudieron conectar.` : ''}`; j.err = fail > 0;
    } catch (e) { j.msg = `${done} canal(es) conectado(s). ${e.message}`; j.err = true; }
    j.busy = false; if (done) auditAdmin('Conectó el bot a canales públicos', `${done} canal(es)`); save(700, 'slack'); render();
  }
});
VIEW_ACT.add('slackInvite');
/* ---------- Tickets de Slack: mismo trato que uno de Zendesk ----------
   Slack no trae solicitante, agente, etiquetas ni formulario: aquí se escriben a mano. */
const kindOf = t => { if (!isSlackOnlyRecord(t)) return t.type; const c = String(t.slackTypeCode || ((S.slackSpaces || {})[String(t.slackId)] || {}).typeCode || (String(t.ticketCode || '').match(/^([A-Z]+)-SL-/) || [])[1] || '').toLowerCase(); return TYPES[c] ? c : 'evo'; };
const kindName = t => TYPES[kindOf(t)] || kindOf(t) || '';
const tagOf = t => tagT(kindOf(t)) + (isSlackOnlyRecord(t) ? ' ' + tagT('slack') : '');
/* Cerrado en PM Hub: la ficha se conserva para los KPIs y para poder reabrirla. */
const slackDone = t => !!(t && t.slackClosed && t.slackClosed.at && isSlackOnlyRecord(t));
function slackSettle() {
  for (const t of Object.values(S.tickets || {})) {
    if (!isSlackOnlyRecord(t)) continue;
    if (!slackDone(t)) continue;
    t.zdClosed = true; t.slackOnlyActive = false; t.readyToClose = false; UI.tabs = (UI.tabs || []).filter(x => x !== t.id);
    if (!isAdmin()) continue;
    // Si lo cerró un PM, sus actividades se guardan para los KPIs aquí, porque ese registro es de la propietaria.
    if (!(S.kpiItems || []).some(x => x.ticketId === String(t.id) && x.kind === '_ticket' && x.closed === t.closedAt)) keepKpiItems(t);
    const id = String(t.slackId || String(t.id).slice(6)), sp = (S.slackSpaces || {})[id];
    if ((S.slackNoTicket || []).map(String).includes(id)) S.slackNoTicket = S.slackNoTicket.filter(x => String(x) !== id);
    if (sp && sp.active !== false) S.slackSpaces[id] = { ...sp, active: false, updatedAt: Date.now() };
  }
}
function slackClose(t, text) {
  const at = Date.now(), from = statusOf(t);
  t.closedAt = t.closedAt || at; t.slackClosed = { at, by: meName() }; t.internal = 'Cerrado';
  t.statusHistory = (Array.isArray(t.statusHistory) ? t.statusHistory : []).concat(from !== 'Cerrado' ? [{ from, to: 'Cerrado', by: meName(), at }] : []).slice(-100);
  auditTicket(t, 'Cerró y archivó el ticket', ''); slackSettle();
  S.archive.unshift({ id: t.id, code: tRef(t), subject: t.subject, client: t.client, type: kindOf(t), closedAt: new Date(at).toISOString(), summary: text, by: meName() });
  closeRoute(t.id);
  save(300, 'ticket');
}
Object.assign(ACT, {
  slackReopen: d => {
    if (!isAdmin()) return toast('Solo la cuenta administradora puede reabrir el ticket.', 'err');
    const t = S.tickets[String(d.id)], id = t && String(t.slackId || ''), c = C.channels.find(x => String(x.id) === id);
    if (!slackDone(t)) return toast('Ese ticket ya está abierto o no se conserva su ficha.', 'err');
    if (!c || c.is_member !== true) return toast('El bot ya no está en ese canal. Conéctalo en «Canales de Slack» y vuelve a intentarlo.', 'err');
    toggleSlackNoTicket(id, true, t.client || '', t.subject || '', kindOf(t));
  }
});
const slackRO = t => !(isAdmin() || canEditModule('ticket'));
function slackField(t, k, val, ph, list = '') { return slackRO(t) ? `<div class="field ro">${esc(val || '—')}</div>` : `<input type="text" data-ch="slackSet" data-k="${k}" data-id="${esc(t.id)}" value="${esc(val || '')}" placeholder="${ph}" ${list ? `list="${list}"` : ''}>`; }
CH.slackSet = el => {
  const t = T_(el.dataset.id), k = el.dataset.k, v = String(el.value || '').trim().slice(0, 300); if (!t || !isSlackOnlyRecord(t)) return;
  const lbl = { contact: 'solicitante', lead: 'responsable', labels: 'etiquetas', hEst: 'horas estimadas', client: 'cliente' }[k]; if (!lbl) return;
  if (k === 'client') {
    if (!isAdmin()) return; if (v.length < 2) { toast('Escribe el nombre del cliente.', 'err'); return render(); }
    const name = clientOptions().find(x => cmp(x) === cmp(v)) || v, id = String(t.slackId); t.client = name;
    S.slackSpaces = S.slackSpaces || {}; S.slackSpaces[id] = { ...(S.slackSpaces[id] || {}), clients: [name], updatedAt: Date.now() };
  } else if (k === 'hEst') {
    const n = v.replace(',', '.'); if (n && !(Number(n) >= 0)) { toast('Escribe las horas con un número, por ejemplo 12.5.', 'err'); return render(); }
    t.rep = { ...repOf(t), hEst: n };
  } else if (k === 'labels') t.labels = [...new Set(v.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 20);
  else t[k] = v;
  auditTicket(t, `Cambió ${lbl}`, v || 'vacío'); save(600, 'ticket'); render();
};
function slackOnlyPropsHTML(t) {
  const channel = C.channels.find(c => String(c.id) === String(t.slackId)), members = C.slackMembers[t.id] || [], ns = nextStep(t), ro = slackRO(t), dv = deliveryOf(t), last = (t.statusHistory || []).slice(-1)[0];
  const people = [...new Set([...members.map(m => slackDisplayName(t.id, m.id, { members })), ...whoSuggestions()])].filter(Boolean);
  return `<div class="fgrid slack-only-props"><datalist id="dl_slk">${people.map(n => `<option value="${esc(n)}">`).join('')}</datalist><datalist id="dl_cli">${isAdmin() ? clientOptions().map(n => `<option value="${esc(n)}">`).join('') : ''}</datalist>
    <label class="lb">Solicitante</label>${slackField(t, 'contact', t.contact, 'Quién lo pidió', 'dl_slk')}
    <label class="lb">Responsable</label>${slackField(t, 'lead', t.lead, 'Quién lo atiende', 'dl_slk')}
    <label class="lb">Responsable técnico</label><div class="field ro">${techCell(t)}</div>
    <label class="lb">Estado general PM Hub</label>${ro ? `<div class="field ro">${esc(statusOf(t))}</div>` : `<select data-ch="internal" data-id="${esc(t.id)}"><option value="">Automático (${esc(derivedStatus(t))})</option>${ticketStatusOptions().map(s => `<option ${t.internal === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`}${sigLine(t, 'estado')}${last ? `<div class="muted sm">Último cambio: ${esc(prettyUser(last.by))} · ${esc(fmtTS(last.at))}</div>` : ''}
    <label class="lb">Tipo y nombre</label><div class="field row sp"><span>${tagOf(t)} ${esc(kindName(t))}</span>${isAdmin() ? `<button class="ibtn" data-act="slackChannelAssign" data-id="${esc(t.slackId)}" title="Editar tipo o nombre">${ic('edit', 13)}</button>` : ''}</div>
    <label class="lb">Cliente</label>${isAdmin() ? slackField(t, 'client', t.client, 'Cliente', 'dl_cli') : `<div class="field ro">${esc(t.client || '—')}</div>`}
    <label class="lb">Fecha de cierre</label>${ro ? `<div class="field ro">${esc(dv ? fmtDue(dv.date) : 'Sin fecha registrada')}</div>` : `<input type="date" data-ch="delivery" data-id="${esc(t.id)}" value="${esc(dv ? dv.date : '')}">`}
    ${ticketHoursBox(t)}
    <label class="lb">Horas estimadas</label>${slackField(t, 'hEst', repOf(t).hEst, 'Ej. 12')}
    <label class="lb">Canal de Slack</label><div class="field ro">${ic('hash', 14)} ${esc(channel?.name || t.slackName || 'Canal no disponible')}<div class="muted sm">${members.length || Number(channel?.num_members || 0)} integrante(s)</div></div>
    <label class="lb">Etiquetas</label>${slackField(t, 'labels', (t.labels || []).join(', '), 'Separadas por comas')}
    <label class="lb">Siguiente paso</label><div class="field ro">${ns ? `${esc(ns.text)}<div style="margin-top:6px">${ownP(ns.owner)} <span class="muted sm">${ns.due ? 'vence ' + fmtDue(ns.due) : ''}</span></div>` : '<span class="muted">Sin pasos pendientes</span>'}</div>
  </div>`;
}

/* ---------- Conectar mi Slack: cada persona suma los canales privados donde está ---------- */
UI.sm = null;
async function smLoad(force) { if (!hasDb() || isClient() || (UI.sm && !force)) return; try { UI.sm = await api('/slack/me'); softRender(); } catch { /* el resto de la pantalla sigue funcionando */ } }
function smHTML() {
  const m = UI.sm; if (!m || (!m.ready && !isAdmin())) return '';
  const steps = 'Configúralo una sola vez con los pasos de <b>SLACK.md</b>, sección «Conectar mi Slack».';
  const who = isAdmin() && (m.people || []).length ? `<p class="muted sm">Conectados: ${m.people.map(p => `${esc(prettyUser(p.name))}${p.err ? ' <b>(debe conectar otra vez)</b>' : ` (${p.n})`}`).join(', ')}. El número indica sus canales privados.</p>` : '';
  const btn = !m.ready ? '' : m.connected && !m.err ? `<div class="row"><button class="btn" data-act="smOff">Desconectar</button></div>` : `<div class="row"><button class="btn pri" data-act="smStart">Conectar mi Slack</button><button class="btn" data-act="smRefresh">Ya acepté</button></div>`;
  return `<section class="cr-box sm-box"><h3>Canales privados ${m.connected ? `<span class="pill ${m.err ? 'p-red' : 'p-green'}">${m.err ? 'Vuelve a conectar' : 'Slack conectado'}</span>` : ''}</h3><p>${!m.ready ? `Cada integrante puede conectar su Slack para que aparezcan los canales privados donde está. ${steps}` : isAdmin() ? 'Verás los canales privados donde estás tú y los de cada persona que conecte su cuenta.' : (m.connected ? 'Ya puedes pedir los canales privados donde estás.' : 'Conecta tu cuenta para pedir los canales privados donde estás.') + ' La administradora verá el <b>nombre y el tema</b> de esos canales, no sus mensajes. Si acepta un canal que tú pidas, el bot entrará con tu permiso.'}</p>${who}${m.link ? `<p><a class="btn pri" href="${esc(m.link)}" target="_blank" rel="noopener">Continuar en Slack</a></p>` : ''}${btn}</section>`;
}
Object.assign(ACT, {
  smStart: async (d, el) => { el.disabled = true; try { UI.sm = { ...UI.sm, link: (await post('/slack/me/start', {})).url }; } catch (e) { toast(e.message, 'err'); } render(); },
  smRefresh: async () => { await smLoad(true); if (isAdmin()) await ACT.slackRefresh({}); else await crDir(true); render(); toast(UI.sm && UI.sm.connected ? 'Slack conectado.' : 'Todavía no figura conectado. Acepta el permiso en Slack.', UI.sm && UI.sm.connected ? '' : 'err'); },
  smOff: async () => { if (!confirm('PM Hub dejará de ver los canales privados que solo conoce por tu cuenta. Los tickets ya creados se conservan. ¿Continuar?')) return; try { UI.sm = await post('/slack/me/off', {}); if (isAdmin()) await ACT.slackRefresh({}); else await crDir(true); toast('Tu Slack quedó desconectado.'); } catch (e) { toast(e.message, 'err'); } render(); }
});
['smStart', 'smRefresh', 'smOff'].forEach(x => VIEW_ACT.add(x));
Object.assign(ACT, {
  slackF: d => { UI.slackSearch.f = d.k; render(); },
  slackConnect: async (d, el) => {
    const c = C.channels.find(x => String(x.id) === String(d.id)); if (!c || !confirm(`El bot de PM Hub entrará a #${c.name}. Sus integrantes verán el aviso en Slack. ¿Continuar?`)) return;
    el.disabled = true;
    try { await post('/slack/connect', { channel: c.id }); c.is_member = true; auditAdmin('Conectó el bot a un canal', '#' + c.name); render(); toast(`Bot conectado a #${c.name}`); }
    catch (e) { el.disabled = false; toast(e.message, 'err'); }
  },
  slackBring: async (d, el) => {
    const c = C.channels.find(x => String(x.id) === String(d.id)), id = String(d.n); if (!c) return; el.disabled = true;
    try {
      const r = await api('/zd/ticket/' + id), z = r.ticket || {};
      if (r.deleted) throw new Error(`#${id} fue eliminado en Zendesk.`);
      if (['solved', 'closed'].includes(z.status)) throw new Error(`#${id} ya está cerrado en Zendesk. Puedes seguir el canal con «Activar ticket».`);
      if (!confirm(`Zendesk #${id}: «${trunc(z.subject || '', 90)}». ¿Es el ticket de #${c.name}?`)) { el.disabled = false; return; }
      const formName = (C.forms.find(f => f.id === z.ticket_form_id) || {}).name || '';
      if (S.gone) delete S.gone[id];
      S.tickets[id] = { id, steps: [], reminders: [], meetings: [], notes: '', ai: null, internal: '', converted: {}, zdSeen: '', lastSlackTs: '0', subject: z.subject || '(sin asunto)', zdStatus: z.status, formId: z.ticket_form_id, formName, type: typeOf(formName, z.subject), requesterId: z.requester_id, assigneeId: z.assignee_id, createdAt: z.created_at, updatedAt: z.updated_at, tags: z.tags || [], fields: z.custom_fields || [], client: clientFrom(z) || '', slackId: String(c.id), slackName: c.name };
      restoreKept(S.tickets[id]); await refreshTicket(id, false); auditAdmin('Agregó ticket de Zendesk', '#' + id); save(500); go('ticket', id);
    } catch (e) { el.disabled = false; toast(e.status === 404 ? `Zendesk no tiene el ticket #${id}.` : e.message, 'err'); }
  }
});
VIEW_ACT.add('slackF');

/* ---------- Pedidos de canales: el equipo pide, la cuenta administradora decide ---------- */
UI.cr = { list: [], dir: null, note: '', err: '', q: '', busy: false };
const crPending = () => UI.cr.list.filter(r => r.status === 'pending');
const crLive = id => !!id && (isSlackOnlyApproved(id) || Object.values(S.tickets || {}).some(t => !isSlackOnlyRecord(t) && String(t.slackId || '') === String(id)) || (C.channels || []).some(c => String(c.id) === String(id) && c.linkedToZendesk));
const crDate = t => new Date(t).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
async function crLoad(detail = false) {
  if (!session() || !C.identityVerified || !hasDb() || isClient() || (C.me && C.me.mustChange)) return;
  const who = meName();
  try {
    const r = await api('/slack/requests' + (detail && isAdmin() ? '?detail=1' : '')); if (who !== meName()) return;
    const old = new Map(UI.cr.list.map(x => [x.key, x])), sig = JSON.stringify(UI.cr.list);
    UI.cr.list = (r.list || []).map(x => x.member === undefined && old.has(x.key) ? { ...x, member: old.get(x.key).member } : x);
    crAlert(); if (JSON.stringify(UI.cr.list) !== sig) softRender();
  } catch (e) { if (detail) { UI.cr.err = e.message; softRender(); } }
}
/* Cada aviso sale una vez por persona y navegador. */
function crAlert() {
  const k = 'pm_cr_seen_' + meName(), seen = loadJSON(k, {}), week = Date.now() - 7 * 864e5; let n = 0;
  for (const r of UI.cr.list) {
    const id = r.key + ':' + r.status + ':' + (r.doneAt || r.at); if (seen[id]) continue;
    const txt = isAdmin() ? (r.status === 'pending' ? `${prettyUser(r.who)} pide agregar el canal #${r.name}` : '')
      : r.doneAt > week && r.status === 'accepted' ? `Aceptaron tu pedido: #${r.name}` : r.doneAt > week && r.status === 'rejected' ? `No se aceptó tu pedido de #${r.name}${r.reason ? ': ' + r.reason : ''}` : '';
    seen[id] = Date.now(); n++; if (txt) alertOnce('canal:' + id, '', 'canal', txt);
  }
  if (n) { try { localStorage.setItem(k, JSON.stringify(Object.fromEntries(Object.entries(seen).slice(-300)))); } catch { } updateBell(); }
}
async function crDir(force = false) {
  if (UI.cr.busy) return; UI.cr.busy = true; UI.cr.err = '';
  try { const r = await api('/slack/directory' + (force ? '?refresh=1' : '')); UI.cr.dir = r.channels || []; UI.cr.note = r.note || ''; } catch (e) { UI.cr.err = e.message; }
  UI.cr.busy = false; softRender();
}
function crOpen() { if (!hasDb()) return; smLoad(); crLoad(true); if (!isAdmin()) crDir(); else if (UI.cr.open === undefined) api('/slack/directory/mode').then(r => { UI.cr.open = r.open; softRender(); }).catch(() => {}); }
const crModeHTML = () => UI.cr.open === undefined ? '' : `<label class="row sm cr-mode"><input type="checkbox" data-ch="crMode" ${UI.cr.open ? 'checked' : ''}> El equipo puede encontrar por nombre los canales privados de esta lista. Para leerlos deben ser integrantes en Slack.</label>`;
CH.crMode = async el => { const on = el.checked; try { UI.cr.open = (await post('/slack/directory/mode', { open: on })).open; toast(on ? 'El equipo ya encuentra todos los canales de la lista.' : 'Cada persona solo encuentra los privados donde está.'); } catch (e) { toast(e.message, 'err'); } render(); };
VIEW_CH.add('crMode');

/* Quien pide */
function crAskView() {
  const st = UI.cr, q = norm(slackQ(st.q)), dir = st.dir || [], hay = c => norm(c.name + ' ' + c.topic + ' ' + c.id), byCh = new Map(st.list.filter(r => r.channel).map(r => [String(r.channel), r]));
  const mine = st.list.filter(r => r.status !== 'cancelled'), shown = dir.filter(c => !q || hay(c).includes(q)).length;
  const label = r => r.status === 'pending' ? ['p-inference', 'Esperando respuesta'] : r.status === 'rejected' ? ['p-red', 'No aceptado'] : crLive(r.channel) || dir.some(c => c.id === r.channel && c.active) ? ['p-green', 'Aceptado'] : ['p-inference', 'Aceptado, en preparación'];
  const card = c => {
    const r = byCh.get(String(c.id)), wait = r && r.status === 'pending', t = Object.values(S.tickets).find(x => String(x.slackId || '') === String(c.id) && canOpenTicket(x.id));
    const act = t ? `<button class="btn sm pri" data-act="${isSlackOnlyRecord(t) ? 'openSlackOnlyTicket' : 'openTicket'}" data-id="${esc(t.id)}">Abrir ticket</button>` : c.active ? `<span class="muted sm">${c.mine ? 'Aparecerá en Mis tickets al actualizar.' : 'Únete al canal en Slack para verlo en Mis tickets.'}</span>` : wait ? '' : `<button class="btn sm pri" data-act="crAsk" data-id="${esc(c.id)}">${r && r.status === 'rejected' ? 'Pedir otra vez' : 'Pedir este canal'}</button>`;
    return `<article class="slack-channel-card slack-all-channel-card" data-channel-name="${esc(hay(c))}" ${q && !hay(c).includes(q) ? 'hidden' : ''}><div class="row wrap"><span class="pill ${c.private ? 'p-cliente' : 'p-grey'}">${c.private ? 'Privado' : 'Público'}</span>${c.active ? '<span class="pill p-green">Ya está en PM Hub</span>' : wait ? '<span class="pill p-inference">Pedido enviado</span>' : ''}</div><h3>#${esc(c.name)}</h3><p class="muted sm">${esc(c.topic || '')}</p><div class="sl-acts">${act}</div></article>`;
  };
  return `<div class="page wide-page slack-search-page"><div class="section-head"><div><h1>Canales de Slack</h1><p class="lead">Busca un canal y pide que se agregue. Cuando lo acepten, aparecerá en Mis tickets.</p></div><button class="btn" data-act="crRefresh">${ic('refresh', 14)} Actualizar</button></div>
    ${!hasDb() ? '<div class="login-err">Los pedidos de canales necesitan Supabase.</div>' : ''}${st.err ? `<div class="login-err">${esc(st.err)}</div>` : ''}${st.note ? `<div class="ro-banner info">${esc(st.note)}</div>` : ''}
    ${smHTML()}${mine.length ? `<section class="cr-box"><h3>Mis pedidos</h3>${mine.slice(0, 8).map(r => { const [k, l] = label(r); return `<div class="cr-row"><div><b>#${esc(r.name)}</b> <span class="pill ${k}">${l}</span><p class="muted sm">Pedido el ${esc(crDate(r.at))}${r.reason ? ' · Motivo: ' + esc(r.reason) : ''}</p></div>${r.status === 'pending' ? `<button class="btn sm" data-act="crCancel" data-key="${esc(r.key)}">Cancelar pedido</button>` : ''}</div>`; }).join('')}</section>` : ''}
    <div class="slack-list-toolbar"><input type="search" class="sl-q" data-ch="slackAllSearch" value="${esc(st.q)}" placeholder="Buscar canal por nombre o número" aria-label="Buscar canales"><span class="muted sm" data-slack-all-count>${shown} de ${dir.length} canal(es)</span><button class="btn" data-act="crAsk">No encuentro mi canal</button></div>
    <div class="slack-channel-grid">${st.dir ? dir.slice().sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name, 'es')).map(card).join('') : ''}<div class="empty" data-slack-all-empty ${st.dir && shown ? 'hidden' : ''}>${st.dir ? 'Ningún canal coincide. Usa «No encuentro mi canal» y escribe su nombre.' : st.err ? '' : 'Cargando canales…'}</div></div></div>`;
}
/* Quien decide */
function crInboxHTML() {
  const wait = crPending(), todo = UI.cr.list.filter(r => r.status === 'accepted' && r.channel && C.channels.length && !crLive(r.channel) && r.doneAt > Date.now() - 7 * 864e5);
  if (!wait.length && !todo.length) return UI.cr.err ? `<div class="login-err">No se pudieron leer los pedidos: ${esc(UI.cr.err)}</div>` : '';
  const row = r => {
    const c = C.channels.find(x => String(x.id) === String(r.channel)), num = slackNum(r), near = r.channel ? [] : C.channels.filter(x => !x.archived), hit = near.find(x => norm(x.name) === norm(r.name)) || (num ? near.find(x => slackNum(x) === num) : null);
    const info = r.member === false ? `<p class="cr-warn">No está en ese canal. Hasta que se una en Slack, no verá el ticket.</p>` : r.member === 'unknown' ? '<p class="cr-warn">No se pudo confirmar si está en el canal. Si no está, no verá el ticket.</p>' : '';
    const pick = r.channel ? '' : near.length ? `<p class="cr-warn">Escribió el nombre a mano. Elige el canal:</p><select id="cr_${esc(r.key)}" aria-label="Canal que corresponde"><option value="">Elegir canal…</option>${near.map(x => `<option value="${esc(x.id)}" ${hit === x ? 'selected' : ''}>#${esc(x.name)}</option>`).join('')}</select>${hit ? '' : '<p class="muted sm">¿No aparece? Invita al bot en ese canal de Slack y pulsa «Actualizar canales».</p>'}` : '<p class="cr-warn">Escribió el nombre a mano. Pulsa «Actualizar canales» para elegirlo.</p>';
    return `<div class="cr-row"><div><b>${esc(prettyUser(r.who))}</b> pide <b>#${esc(r.name)}</b> ${r.channel ? `<span class="pill ${r.private ? 'p-cliente' : 'p-grey'}">${r.private ? 'Privado' : 'Público'}</span>` : ''}<p class="muted sm">${esc(crDate(r.at))}${r.note ? ' · «' + esc(r.note) + '»' : ''}</p>${info}${c && !c.is_member ? '<p class="muted sm">Al aceptar, el bot de PM Hub entrará al canal y sus integrantes verán el aviso.</p>' : ''}${pick}</div><div class="row"><button class="btn pri" data-act="crAccept" data-key="${esc(r.key)}">Aceptar</button><button class="btn" data-act="crReject" data-key="${esc(r.key)}">Rechazar</button></div></div>`;
  };
  return `<section class="cr-box"><h3>Pedidos por revisar${wait.length ? ` (${wait.length})` : ''}</h3>${wait.map(row).join('')}${todo.map(r => `<div class="cr-row"><div><b>#${esc(r.name)}</b> <span class="pill p-inference">Aceptado</span><p class="muted sm">Falta crear su ticket en PM Hub.</p></div><button class="btn pri" data-act="crFinish" data-id="${esc(r.channel)}">Crear ticket</button></div>`).join('')}</section>`;
}
const crHomeHTML = () => { const w = isAdmin() ? crPending() : []; return w.length ? `<button class="cr-home" data-act="nav" data-v="slackSearch">${ic('hash', 16)}<span><b>${w.length === 1 ? `${esc(prettyUser(w[0].who))} pide agregar #${esc(w[0].name)}` : `${w.length} pedidos de canales por revisar`}</b></span></button>` : ''; };
/* El ticket se crea con el mismo camino que «Activar ticket», así las reglas de acceso no cambian. */
async function crActivate(id) {
  let c = C.channels.find(x => String(x.id) === String(id));
  if (!c || c.is_member !== true) { const r = await api('/slack/channels?refresh=1'); C.channels = r.channels || C.channels; c = C.channels.find(x => String(x.id) === String(id)); }
  if (!c) throw new Error('El pedido quedó aceptado, pero Slack todavía no muestra el canal. Pulsa «Actualizar canales» y luego «Crear ticket».');
  if (c.is_member !== true) c.is_member = true;   // el Worker acaba de confirmar que el bot entró
  if (crLive(id)) { render(); return toast(`#${c.name} ya tenía ticket en PM Hub.`); }
  toggleSlackNoTicket(id, true); toast(`Pedido aceptado: #${c.name} ya tiene ticket.`);
}
const crSwap = r => { UI.cr.list = UI.cr.list.map(x => x.key === r.key ? { ...r, member: x.member } : x); if (!UI.cr.list.some(x => x.key === r.key)) UI.cr.list.unshift(r); };
Object.assign(ACT, {
  crRefresh: () => { crLoad(true); crDir(true); },
  crAsk: d => {
    const c = d.id && (UI.cr.dir || []).find(x => String(x.id) === String(d.id));
    openModal(`<div class="row sp"><h2>${c ? 'Pedir #' + esc(c.name) : 'Pedir un canal por su nombre'}</h2><button class="btn" data-act="closeModal">Cerrar</button></div>
      ${c ? '' : `<p class="muted sm">Slack no muestra a PM Hub los canales privados donde no está su bot ni la administradora. Escribe el nombre tal como aparece en Slack.</p><label class="lb">Nombre del canal<input type="text" id="cr_name" maxlength="80" value="${esc(UI.cr.q)}" placeholder="ticket-1234-cliente"></label>`}
      <label class="lb">¿Para qué lo necesitas? (opcional)<textarea id="cr_note" rows="3" maxlength="300"></textarea></label><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" data-act="crSend" data-id="${esc(c ? c.id : '')}">Enviar pedido</button></div>`);
  },
  crSend: async (d, el) => {
    el.disabled = true;
    try { const r = await post('/slack/requests', { channel: d.id || '', name: ($('#cr_name') || {}).value || '', note: ($('#cr_note') || {}).value || '' }); crSwap(r.request); closeModal(); render(); toast(`Pedido enviado: #${r.request.name}`); }
    catch (e) { el.disabled = false; toast(e.message, 'err'); }
  },
  crCancel: async (d, el) => { el.disabled = true; try { crSwap((await post('/slack/requests/decide', { key: d.key, action: 'cancel' })).request); render(); toast('Pedido cancelado.'); } catch (e) { el.disabled = false; toast(e.message, 'err'); crLoad(); } },
  crAccept: async (d, el) => {
    const r = UI.cr.list.find(x => x.key === d.key), pick = r && !r.channel ? (document.getElementById('cr_' + d.key) || {}).value : ''; if (!r) return;
    if (!r.channel && !pick) return toast('Elige primero a qué canal corresponde.', 'err');
    el.disabled = true; el.textContent = 'Aceptando…';
    let done = false;
    try { const x = (await post('/slack/requests/decide', { key: d.key, action: 'accept', channel: pick })).request; done = true; crSwap(x); await crActivate(x.channel); }
    catch (e) { toast(e.message, 'err'); if (done) render(); else { el.disabled = false; el.textContent = 'Aceptar'; crLoad(); } }
  },
  crFinish: async (d, el) => { el.disabled = true; try { await crActivate(d.id); } catch (e) { el.disabled = false; toast(e.message, 'err'); } },
  crReject: d => { const r = UI.cr.list.find(x => x.key === d.key); if (r) openModal(`<div class="row sp"><h2>Rechazar #${esc(r.name)}</h2><button class="btn" data-act="closeModal">Cerrar</button></div><label class="lb">Motivo (opcional, lo verá ${esc(prettyUser(r.who))})<textarea id="cr_reason" rows="3" maxlength="300"></textarea></label><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" data-act="crRejectSend" data-key="${esc(d.key)}">Rechazar pedido</button></div>`); },
  crRejectSend: async (d, el) => { el.disabled = true; try { crSwap((await post('/slack/requests/decide', { key: d.key, action: 'reject', reason: ($('#cr_reason') || {}).value || '' })).request); closeModal(); render(); toast('Pedido rechazado.'); } catch (e) { el.disabled = false; toast(e.message, 'err'); crLoad(); } }
});
['crRefresh', 'crAsk', 'crSend', 'crCancel', 'crAccept', 'crFinish', 'crReject', 'crRejectSend'].forEach(x => VIEW_ACT.add(x));

/* ---------- Editar una actividad desde cualquier tabla ----------
   Un solo lugar escribe la fecha: así Seguimiento, Gantt, Calendario y KPIs muestran siempre la misma. */
const canEditItems = () => isAdmin() || canEditModule(moduleForRoute());
function itemFind(tid, iid) {
  if (tid === 'global') { const p = (S.globalPlan || []).find(x => String(x.id) === String(iid)); return p ? { t: null, p, i: { ...p, src: 'global', who: p.who || '' } } : null; }
  const t = S.tickets[String(tid)] || (S.statusManual || []).find(x => String(x.id) === String(tid)); if (!t) return null;
  return { t, i: iid ? ticketItems(t, true).find(x => String(x.id) === String(iid)) || null : null };
}
/* Devuelve un texto de error, o vacío si guardó. */
function itemSet(tid, iid, ch) {
  const f = itemFind(tid, iid); if (!f || !f.i) return 'La actividad ya no existe. Actualiza la página.';
  const { t, i } = f, src = i.src, has = k => ch[k] !== undefined, start = has('start') ? ch.start : i.start, end = has('end') ? ch.end : i.end;
  if (has('title') && !ch.title) return 'La actividad debe tener un nombre.';
  if (start && end && end < start) { if (has('end') && has('start')) return 'La fecha de cierre no puede ser anterior al inicio.'; if (has('end')) { if (src !== 'paso' || i.start !== i.end) return 'La fecha de cierre no puede ser anterior al inicio.'; } else ch.end = start; }
  const sign = { updatedBy: meName(), updatedAt: Date.now() }, done = has('status') ? ch.status === 'Completado' : has('done') ? !!ch.done : null;
  const mark = o => { if (done !== null) Object.assign(o, { done, doneAt: done ? (ch.doneOn ? new Date(ch.doneOn + 'T12:00:00').getTime() : o.doneAt || Date.now()) : 0, doneBy: done ? meName() : '' }); };
  if (src === 'global') { const p = f.p; if (has('who') && !ch.who) return 'Escribe un responsable.'; for (const k of ['title', 'kind', 'area', 'who', 'assignedUser', 'start', 'end', 'status']) if (has(k)) p[k] = ch[k]; if (has('kind')) p.kindSet = true; mark(p); Object.assign(p, sign); auditAdmin('Editó actividad del Gantt general', p.title); return ''; }
  const all = t.ganttOverrides = t.ganttOverrides || {}, ov = { ...(all[iid] || {}) }, own = src === 'paso' || src === 'plan' ? (src === 'paso' ? t.steps : t.plan).find(x => String(x.id) === String(iid)) : null;
  if (own) {
    // Ajustes antiguos del Gantt: se pasan al dato real si siguen siendo coherentes con lo nuevo.
    if (has('start') || has('end')) for (const k of ['start', 'end']) if (!has(k) && ov[k]) { if (k === 'start' ? !ch.end || ov.start <= ch.end : !ch.start || ov.end >= ch.start) own[k === 'end' && src === 'paso' ? 'due' : k] = ov[k]; delete ov[k]; }
    const name = { title: 'text', ...(src === 'paso' ? { end: 'due' } : {}) };
    for (const k of ['title', 'area', 'who', 'assignedUser', 'start', 'end']) if (has(k)) {
      own[name[k] || k] = k === 'end' && src === 'paso' && ch.end ? dueJoin(ch.end, has('time') ? ch.time : dueSplit(own.due).time) : ch[k];
      delete ov[k];   // un ajuste antiguo del Gantt ya no tapa el dato real
    }
    if (src === 'paso' && has('end') && !has('start') && own.start && ch.end && ch.end < String(own.start).slice(0, 10)) own.start = '';
    if (src === 'plan') { if (has('kind')) { own.kind = ch.kind; own.kindSet = true; delete ov.kind; } if (has('status')) { own.status = ch.status; delete ov.status; } } else { if (has('kind')) ov.kind = ch.kind; if (has('status')) ov.status = ch.status; }
    if (done !== null) { ['done', 'doneAt', 'doneBy'].forEach(k => delete ov[k]); if (!done && src === 'paso' && ov.status === 'Completado') delete ov.status; }
    mark(own); Object.assign(own, sign);
  } else {
    const close = i.main || src === 'manual';
    if (close && (has('end') || has('start'))) { const d = has('end') ? ch.end : ch.start; t.deliveryManual = d; delete ov.start; delete ov.end; }
    else for (const k of ['start', 'end']) if (has(k)) ov[k] = ch[k];
    for (const k of ['title', 'kind', 'area', 'who', 'assignedUser', 'status']) if (has(k)) ov[k] = ch[k];
    mark(ov); Object.assign(ov, sign);
  }
  if (Object.keys(ov).length) all[iid] = ov; else delete all[iid];
  if (S.tickets[t.id]) auditTicket(t, 'Editó actividad', `${ch.title || i.title}${has('end') ? ' · vence ' + (ch.end || 'sin fecha') : ''}`);
  else S.log = (S.log || []).concat({ id: uid(), at: Date.now(), by: meName(), client: t.client || '', txt: `Editó actividad: ${ch.title || i.title}` }).slice(-200);
  return '';
}
const editBtn = (tid, iid, html, tip = 'Modificar') => canEditItems() ? `<button class="cell-edit" data-act="itemEdit" data-id="${esc(tid)}" data-iid="${esc(iid)}" title="${tip}">${html}${ic('edit', 11)}</button>` : html;
function itemModal(tid, iid) {
  const isNew = iid === 'new', isClose = iid === 'close', f = itemFind(tid, isNew || isClose ? '' : iid); if (!f || (!isNew && !isClose && !f.i)) return toast('La actividad ya no existe. Actualiza la página.', 'err');
  const { t, i } = f, head = (h, sub) => `<div class="row sp"><div><h2>${h}</h2><p class="muted sm">${esc(sub)}</p></div><button class="btn" data-act="closeModal">Cerrar</button></div>`, sub = t ? `${tRef(t)} · ${t.subject}` : `${i.client || ''} · ${i.project || ''}`;
  const save = `<div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="itemSave" data-id="${esc(tid)}" data-iid="${esc(iid)}">Guardar</button></div>`;
  const zdDate = t && zdDelivery(t), back = (id, d) => `<p class="muted sm">En Zendesk la fecha es <b>${esc(fmtDue(d))}</b>. Tu cambio vale solo en PM Hub. <button class="btn sm" data-act="itemReset" data-id="${esc(tid)}" data-iid="${esc(id)}">Usar la de Zendesk</button></p>`;
  if (isClose) { const dv = deliveryOf(t); return openModal(head('Fecha de cierre', sub) + `<label class="lb">Fecha comprometida de entrega<input type="date" id="it_end" value="${esc(dv ? dv.date : '')}"></label>${t.deliveryManual && zdDate ? back('close', zdDate.date) : zdDate ? '<p class="muted sm">Esta fecha viene de Zendesk. Si la cambias aquí, el cambio vale solo en PM Hub; para corregir el origen, edítala en Zendesk.</p>' : '<p class="muted sm">Se guarda en PM Hub, no en Zendesk.</p>'}${save}`); }
  const x = i || { title: '', kind: 'tarea', area: '', who: '', start: '', end: '', src: 'paso' }, own = x.src === 'paso' && i ? (t.steps || []).find(s => String(s.id) === String(iid)) : null, raw = x.src === 'zendesk' ? zdItems(t).find(z => z.id === iid) : null, moved = raw && (raw.start !== x.start || raw.end !== x.end), st = x.status || (x.done ? 'Completado' : '');
  openModal(head(isNew ? 'Agregar siguiente paso' : 'Modificar actividad', sub) + `<label class="lb">¿Qué hay que hacer?<input type="text" id="it_title" value="${esc(x.title)}"></label>
    <div class="create-user-grid"><label class="lb">Encargado<input type="text" id="it_who" list="dl_who" value="${esc(x.who === 'Por asignar' ? '' : x.who)}" placeholder="Nombre, tenga o no cuenta"></label><label class="lb">Área<select id="it_area">${areaOpts(x.area || '')}</select></label></div>
    <div class="create-user-grid"><label class="lb">Inicio<input type="date" id="it_start" value="${esc(own && !own.start ? '' : x.start)}"></label><label class="lb">Vence<input type="date" id="it_end" value="${esc(x.end)}"></label></div>
    <div class="create-user-grid">${x.src === 'paso' ? `<label class="lb">Hora (opcional)<input type="time" id="it_time" value="${esc(own ? dueSplit(own.due).time : '')}"></label>` : ''}${isNew ? `<label class="lb">Le toca a<select id="it_owner"><option value="inference">Inference</option><option value="cliente">Cliente</option></select></label>` : `<label class="lb">Tipo<select id="it_kind">${[['tarea', 'Tarea'], ['hito', 'Hito'], ['entregable', 'Entregable']].map(([v, l]) => `<option value="${v}" ${x.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="lb">Estado<select id="it_status"><option value="">Según sus fechas</option>${['Por iniciar', 'En curso', 'Esperando cliente', 'En espera', 'Bloqueado', 'En revisión', 'Completado'].map(v => `<option ${st === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`}</div>
    ${isNew ? '' : `<label class="lb">Fecha real de término<input type="date" id="it_done" max="${esc(isoDay(new Date()))}" value="${esc(x.doneAt && (x.done || x.status === 'Completado') ? isoDay(new Date(x.doneAt)) : '')}"><small class="muted">Al ponerla, la actividad queda como completada. Con ella se mide si terminó en plazo.</small></label>`}
    ${moved ? back(iid, raw.end) : x.main && t.deliveryManual && zdDate ? back('close', zdDate.date) : raw ? '<p class="muted sm">Esta fecha viene de Zendesk. Si la cambias aquí, el cambio vale solo en PM Hub; para corregir el origen, edítala en Zendesk.</p>' : ''}${save}${whoDatalist()}`);
}
function itemSave(d) {
  const v = id => String(($('#' + id) || {}).value || '').trim(), t = S.tickets[String(d.id)];
  if (d.iid === 'close') { t.deliveryManual = v('it_end'); const z = zdDelivery(t); if (z && z.date === t.deliveryManual) t.deliveryManual = ''; auditTicket(t, 'Actualizó fecha de cierre', v('it_end') || 'Sin fecha'); }
  else if (d.iid === 'new') {
    if (!v('it_title')) return toast('Escribe qué hay que hacer.', 'err'); if (v('it_start') && v('it_end') && v('it_end') < v('it_start')) return toast('La fecha de cierre no puede ser anterior al inicio.', 'err');
    t.steps = t.steps || []; t.steps.push({ id: uid(), type: 'siguiente', text: v('it_title'), owner: v('it_owner'), due: v('it_end') ? dueJoin(v('it_end'), v('it_time')) : '', start: v('it_start'), area: v('it_area'), who: v('it_who') || (v('it_owner') === 'cliente' ? contactName(t) : agentName(t)) || '', done: false, src: 'manual', by: meName() }); auditTicket(t, 'Agregó siguiente paso', v('it_title'));
  } else {
    const f = itemFind(d.id, d.iid), i = f && f.i, own = i && i.src === 'paso' && f.t.steps.find(s => String(s.id) === String(d.iid)), ch = {}; if (!i) return toast('La actividad ya no existe.', 'err');
    // Solo se escribe lo que cambió: lo demás puede haberlo editado otra persona mientras tanto.
    const was = { title: i.title, who: i.who === 'Por asignar' ? '' : i.who, area: i.area || '', start: own && !own.start ? '' : i.start, end: i.end, kind: i.kind, status: i.status || (i.done ? 'Completado' : '') };
    for (const k of Object.keys(was)) { const n = v('it_' + k); if (n !== String(was[k] || '')) ch[k] = n; }
    if (own && v('it_time') !== dueSplit(own.due).time) { ch.time = v('it_time'); ch.end = v('it_end'); }
    if (ch.start !== undefined && ch.end === undefined && ch.start && i.end && i.end < ch.start) return toast('La fecha de cierre no puede ser anterior al inicio.', 'err');
    const doneOn = v('it_done'), hadDone = i.doneAt && was.status === 'Completado' ? isoDay(new Date(i.doneAt)) : '';
    if (doneOn && doneOn !== hadDone) { if (doneOn > isoDay(new Date())) return toast('La fecha real de término no puede ser futura.', 'err'); ch.doneOn = doneOn; ch.status = 'Completado'; }
    if (Object.keys(ch).length) { const err = itemSet(d.id, d.iid, ch); if (err) return toast(err, 'err'); }
  }
  save(400); closeModal(); render(); toast('Cambio guardado.');
}
Object.assign(ACT, {
  kpiDefaults: () => { if (!isAdmin()) return; const add = defaultKpiCatalog().filter(k => !isHitoMetric(k.metric) && !(S.kpiCatalog || []).some(x => x.id === k.id)); S.kpiCatalog = (S.kpiCatalog || []).concat(add); auditAdmin('Recuperó indicadores predeterminados', add.length + ' indicadores'); save(400); render(); toast(`${add.length} indicadores recuperados.`); },
  itemEdit: d => itemModal(d.id, d.iid), itemSave,
  itemReset: d => { const t = S.tickets[String(d.id)]; if (!t) return; if (d.iid === 'close') t.deliveryManual = ''; const ov = (t.ganttOverrides || {})[d.iid]; if (ov) { delete ov.start; delete ov.end; } auditTicket(t, 'Volvió a la fecha de Zendesk', ''); save(400); closeModal(); render(); toast('Se usa la fecha de Zendesk.'); }
});

/* ---------- Personas del Gantt: con cuenta y sin cuenta ---------- */
const ganttWho = x => { const w = String(x.who || '').trim(); if (w && norm(w) !== 'por asignar') return w; const t = S.tickets[String(x.recordId || '')], s = x.src === 'paso' && t && (t.steps || []).find(z => String(z.id) === String(x.id)); return t && !(s && s.owner === 'cliente') ? agentName(t) || '' : ''; };
function ganttOutside(users) {
  const m = new Map();
  for (const x of globalGanttItems()) for (const n of ganttWho(x).split(/\s*[,;/]\s*|\s+y\s+/).map(z => z.trim())) {
    if (!n || /^(cliente|inference|por asignar)$/i.test(n)) continue; const k = cmp(n), e = m.get(k); if (e) e.n++; else m.set(k, { name: n, n: 1 });
  }
  return [...m.values()].filter(e => !users.some(u => ganttAssignedTo({ who: e.name }, u.user))).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/* ---------- arranque ---------- */
(async function init() {
  // Primero se consulta /me. El menú y las funciones administrativas no confían en el owner guardado en el navegador.
  if (configured() && session()) {
    const verified = await loadMe({ defer: true });
    if (!verified && session() && UI.meStatus !== 401) {   // caída temporal: la sesión y lo pendiente se conservan
      $('#app').innerHTML = `<div class="login-wrap"><div class="login card"><h1>Sin conexión con el servidor</h1><p class="muted">Tus datos siguen guardados. Espera un momento y vuelve a intentarlo.</p><button class="btn pri" data-act="reload">Reintentar</button></div></div>`; return;
    }
    if (!verified) { logout('No se pudo verificar tu cuenta con el servidor. Inicia sesión nuevamente.'); return; }
  }
  // Nunca mostrar una caché administrativa anterior a una cuenta colaboradora.
  if (session() && C.identityVerified && !isAdmin()) {
    blankShared();   // también borra la base de comparación: si no, lo vacío parecería un borrado mío
    C.comments = {}; C.slack = {}; C.slackMembers = {}; C.slackUsers = {}; C.slackDirectory = []; C.slackDirectoryErr = ''; C.allowedTicketIds = null; C.zendeskTicketIds = null; C.allowedSlackChannelIds = null; C.channels = []; UI.slackView.selected = ''; UI.slackView.detail = null; UI.slackView.loading = false; UI.slackView.tab = 'channels'; C.workspaceUrl = ''; C.teamId = ''; UI.tabs = []; UI.tab = {}; UI.ticketAcl = {}; UI.dailyText = ''; UI.extra = {}; UI.techRes = {};
  }
  // Sin cambios pendientes, el servidor manda: lo local se toma como «sin tocar».
  if (session() && isAdmin() && !isPending()) { SH.base = { rev: 0, data: extractShared() }; SH.rev = 0; }
  if (C.me && C.me.mustChange) { render(); return; }
  const nav = session() && C.identityVerified ? navRestore() : null; UI.navReady = true;
  if (nav && ['settings', 'team', 'teamActivity', 'teamAudit'].includes(UI.route.v) && adminMode()) loadUsers();
  if (nav && UI.route.v === 'slackSearch') crOpen();
  if (session() && C.identityVerified && !canViewModule(moduleForRoute()) && !(UI.route.v === 'ticket' && nav)) {
    const first = PM_MODULES.find(x => canViewModule(x.id));
    UI.route = first ? { v: routeForModule(first.id), id: 'all' } : { v: 'myTickets', id: 'all' };
  }
  if (session() && C.identityVerified && !isAdmin() && UI.route.v === 'myTickets') UI.myTickets.loading = true;
  render(); startTimers();
  if (configured() && session()) {
    await loadHealth();
    loadAiModels(true);
    startTimers();
    if (canSyncShared() && isAdmin()) await syncShared();
    try { await syncAll(true, true); } finally { await navResume(nav); }
  }
  tick();
})();
