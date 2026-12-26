import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
// PostgreSQL is required when DATABASE_URL is configured. Keep the local JSON
// development mode runnable even before dependencies are installed.
let Pool = null;
try { const pg = await import('pg'); Pool = pg.default?.Pool || pg.Pool || null; }
catch (error) { if (process.env.DATABASE_URL) throw new Error(`PostgreSQL driver is required when DATABASE_URL is set: ${error.message}`); console.warn('PostgreSQL driver is unavailable; using local JSON storage.'); }

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const APP_VERSION = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8')).version;
try { const envText = await fs.readFile(path.join(ROOT, '.env'), 'utf8'); for (const line of envText.split(/\r?\n/)) { const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/); if (m && !m[1].startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['\"])(.*)\1$/, '$2'); } } catch (e) { if (e.code !== 'ENOENT') throw e; }
const DATA = path.join(ROOT, 'data');
if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
  console.error('Startup blocked: DATABASE_URL is required in production.');
  process.exit(1);
}
if (process.env.DATABASE_URL && !Pool) throw new Error('PostgreSQL driver is required when DATABASE_URL is set. Run npm install.');
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined, max: Number(process.env.PG_POOL_MAX || 5), connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000 }) : null;
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const SECURE_COOKIE = process.env.NODE_ENV === 'production';
const SESSION_TTL = 1000 * 60 * 60 * 24 * 7;
const MAX_BODY = 64 * 1024;
const sessions = new Map();
const attempts = new Map();
const pendingRegistrations = new Set();
const googleOAuthStates = new Map();
// Server-authoritative quiz attempts. In-memory for this MVP; active rounds reset on restart.
const secureRounds = new Map();
// Friend rooms are server-authoritative and intentionally single-process for this MVP.
const friendRooms = new Map();
// Private knockout tournaments (4 or 8 players), server-authoritative for each match.
const tournaments = new Map();

await fs.mkdir(DATA, { recursive: true });
async function readJson(name, fallback) {
  try { return JSON.parse(await fs.readFile(path.join(DATA, name), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
// Resolve the question bank from the canonical data folder, with a root-level
// fallback for deployments that flattened the archive during upload.
async function readQuestionBank() {
  const candidates = [path.join(DATA, 'questions.json'), path.join(ROOT, 'questions.json')];
  for (const file of candidates) {
    try {
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
      if (Array.isArray(parsed) && parsed.length) return parsed;
      console.warn(`Question bank at ${file} is empty or not an array; trying fallback.`);
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(`Could not parse question bank ${file}:`, e.message);
    }
  }
  console.error('No usable question bank found. Expected data/questions.json or questions.json.');
  return [];
}
const isValidQuizQuestion = q => !!(q && q.id && typeof q.question === 'string' && q.question.trim() && Array.isArray(q.options) && q.options.length === 4 && q.options.every(x => typeof x === 'string' && x.trim()) && new Set(q.options).size === 4 && Number.isInteger(Number(q.answer)) && Number(q.answer) >= 0 && Number(q.answer) < 4);
const writeQueues = new Map();
let dbState = null;
if (pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS fqp_state (id SMALLINT PRIMARY KEY CHECK (id = 1), payload JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const result = await pool.query('SELECT payload FROM fqp_state WHERE id=1');
  dbState = result.rows[0]?.payload || null;
  if (!dbState) {
    dbState = { users: await readJson('users.json', []), questions: await readJson('questions.json', []), progress: await readJson('progress.json', {}), secureResults: await readJson('secure-results.json', []), economy: await readJson('economy.json', {}), payments: await readJson('payments.json', {orders:{},events:[],processedTransactions:{}}), questionReports: await readJson('question-reports.json', []) };
    await pool.query('INSERT INTO fqp_state(id,payload) VALUES(1,$1::jsonb) ON CONFLICT(id) DO NOTHING',[JSON.stringify(dbState)]);
  }
  console.log('PostgreSQL storage enabled.');
} else console.warn('DATABASE_URL is not set: using local JSON storage (development only).');
async function persistState() {
  if (!pool) return;
  // One serialized write lane prevents simultaneous API requests from persisting stale snapshots.
  dbState = { users, questions, progress, secureResults, economy, payments: paymentStore, questionReports };
  await pool.query('INSERT INTO fqp_state(id,payload,updated_at) VALUES(1,$1::jsonb,NOW()) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()', [JSON.stringify(dbState)]);
}
async function writeJson(name, value) {
  const queueKey = pool ? '__postgres_state__' : name;
  const previous = writeQueues.get(queueKey) || Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    if (pool) { await persistState(); return; }
    const target = path.join(DATA, name), tmp = `${target}.${process.pid}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
    await fs.rename(tmp, target);
  });
  writeQueues.set(queueKey, next);
  try { await next; } finally { if (writeQueues.get(queueKey) === next) writeQueues.delete(queueKey); }
}
// Normalize persisted state from older/partial deployments before any route uses it.
// A malformed JSONB field must never turn wallet/mission reads into a generic HTTP 500.
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const usersRaw = dbState?.users ?? await readJson('users.json', []);
// Always merge the bundled seed bank with persisted/admin questions. Older deployments
// may contain an empty, malformed, or stale JSONB question field.
const bundledQuestionsRaw = await readQuestionBank();
const persistedQuestionsRaw = Array.isArray(dbState?.questions) ? dbState.questions : [];
const questionsById = new Map();
for (const q of (Array.isArray(bundledQuestionsRaw) ? bundledQuestionsRaw : [])) if (q && q.id) questionsById.set(String(q.id), q);
for (const q of persistedQuestionsRaw) if (q && q.id) questionsById.set(String(q.id), q);
const questionsRaw = [...questionsById.values()];
const progressRaw = dbState?.progress ?? await readJson('progress.json', {});
const secureResultsRaw = dbState?.secureResults ?? await readJson('secure-results.json', []);
const economyRaw = dbState?.economy ?? await readJson('economy.json', {});
const users = Array.isArray(usersRaw) ? usersRaw : [];
const questions = Array.isArray(questionsRaw) ? questionsRaw : [];
const progress = isRecord(progressRaw) ? progressRaw : {};
const secureResults = Array.isArray(secureResultsRaw) ? secureResultsRaw : [];
const economy = isRecord(economyRaw) ? economyRaw : {};
const paymentStore = dbState?.payments && typeof dbState.payments === 'object' ? dbState.payments : await readJson('payments.json', {orders:{},events:[],processedTransactions:{}});
paymentStore.orders ||= {}; paymentStore.events ||= []; paymentStore.processedTransactions ||= {};
const questionReportsRaw = dbState?.questionReports ?? await readJson('question-reports.json', []);
const questionReports = Array.isArray(questionReportsRaw) ? questionReportsRaw : [];
let paymentWebhookQueue = Promise.resolve();
const PAYMOB_BASE=(process.env.PAYMOB_BASE_URL||'https://accept.paymob.com').replace(/\/$/,'');
const PAID_PLANS={starter:{monthly:39,annual:399,rank:1},pro:{monthly:79,annual:799,rank:2},elite:{monthly:149,annual:1499,rank:3},family:{monthly:229,annual:2299,rank:4}};
async function savePaymentStore(){ if(pool){ dbState={users,questions,progress,secureResults,economy,payments:paymentStore,questionReports}; await pool.query('INSERT INTO fqp_state(id,payload,updated_at) VALUES(1,$1::jsonb,NOW()) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()',[JSON.stringify(dbState)]); return; } const f=path.join(DATA,'payments.json'),tmp=f+'.'+crypto.randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(paymentStore,null,2),{mode:0o600});await fs.rename(tmp,f); }
async function savePurchaseState(){ if(pool){ dbState={users,questions,progress,secureResults,economy,payments:paymentStore,questionReports}; await pool.query('INSERT INTO fqp_state(id,payload,updated_at) VALUES(1,$1::jsonb,NOW()) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()',[JSON.stringify(dbState)]); return; } const writes=[['economy.json',economy],['payments.json',paymentStore]]; for(const [name,value] of writes){const f=path.join(DATA,name),tmp=f+'.'+crypto.randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(value,null,2),{mode:0o600});await fs.rename(tmp,f);} }
function validPaymobHmac(obj,received){
 const vals=[obj.amount_cents,obj.created_at,obj.currency,obj.error_occured,obj.has_parent_transaction,obj.id,obj.integration_id,obj.is_3d_secure,obj.is_auth,obj.is_capture,obj.is_refunded,obj.is_standalone_payment,obj.is_voided,obj.order?.id,obj.owner,obj.pending,obj.source_data?.pan,obj.source_data?.sub_type,obj.source_data?.type,obj.success];
 if(!process.env.PAYMOB_HMAC_SECRET||!received||vals.some(v=>v===undefined))return false;
 const expected=crypto.createHmac('sha512',process.env.PAYMOB_HMAC_SECRET).update(vals.map(String).join('')).digest('hex');
 const a=Buffer.from(expected,'hex'),b=Buffer.from(String(received),'hex');return a.length===b.length&&crypto.timingSafeEqual(a,b);
}
let economyQueue = Promise.resolve();
const utcDay = () => new Date().toISOString().slice(0,10);
function economyAccount(userId) {
  // Repair accounts created by older builds or partially-written economy records.
  const raw = economy[userId] && typeof economy[userId] === 'object' && !Array.isArray(economy[userId]) ? economy[userId] : {};
  const numberOrZero = value => Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : 0;
  const repaired = {
    ...raw,
    coins: numberOrZero(raw.coins),
    hints: numberOrZero(raw.hints),
    streak: numberOrZero(raw.streak),
    lastVisit: typeof raw.lastVisit === 'string' ? raw.lastVisit : '',
    dailyClaim: typeof raw.dailyClaim === 'string' ? raw.dailyClaim : '',
    missionClaims: raw.missionClaims && typeof raw.missionClaims === 'object' && !Array.isArray(raw.missionClaims) ? Object.fromEntries(Object.entries(raw.missionClaims).map(([day, ids]) => [day, Array.isArray(ids) ? ids.filter(x => typeof x === 'string') : []])) : {}
  };
  economy[userId] = repaired;
  return repaired;
}
async function saveEconomy() {
  const previous = economyQueue;
  let release; economyQueue = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    if (pool) { dbState = { users, questions, progress, secureResults, economy, payments: paymentStore, questionReports }; await pool.query('INSERT INTO fqp_state(id,payload,updated_at) VALUES(1,$1::jsonb,NOW()) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()', [JSON.stringify(dbState)]); }
    else { const target=path.join(DATA,'economy.json'), tmp=`${target}.${process.pid}.${crypto.randomUUID()}.tmp`; await fs.writeFile(tmp,JSON.stringify(economy,null,2),{mode:0o600}); await fs.rename(tmp,target); }
  } finally { release(); }
}
function dailyMetrics(userId, day=utcDay()) { const rows=(Array.isArray(secureResults)?secureResults:[]).filter(r=>r && typeof r==='object' && r.userId===userId && typeof r.finishedAt==='string' && r.finishedAt.slice(0,10)===day); return { rounds:rows.length, correct:rows.reduce((n,r)=>n+(Number.isFinite(Number(r.correct))?Math.max(0,Number(r.correct)):0),0), points:rows.reduce((n,r)=>n+(Number.isFinite(Number(r.points))?Math.max(0,Number(r.points)):0),0) }; }

const clean = (s, max = 80) => String(s ?? '').trim().slice(0, max);
const emailNorm = s => clean(s, 254).toLowerCase();
const validEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const hashPassword = (password, salt = crypto.randomBytes(16).toString('hex')) => new Promise((resolve, reject) => {
  crypto.scrypt(password, salt, 64, (err, key) => err ? reject(err) : resolve({ salt, hash: key.toString('hex') }));
});
const verifyPassword = async (password, record) => {
  if (typeof password !== 'string' || password.length > 128 || !record || typeof record.salt !== 'string' || typeof record.hash !== 'string' || !/^[a-f0-9]{128}$/i.test(record.hash)) return false;
  try {
    const result = await hashPassword(password, record.salt);
    const actual = Buffer.from(result.hash, 'hex'), expected = Buffer.from(record.hash, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch { return false; }
};
function json(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', ...headers });
  res.end(JSON.stringify(data));
}
function cookie(res, token) {
  const parts = [`fqp_session=${token}`, 'HttpOnly', 'SameSite=Lax', 'Path=/', `Max-Age=${Math.floor(SESSION_TTL/1000)}`];
  if (SECURE_COOKIE) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}
function clearCookie(res) { res.setHeader('Set-Cookie', 'fqp_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' + (SECURE_COOKIE ? '; Secure' : '')); }
function googleRedirectUri() {
  const configured = process.env.GOOGLE_REDIRECT_URI;
  if (configured) return configured;
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  return base ? `${base}/api/auth/google/callback` : '';
}
function safeAppUrl() {
  try { const u = new URL(process.env.APP_URL || ''); return u.protocol === 'https:' ? u.origin : ''; } catch { return ''; }
}
function sessionUser(req) {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('fqp_session='))?.slice(12);
  const item = token && sessions.get(token);
  if (!item || item.expires < Date.now()) { if (token) sessions.delete(token); return null; }
  item.expires = Date.now() + SESSION_TTL;
  return users.find(u => u.id === item.userId) || null;
}
async function body(req) {
  let raw = '', size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw Object.assign(new Error('حجم الطلب كبير'), { status: 413 }); raw += chunk; }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('بيانات JSON غير صالحة'), { status: 400 }); }
}
function rateLimit(req, key, limit = 12, windowMs = 10 * 60 * 1000) {
  const ip = req.socket.remoteAddress || 'unknown', id = `${ip}:${key}`, now = Date.now();
  const entry = attempts.get(id);
  if (!entry || entry.until < now) { attempts.set(id, { count: 1, until: now + windowMs }); return true; }
  entry.count++; return entry.count <= limit;
}
function requireAuth(user, res) { if (!user) { json(res, 401, { error: 'سجّل الدخول أولاً' }); return false; } return true; }
function requireAdmin(user, res) { if (!requireAuth(user, res)) return false; if (user.role !== 'admin') { json(res, 403, { error: 'هذه الصفحة للإدارة فقط' }); return false; } return true; }

// Optional first administrator: set ADMIN_EMAIL and ADMIN_PASSWORD before first start.
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD && !users.some(u => u.role === 'admin')) {
  const email = emailNorm(process.env.ADMIN_EMAIL), password = process.env.ADMIN_PASSWORD;
  if (validEmail(email) && password.length >= 12) {
    const cred = await hashPassword(password);
    users.push({ id: crypto.randomUUID(), email, name: 'Owner', role: 'admin', ...cred, createdAt: new Date().toISOString() });
    await writeJson('users.json', users);
    console.log(`Initial admin created: ${email}`);
  } else console.warn('ADMIN_EMAIL/ADMIN_PASSWORD غير صالحين؛ كلمة المرور يجب أن تكون 12 حرفاً على الأقل.');
}

function roomPublic(room, userId) {
  const q = room.status === 'playing' ? room.questions[room.index] : null;
  return { code: room.code, status: room.status, host: room.players.find(p => p.userId === room.hostId)?.name || '', isHost: room.hostId === userId, players: room.players.map(p => ({ name: p.name, score: p.score, correct: p.correct, answeredCurrent: !!(q && p.answers.some(a => a.questionId === q.id)) })), questionNumber: room.status === 'playing' ? room.index + 1 : 0, total: room.questions.length, question: q ? { id: q.id, question: q.question, options: q.options, category: q.category, difficulty: q.difficulty } : null, myAnswered: !!(q && room.players.find(p => p.userId === userId)?.answers.some(a => a.questionId === q.id)), results: room.status === 'finished' ? [...room.players].sort((a,b) => b.score-a.score || b.correct-a.correct).map((p,i) => ({ rank:i+1, name:p.name, score:p.score, correct:p.correct })) : [] };
}


function tournamentPublic(t,userId){
  const round=t.rounds[t.roundIndex]||[];const match=round.find(m=>m.players.includes(userId));const slot=match?match.players.indexOf(userId):-1;const q=match?.status==='playing'?match.questions[match.index]:null;
  return {code:t.code,size:t.size,status:t.status,isHost:t.hostId===userId,players:t.players.map(p=>({name:p.name})),roundNumber:t.roundIndex+1,totalRounds:Math.log2(t.size),champion:t.champion,match:match?{status:match.status,opponent:match.names[1-slot],myScore:match.scores[slot],opponentScore:match.scores[1-slot],myCorrect:match.correct[slot],opponentCorrect:match.correct[1-slot],questionNumber:match.index+1,total:match.questions.length,myAnswered:!!q&&match.answers[slot].some(a=>a.questionId===q.id),question:q?{id:q.id,question:q.question,options:q.options,category:q.category,difficulty:q.difficulty}:null,winner:match.status==='finished'?match.names[match.players.indexOf(match.winnerId)]:null}:null,bracket:t.rounds.map((r,i)=>({round:i+1,matches:r.map(m=>({names:m.names,status:m.status,scores:m.scores,winner:m.status==='finished'?m.names[m.players.indexOf(m.winnerId)]:null}))}))};
}

const server = http.createServer(async (req, res) => {
  try {
    // Bound in-memory state: expired sessions, rate-limit buckets and abandoned rounds are discarded.
    const now = Date.now();
    for (const [key, value] of sessions) if (value.expires < now) sessions.delete(key);
    for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
    for (const [key, value] of googleOAuthStates) if (value.expires < now) googleOAuthStates.delete(key);
    for (const [key, value] of secureRounds) if (now - (value.lastActivityAt || value.startedAt) > 15 * 60 * 1000) secureRounds.delete(key);
    for (const [key, value] of friendRooms) if (now - value.lastActivityAt > 60 * 60 * 1000 || (value.status === 'finished' && now - value.finishedAt > 10 * 60 * 1000)) friendRooms.delete(key);
    for (const [key, value] of tournaments) if (now - value.lastActivityAt > 24 * 60 * 60 * 1000 || (value.status === 'finished' && now - value.finishedAt > 24 * 60 * 60 * 1000)) tournaments.delete(key);
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const route = url.pathname;
    const user = sessionUser(req);
    // Reject cross-site state-changing browser requests (CSRF protection).
    if (['POST','PUT','PATCH','DELETE'].includes(req.method) && route !== '/api/paymob/webhook') {
      const origin = req.headers.origin;
      if (origin) { try { if (new URL(origin).host !== req.headers.host) return json(res, 403, { error: 'مصدر الطلب غير مسموح' }); } catch { return json(res, 403, { error: 'مصدر الطلب غير صالح' }); } }
      if (!origin && req.headers['sec-fetch-site'] === 'cross-site') return json(res, 403, { error: 'تم رفض طلب عابر للمواقع' });
    }
    if (req.method === 'GET' && route === '/api/auth/google') {
      const clientId = process.env.GOOGLE_CLIENT_ID, redirectUri = googleRedirectUri();
      if (!clientId || !process.env.GOOGLE_CLIENT_SECRET || !redirectUri || !safeAppUrl()) return json(res, 503, { error: 'تسجيل Google غير مُعد بعد. أضف GOOGLE_CLIENT_ID وGOOGLE_CLIENT_SECRET وGOOGLE_REDIRECT_URI وAPP_URL إلى إعدادات الخادم.' });
      const state = crypto.randomBytes(32).toString('hex');
      const verifier = crypto.randomBytes(48).toString('base64url');
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      googleOAuthStates.set(state, { verifier, expires: Date.now() + 10 * 60 * 1000 });
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email profile', state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' }).toString();
      res.writeHead(302, { Location: auth.toString(), 'Cache-Control': 'no-store' }); return res.end();
    }
    if (req.method === 'GET' && route === '/api/auth/google/callback') {
      const app = safeAppUrl();
      const fail = (reason) => { const target = new URL('/', app || 'https://example.invalid'); target.searchParams.set('google_auth', 'error'); target.searchParams.set('reason', reason); res.writeHead(302, { Location: target.toString(), 'Cache-Control': 'no-store' }); res.end(); };
      if (!app) return json(res, 503, { error: 'APP_URL غير مضبوط على عنوان HTTPS الصحيح.' });
      if (url.searchParams.has('error')) return fail('تم إلغاء تسجيل الدخول بجوجل.');
      const state = url.searchParams.get('state'), code = url.searchParams.get('code'), pending = state && googleOAuthStates.get(state);
      if (!pending || pending.expires < Date.now() || !code) return fail('انتهت جلسة تسجيل الدخول. حاول مرة أخرى.');
      googleOAuthStates.delete(state);
      const redirectUri = googleRedirectUri();
      try {
        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: pending.verifier }), signal: AbortSignal.timeout(12000) });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.access_token) throw new Error('تعذر تأكيد بيانات Google.');
        const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokenData.access_token}` }, signal: AbortSignal.timeout(12000) });
        const profile = await profileResponse.json();
        if (!profileResponse.ok || !profile.sub || !validEmail(emailNorm(profile.email)) || profile.email_verified !== true) throw new Error('تعذر التحقق من البريد الإلكتروني في Google.');
        const email = emailNorm(profile.email), googleId = String(profile.sub);
        let account = users.find(u => u.providers?.google?.sub === googleId);
        if (!account) {
          account = users.find(u => u.email === email);
          if (account) {
            account.providers ||= {};
            if (account.providers.google && account.providers.google.sub !== googleId) throw new Error('هذا البريد مرتبط مسبقاً بحساب Google مختلف.');
            account.providers.google = { sub: googleId, linkedAt: new Date().toISOString() };
          } else {
            account = { id: crypto.randomUUID(), email, name: clean(profile.name || email.split('@')[0], 40) || 'لاعب', role: 'user', providers: { google: { sub: googleId, linkedAt: new Date().toISOString() } }, createdAt: new Date().toISOString() };
            users.push(account);
          }
          await writeJson('users.json', users);
        }
        const sessionToken = crypto.randomBytes(32).toString('hex');
        sessions.set(sessionToken, { userId: account.id, expires: Date.now() + SESSION_TTL });
        cookie(res, sessionToken);
        const target = new URL('/', app); target.searchParams.set('google_auth', 'success');
        res.writeHead(302, { Location: target.toString(), 'Cache-Control': 'no-store' }); return res.end();
      } catch (error) { console.error('Google OAuth callback failed:', error.message); return fail(error.message || 'فشل تسجيل الدخول بجوجل.'); }
    }
    if (req.method === 'GET' && route === '/api/health') {
      let database = pool ? 'connected' : 'local-json';
      if (pool) { try { await pool.query('SELECT 1'); } catch { database = 'unavailable'; return json(res, 503, { ok: false, service: 'Football Quiz Pro API', version: APP_VERSION, storage: 'postgresql', database }); } }
      return json(res, 200, { ok: true, service: 'Football Quiz Pro API', version: APP_VERSION, storage: pool ? 'postgresql' : 'local-json', database, node: process.versions.node, uptimeSeconds: Math.floor(process.uptime()) });
    }
    // Server-authoritative wallet, daily login reward and missions. Only verified rounds count.
    if (req.method === 'GET' && route === '/api/economy/state') {
      if (!requireAuth(user,res)) return;
      const day=utcDay(), a=economyAccount(user.id), m=dailyMetrics(user.id,day);
      const missions=[{id:'play5',title:'العب 5 جولات',target:5,value:m.rounds,reward:15},{id:'correct10',title:'حقق 10 إجابات صحيحة',target:10,value:m.correct,reward:20},{id:'score100',title:'اجمع 100 نقطة',target:100,value:m.points,reward:25}].map(x=>({...x,completed:x.value>=x.target,claimed:a.missionClaims[day]?.includes(x.id)||false}));
      return json(res,200,{wallet:{coins:a.coins,hints:a.hints,streak:a.streak},daily:{day,claimed:a.dailyClaim===day,reward:20+Math.min(30,Math.max(0,a.streak-1)*5)},missions,metrics:m,storage:pool?'postgresql':'local-json'});
    }
    if (req.method === 'POST' && route === '/api/economy/daily-claim') {
      if (!requireAuth(user,res)) return;
      if (!rateLimit(req,'economy-daily',10,60*60*1000)) return json(res,429,{error:'محاولات كثيرة، حاول لاحقاً'});
      const a=economyAccount(user.id), day=utcDay(); if(a.dailyClaim===day) return json(res,409,{error:'استلمت مكافأة اليوم بالفعل'});
      const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10); a.streak=a.lastVisit===yesterday?a.streak+1:1; a.lastVisit=day; a.dailyClaim=day; const reward=20+Math.min(30,(a.streak-1)*5); a.coins+=reward;
      await saveEconomy(); return json(res,200,{ok:true,reward,wallet:{coins:a.coins,hints:a.hints,streak:a.streak}});
    }
    if (req.method === 'POST' && route === '/api/economy/mission-claim') {
      if (!requireAuth(user,res)) return;
      const b=await body(req), day=utcDay(), a=economyAccount(user.id), m=dailyMetrics(user.id,day);
      const catalog={play5:{target:5,value:m.rounds,reward:15},correct10:{target:10,value:m.correct,reward:20},score100:{target:100,value:m.points,reward:25}}, mission=catalog[String(b.missionId||'')];
      if(!mission) return json(res,400,{error:'مهمة غير صالحة'});
      if(mission.value<mission.target) return json(res,409,{error:'لم تكمل المهمة بعد'});
      a.missionClaims[day]=a.missionClaims[day]||[]; if(a.missionClaims[day].includes(b.missionId)) return json(res,409,{error:'استلمت مكافأة هذه المهمة بالفعل'});
      a.missionClaims[day].push(b.missionId); a.coins+=mission.reward; await saveEconomy(); return json(res,200,{ok:true,reward:mission.reward,wallet:{coins:a.coins,hints:a.hints,streak:a.streak}});
    }
    if (req.method === 'POST' && route === '/api/economy/shop/hints') {
      if (!requireAuth(user,res)) return;
      const a=economyAccount(user.id); if(a.coins<30) return json(res,409,{error:'رصيد العملات غير كافٍ'});
      a.coins-=30; a.hints+=3; await saveEconomy(); return json(res,200,{ok:true,purchased:3,wallet:{coins:a.coins,hints:a.hints,streak:a.streak}});
    }
    if (req.method === 'POST' && route === '/api/economy/use-hint') {
      if (!requireAuth(user,res)) return;
      if (!rateLimit(req,'economy-use-hint',60,60*60*1000)) return json(res,429,{error:'استخدمت مساعدات كثيرة خلال وقت قصير'});
      const a=economyAccount(user.id);
      if (a.hints < 1) return json(res,409,{error:'لا توجد مساعدات متاحة في محفظتك'});
      a.hints -= 1;
      await saveEconomy();
      return json(res,200,{ok:true,wallet:{coins:a.coins,hints:a.hints,streak:a.streak}});
    }
    if (req.method === 'GET' && route === '/api/leaderboard') {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const period = ['weekly','monthly','all'].includes(url.searchParams.get('period')) ? url.searchParams.get('period') : 'all';
      const now = Date.now();
      const cutoff = period === 'weekly' ? now - 7*24*60*60*1000 : period === 'monthly' ? now - 30*24*60*60*1000 : 0;
      const rows = users.filter(u => u.role !== 'admin' && progress[u.id]?.data?.leaderboardOptIn === true).map(u => {
        const rounds = secureResults.filter(r => r.userId === u.id && (period === 'all' || (Date.parse(r.finishedAt || '') >= cutoff && Date.parse(r.finishedAt || '') <= now)));
        return { name: u.name, points: rounds.reduce((n,r)=>n+(Number(r.points)||0),0), rounds: rounds.length, bestAccuracy: rounds.reduce((m,r)=>Math.max(m,Number(r.accuracy)||0),0) };
      }).filter(r => r.rounds > 0).sort((a,b) => b.points-a.points || b.bestAccuracy-a.bestAccuracy || b.rounds-a.rounds).slice(0,100);
      return json(res,200,{ leaderboard: rows, period, periodLabel: period === 'weekly' ? 'آخر 7 أيام' : period === 'monthly' ? 'آخر 30 يوماً' : 'كل الأوقات', updatedAt: new Date().toISOString(), ranking: 'verified-rounds-only', storage: pool ? 'postgresql' : 'local-json' });
    }
    if (req.method === 'GET' && route === '/api/profile/verified') {
      const profileUser = sessionUser(req);
      if (!requireAuth(profileUser,res)) return;
      const mine = secureResults.filter(r => r.userId === profileUser.id).sort((a,b)=>b.finishedAt.localeCompare(a.finishedAt));
      return json(res,200,{ stats:{ rounds:mine.length, points:mine.reduce((n,r)=>n+(Number(r.points)||0),0), correct:mine.reduce((n,r)=>n+(Number(r.correct)||0),0), questions:mine.reduce((n,r)=>n+(Number(r.total)||0),0), bestAccuracy:mine.reduce((m,r)=>Math.max(m,Number(r.accuracy)||0),0), recent:mine.slice(0,10).map(({points,correct,total,accuracy,finishedAt})=>({points,correct,total,accuracy,finishedAt})) } });
    }
    if (req.method === 'GET' && route === '/api/career') {
      const careerUser = sessionUser(req);
      if (!requireAuth(careerUser,res)) return;
      const mine = secureResults.filter(r => r.userId === careerUser.id);
      const rounds = mine.length;
      const points = mine.reduce((n,r)=>n+(Number(r.points)||0),0);
      const correct = mine.reduce((n,r)=>n+(Number(r.correct)||0),0);
      const total = mine.reduce((n,r)=>n+(Number(r.total)||0),0);
      const accuracy = total ? Math.round(correct/total*100) : 0;
      const level = Math.floor(Math.sqrt(Math.max(0,points)/250))+1;
      const levelFloor = 250*Math.pow(level-1,2);
      const nextLevel = 250*Math.pow(level,2);
      const achievements = [
        {id:'first_round',title:'أول صافرة',description:'أكمل أول جولة موثقة',unlocked:rounds>=1},
        {id:'five_rounds',title:'لاعب منتظم',description:'أكمل 5 جولات موثقة',unlocked:rounds>=5},
        {id:'twenty_rounds',title:'نجم الملاعب',description:'أكمل 20 جولة موثقة',unlocked:rounds>=20},
        {id:'century_points',title:'هداف النقاط',description:'اجمع 1000 نقطة موثقة',unlocked:points>=1000},
        {id:'accuracy_80',title:'عين الصقر',description:'حقق دقة 80% مع 20 إجابة على الأقل',unlocked:total>=20 && accuracy>=80},
        {id:'five_hundred_correct',title:'موسوعة كروية',description:'حقق 500 إجابة صحيحة',unlocked:correct>=500},
        {id:'ten_rounds',title:'ثبات الأبطال',description:'أكمل 10 جولات موثقة',unlocked:rounds>=10},
        {id:'fifty_rounds',title:'محترف الملاعب',description:'أكمل 50 جولة موثقة',unlocked:rounds>=50},
        {id:'accuracy_90',title:'دقة استثنائية',description:'حقق دقة 90% مع 50 إجابة على الأقل',unlocked:total>=50 && accuracy>=90},
        {id:'five_thousand_points',title:'أسطورة النقاط',description:'اجمع 5000 نقطة موثقة',unlocked:points>=5000}
      ];
      const recent = mine.sort((a,b)=>String(b.finishedAt||'').localeCompare(String(a.finishedAt||''))).slice(0,8).map(({points,correct,total,accuracy,finishedAt})=>({points,correct,total,accuracy,finishedAt}));
      return json(res,200,{career:{level,xp:points,xpInLevel:points-levelFloor,xpForNextLevel:nextLevel-levelFloor,progressToNextLevel:Math.max(0,Math.min(100,Math.round((points-levelFloor)/(nextLevel-levelFloor)*100))),rounds,points,correct,total,accuracy,bestAccuracy:mine.reduce((m,r)=>Math.max(m,Number(r.accuracy)||0),0),achievements,recent},season:{name:'موسم الأساطير',status:'ongoing',note:'المستوى والخبرة محسوبان من الجولات التي تحقق منها الخادم فقط.'}});
    }
    if (req.method === 'POST' && route === '/api/register') {
      if (!rateLimit(req, 'register', 5)) return json(res, 429, { error: 'محاولات كثيرة، حاول لاحقاً' });
      const b = await body(req), email = emailNorm(b.email), name = clean(b.name, 40), password = String(b.password || '');
      if (!validEmail(email) || name.length < 2 || password.length < 10 || password.length > 128) return json(res, 400, { error: 'أدخل بريداً صحيحاً واسماً من حرفين وكلمة مرور من 10 إلى 128 حرفاً' });
      if (users.some(u => u.email === email) || pendingRegistrations.has(email)) return json(res, 409, { error: 'البريد مستخدم بالفعل أو يجري إنشاء حساب به' });
      pendingRegistrations.add(email);
      try {
        const cred = await hashPassword(password);
        if (users.some(u => u.email === email)) return json(res, 409, { error: 'البريد مستخدم بالفعل' });
        const user = { id: crypto.randomUUID(), email, name, role: 'user', ...cred, createdAt: new Date().toISOString() };
        users.push(user);
        try { await writeJson('users.json', users); }
        catch (err) { users.splice(users.indexOf(user), 1); throw err; }
        const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { userId: user.id, expires: Date.now() + SESSION_TTL }); cookie(res, token);
        return json(res, 201, { user: { id: user.id, email, name, role: user.role } });
      } finally { pendingRegistrations.delete(email); }
    }
    if (req.method === 'POST' && route === '/api/login') {
      if (!rateLimit(req, 'login', 10)) return json(res, 429, { error: 'محاولات كثيرة، حاول لاحقاً' });
      const b = await body(req), email = emailNorm(b.email), password = String(b.password || ''), user = users.find(u => u.email === email);
      if (password.length > 128 || !user || !(await verifyPassword(password, user))) return json(res, 401, { error: 'البريد أو كلمة المرور غير صحيحة' });
      const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { userId: user.id, expires: Date.now() + SESSION_TTL }); cookie(res, token);
      return json(res, 200, { user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    }
    if (req.method === 'POST' && route === '/api/logout') { const u = sessionUser(req); if (u) { const token = (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith('fqp_session='))?.slice(12); if(token) sessions.delete(token); for (const [id, round] of secureRounds) if (round.userId === u.id) secureRounds.delete(id); } clearCookie(res); return json(res, 200, { ok: true }); }
    if (req.method === 'GET' && route === '/api/questions') return json(res, 200, { questions: questions.map(({id,question,options,category,difficulty})=>({id,question,options,category,difficulty})) });
    if (req.method === 'POST' && route === '/api/paymob/webhook') {
      const payload = await body(req), obj = payload?.obj;
      const receivedHmac = url.searchParams.get('hmac') || payload?.hmac;
      if (!obj || !validPaymobHmac(obj, receivedHmac)) return json(res, 403, { error: 'توقيع إشعار الدفع غير صالح' });
      if (obj.success !== true || obj.pending !== false || obj.error_occured === true || obj.is_voided === true || obj.is_refunded === true) return json(res, 200, { received: true, accepted: false });
      const orderId = String(obj.order?.id ?? obj.payment_key_claims?.order_id ?? obj.order_id ?? '');
      const merchantRef = String(obj.order?.merchant_order_id ?? obj.order?.special_reference ?? obj.merchant_order_id ?? obj.special_reference ?? obj.payment_key_claims?.extra?.merchant_order_id ?? '');
      const intentionId = String(obj.payment_key_claims?.intention_id ?? obj.intention_id ?? '');
      const order = Object.values(paymentStore.orders).find(o => o && (o.reference === merchantRef || (orderId && String(o.paymobOrderId) === orderId) || (intentionId && String(o.paymobIntentionId) === intentionId)));
      if (!order) return json(res, 404, { error: 'طلب الدفع غير موجود' });
      if (String(obj.currency || '').toUpperCase() !== 'EGP' || Number(obj.amount_cents) !== order.amountCents || Number(obj.integration_id) !== Number(process.env.PAYMOB_INTEGRATION_ID)) return json(res, 400, { error: 'بيانات المعاملة لا تطابق الطلب' });
      const transactionId = String(obj.id || '');
      if (!transactionId) return json(res, 400, { error: 'رقم المعاملة غير موجود' });
      const previousPayment = paymentWebhookQueue;
      let releasePayment; paymentWebhookQueue = new Promise(resolve => { releasePayment = resolve; });
      await previousPayment;
      try {
        if (paymentStore.processedTransactions[transactionId] || order.status === 'paid') return json(res, 200, { received: true, duplicate: true });
        order.status = 'paid'; order.transactionId = transactionId; order.paidAt = new Date().toISOString(); if(order.kind==='membership') order.expiresAt = new Date(Date.now() + (order.duration === 'annual' ? 365 : 30)*86400000).toISOString();
        if (order.kind === 'hints' || order.kind === 'coins') {
          const account = economyAccount(order.userId);
          if (order.kind === 'hints') account.hints += order.quantity;
          if (order.kind === 'coins') account.coins += order.quantity;
        }
        paymentStore.processedTransactions[transactionId] = { orderId: order.reference, processedAt: new Date().toISOString() };
        order.grantedAt = new Date().toISOString();
        paymentStore.events.push({ type: 'payment_succeeded', transactionId, orderId: order.reference, at: new Date().toISOString() });
        await savePurchaseState();
        return json(res, 200, { received: true, accepted: true });
      } finally { releasePayment(); }
    }
    if (req.method === 'GET' && route === '/api/membership/plans') {
      const billingEnabled = !!(process.env.PAYMOB_SECRET_KEY && process.env.PAYMOB_PUBLIC_KEY && process.env.PAYMOB_HMAC_SECRET && process.env.PAYMOB_INTEGRATION_ID && process.env.APP_URL);
      return json(res, 200, { currency:'EGP', billingEnabled, mode:'test', notice: billingEnabled ? 'الدفع يعمل في وضع الاختبار. لا تستخدم بيانات بطاقة حقيقية.' : 'أضف إعدادات Paymob المطلوبة في الاستضافة لتفعيل الدفع التجريبي.', plans:[{id:'free',name:'مجاني',monthly:0,annual:0,features:['كل المراحل الأساسية','غرف الأصدقاء','الجولات الموثقة']},{id:'starter',name:'Starter',monthly:39,annual:399,features:['بدون إعلانات','مكافآت إضافية','شارة Starter']},{id:'pro',name:'Pro',monthly:79,annual:799,features:['كل مزايا Starter','مساعدات شهرية','إحصائيات متقدمة']},{id:'elite',name:'Elite',monthly:149,annual:1499,features:['كل مزايا Pro','مظهر Elite','مكافآت موسعة']},{id:'family',name:'Family',monthly:229,annual:2299,features:['كل مزايا Elite','اشتراك واحد للعائلة؛ مشاركة الحسابات غير مفعّلة بعد']}],products:[{id:'hints3',name:'3 مساعدات',price:15,kind:'hints',quantity:3},{id:'hints10',name:'10 مساعدات',price:39,kind:'hints',quantity:10},{id:'coins500',name:'500 عملة',price:19,kind:'coins',quantity:500},{id:'coins1500',name:'1500 عملة',price:49,kind:'coins',quantity:1500}] });
    }
    if (req.method === 'GET' && route === '/api/membership/me') {
      if (!requireAuth(user,res)) return;
      const purchases = Object.values(paymentStore.orders).filter(o => o && o.userId === user.id).sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const now = Date.now();
      const memberships = purchases.filter(o => o.status === 'paid' && o.kind === 'membership').map(o => ({...o, expiresAt: o.expiresAt || new Date(new Date(o.paidAt).getTime() + (o.duration === 'annual' ? 365 : 30)*86400000).toISOString()}));
      const active = memberships.filter(o => Date.parse(o.expiresAt) > now).sort((a,b) => Date.parse(b.expiresAt)-Date.parse(a.expiresAt))[0];
      const wallet=economyAccount(user.id); return json(res,200,{membership:active?{plan:active.itemId,status:'active',expiresAt:active.expiresAt}:{plan:'free',status:'free',expiresAt:null},wallet:{coins:wallet.coins,hints:wallet.hints},purchases:purchases.map(o=>({itemId:o.itemId,name:o.name,kind:o.kind,quantity:o.quantity,amount:o.amount,status:o.status,createdAt:o.createdAt,paidAt:o.paidAt||null,grantedAt:o.grantedAt||null}))});
    }
    if (req.method === 'POST' && route === '/api/membership/checkout') {
      if (!requireAuth(user,res)) return;
      if (!rateLimit(req,'membership-checkout',8,10*60*1000)) return json(res,429,{error:'طلبات دفع كثيرة؛ حاول بعد قليل'});
      const b = await body(req), itemId = String(b.itemId || ''), duration = b.duration === 'annual' ? 'annual' : 'monthly';
      const plans = {starter:{name:'Starter',monthly:39,annual:399,kind:'membership'},pro:{name:'Pro',monthly:79,annual:799,kind:'membership'},elite:{name:'Elite',monthly:149,annual:1499,kind:'membership'},family:{name:'Family',monthly:229,annual:2299,kind:'membership'}};
      const products = {hints3:{name:'3 مساعدات',price:15,kind:'hints',quantity:3},hints10:{name:'10 مساعدات',price:39,kind:'hints',quantity:10},coins500:{name:'500 عملة',price:19,kind:'coins',quantity:500},coins1500:{name:'1500 عملة',price:49,kind:'coins',quantity:1500}};
      const item = plans[itemId] || products[itemId];
      if (!item) return json(res,400,{error:'المنتج غير معروف'});
      const amount = item.kind === 'membership' ? item[duration] : item.price;
      let phone = String(b.phone || '').replace(/[\s()-]/g,'');
      if (/^01[0125]\d{8}$/.test(phone)) phone = '+20' + phone.slice(1);
      else if (/^201[0125]\d{8}$/.test(phone)) phone = '+' + phone;
      if (!/^\+201[0125]\d{8}$/.test(phone)) return json(res,400,{error:'اكتب رقم موبايل مصري صحيح مثل 01xxxxxxxxx'});
      const required = ['PAYMOB_SECRET_KEY','PAYMOB_PUBLIC_KEY','PAYMOB_HMAC_SECRET','PAYMOB_INTEGRATION_ID','APP_URL'];
      if (required.some(k => !process.env[k])) return json(res,503,{error:'إعدادات Paymob غير مكتملة على الاستضافة',billingEnabled:false});
      const reference = `FQP-${crypto.randomUUID()}`;
      const names = String(user.name || 'Football Quiz User').trim().split(/\s+/), firstName = (names[0] || 'Football').slice(0,50), lastName = (names.slice(1).join(' ') || 'Quiz').slice(0,50);
      const appUrl = process.env.APP_URL.replace(/\/$/,'');
      const paymobPayload = {amount:Math.round(amount*100),currency:'EGP',payment_methods:[Number(process.env.PAYMOB_INTEGRATION_ID)],items:[{name:item.name,amount:Math.round(amount*100),description:`Football Quiz Pro ${item.name}`,quantity:1}],billing_data:{apartment:'NA',email:user.email,first_name:firstName,last_name:lastName,street:'NA',building:'NA',floor:'NA',phone_number:phone,shipping_method:'NA',postal_code:'00000',city:'Alexandria',country:'EG',state:'Alexandria'},special_reference:reference,notification_url:`${appUrl}/api/paymob/webhook`,redirection_url:`${appUrl}/?payment=return`};
      let paymobResponse, paymobData;
      try { paymobResponse = await fetch(`${PAYMOB_BASE}/v1/intention/`,{method:'POST',headers:{Authorization:`Token ${process.env.PAYMOB_SECRET_KEY}`,'Content-Type':'application/json'},body:JSON.stringify(paymobPayload),signal:AbortSignal.timeout(20000)}); paymobData = await paymobResponse.json(); }
      catch { return json(res,502,{error:'تعذر الاتصال ببوابة Paymob؛ لم يتم إنشاء طلب دفع'}); }
      if (!paymobResponse.ok || !paymobData?.client_secret) return json(res,502,{error:'Paymob رفض إنشاء عملية الدفع. راجع Test Integration ID ومفاتيح الاختبار.',providerStatus:paymobResponse.status});
      const order = {reference,userId:user.id,itemId,name:item.name,kind:item.kind,duration:item.kind==='membership'?duration:null,quantity:item.quantity||1,amount,amountCents:Math.round(amount*100),currency:'EGP',phone,status:'pending',paymobIntentionId:String(paymobData.id||''),paymobOrderId:String(paymobData.intention_order_id||paymobData.order_id||''),createdAt:new Date().toISOString()};
      paymentStore.orders[reference] = order;
      try { await savePaymentStore(); } catch { delete paymentStore.orders[reference]; return json(res,500,{error:'تعذر حفظ طلب الدفع بأمان؛ لم يتم تحويلك إلى الدفع'}); }
      const checkoutUrl = `${PAYMOB_BASE}/unifiedcheckout/?publicKey=${encodeURIComponent(process.env.PAYMOB_PUBLIC_KEY)}&clientSecret=${encodeURIComponent(paymobData.client_secret)}`;
      return json(res,200,{ok:true,checkout_url:checkoutUrl,reference,status:'pending',amount,currency:'EGP'});
    }


    // Server-authoritative rounds: correct answers never leave the server before submission.
    if (req.method === 'POST' && route === '/api/secure-round/abandon') {
      if (!requireAuth(user, res)) return;
      const b = await body(req), id = String(b.attemptId || ''), round = secureRounds.get(id);
      if (!round || round.userId !== user.id) return json(res, 200, { ok: true, abandoned: false });
      secureRounds.delete(id);
      return json(res, 200, { ok: true, abandoned: true });
    }
    if (req.method === 'POST' && route === '/api/secure-round/start') {
      if (!requireAuth(user, res)) return;
      if (!rateLimit(req, 'secure-round-start', 8, 60 * 60 * 1000)) return json(res, 429, { error: 'بدأت جولات كثيرة، حاول لاحقاً' });
      // A player can hold only one active round; starting again releases an abandoned attempt.
      for (const [id, active] of secureRounds) if (active.userId === user.id) secureRounds.delete(id);
      if (secureRounds.size >= 5000) return json(res, 503, { error: 'الخادم مشغول حالياً، حاول بعد قليل' });
      const poolQuestions = questions.filter(isValidQuizQuestion);
      if (poolQuestions.length < 5) return json(res, 503, { error: 'لا توجد أسئلة كافية لبدء الجولة الآمنة. أضف 5 أسئلة على الأقل من لوحة الإدارة.' });
      const shuffled = [...poolQuestions].sort(() => Math.random() - 0.5).slice(0, Math.min(10, poolQuestions.length));
      const attemptId = crypto.randomUUID();
      const round = { id: attemptId, userId: user.id, questions: shuffled, index: 0, correct: 0, points: 0, answers: [], startedAt: Date.now(), questionStartedAt: Date.now(), lastActivityAt: Date.now(), finished: false };
      secureRounds.set(attemptId, round);
      return json(res, 201, { attemptId, total: shuffled.length, question: { ...((({ id, question, options, category, difficulty }) => ({ id, question, options, category, difficulty }))(shuffled[0])) }, questionNumber: 1, timeLimitSeconds: 45 });
    }
    if (req.method === 'POST' && route === '/api/secure-round/answer') {
      if (!requireAuth(user, res)) return;
      const b = await body(req), round = secureRounds.get(String(b.attemptId || ''));
      if (!round || round.userId !== user.id) return json(res, 404, { error: 'الجولة غير موجودة أو انتهت' });
      if (round.finished) return json(res, 409, { error: 'الجولة منتهية بالفعل' });
      if (round.answers.length > round.index) return json(res, 409, { error: 'تم تسجيل إجابة هذا السؤال بالفعل' });
      const q = round.questions[round.index];
      if (String(b.questionId || '') !== String(q.id)) return json(res, 409, { error: 'هذا السؤال تم تجاوزه أو أن الطلب مكرر' });
      let submitted = Number(b.answerIndex);
      if (!Number.isInteger(submitted) || submitted < -1 || submitted > 3) return json(res, 400, { error: 'اختيار الإجابة غير صالح' });
      const now = Date.now();
      round.lastActivityAt = now;
      const expired = now - round.questionStartedAt > 45_000;
      if (expired) submitted = -1;
      const correct = !expired && submitted === Number(q.answer);
      if (correct) { round.correct++; round.points += Math.max(10, Number(q.points) || (q.difficulty === 'صعب' ? 30 : q.difficulty === 'سهل' ? 10 : 20)); }
      round.answers.push({ questionId: q.id, correct, answerIndex: submitted, answeredAt: Date.now() });
      round.index++;
      const next = round.questions[round.index];
      if (next) round.questionStartedAt = Date.now();
      return json(res, 200, { correct, expired, correctAnswerIndex: Number(q.answer), explanation: clean(q.explanation || '', 300), finished: !next, score: round.points, correctCount: round.correct, questionNumber: round.index + 1, total: round.questions.length, nextQuestion: next ? (({ id, question, options, category, difficulty }) => ({ id, question, options, category, difficulty }))(next) : null });
    }
    if (req.method === 'POST' && route === '/api/secure-round/finish') {
      if (!requireAuth(user, res)) return;
      const b = await body(req), round = secureRounds.get(String(b.attemptId || ''));
      if (!round || round.userId !== user.id) return json(res, 404, { error: 'الجولة غير موجودة أو انتهت' });
      if (round.index !== round.questions.length) return json(res, 409, { error: 'أجب عن كل أسئلة الجولة أولاً' });
      if (round.finished) return json(res, 409, { error: 'تم إنهاء الجولة بالفعل' });
      round.finished = true;
      round.lastActivityAt = Date.now();
      const result = { attemptId: round.id, userId: user.id, name: user.name, total: round.questions.length, correct: round.correct, points: round.points, accuracy: Math.round(round.correct / round.questions.length * 100), durationSeconds: Math.max(0, Math.round((Date.now() - round.startedAt) / 1000)), verifiedByServer: true, finishedAt: new Date().toISOString() };
      secureResults.push(result);
      try { await writeJson('secure-results.json', secureResults); }
      catch (err) { const at = secureResults.findIndex(r => r.attemptId === round.id); if (at >= 0) secureResults.splice(at, 1); round.finished = false; throw err; }
      secureRounds.delete(round.id);
      return json(res, 200, { result });
    }
    // Friend challenge rooms: REST polling, server-owned questions and scores.
    if (req.method === 'POST' && route === '/api/rooms/create') {
      if (!requireAuth(user, res)) return;
      if (!rateLimit(req, 'room-create', 5, 60 * 60 * 1000)) return json(res, 429, { error: 'أنشأت غرفاً كثيرة، حاول لاحقاً' });
      if (friendRooms.size >= 300) return json(res, 503, { error: 'الغرف ممتلئة حالياً، حاول لاحقاً' });
      let code = '';
      for (let n = 0; n < 12 && (!code || friendRooms.has(code)); n++) code = crypto.randomBytes(3).toString('hex').toUpperCase();
      const room = { code, hostId: user.id, status: 'waiting', players: [{ userId: user.id, name: user.name, score: 0, correct: 0, answers: [] }], questions: [], index: 0, createdAt: Date.now(), lastActivityAt: Date.now(), finishedAt: 0 };
      friendRooms.set(code, room);
      return json(res, 201, { room: roomPublic(room, user.id), code });
    }
    if (req.method === 'POST' && route === '/api/rooms/join') {
      if (!requireAuth(user, res)) return;
      const b = await body(req), code = clean(b.code, 6).toUpperCase(), room = friendRooms.get(code);
      if (!room) return json(res, 404, { error: 'كود الغرفة غير صحيح أو انتهت صلاحيتها' });
      if (room.status !== 'waiting') return json(res, 409, { error: 'بدأت المباراة بالفعل أو انتهت' });
      if (!room.players.some(p => p.userId === user.id) && room.players.length >= 8) return json(res, 409, { error: 'الغرفة مكتملة؛ الحد الأقصى 8 لاعبين' });
      if (!room.players.some(p => p.userId === user.id)) room.players.push({ userId: user.id, name: user.name, score: 0, correct: 0, answers: [] });
      room.lastActivityAt = Date.now();
      return json(res, 200, { room: roomPublic(room, user.id) });
    }
    const roomRoute = route.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(start|state|answer|leave))?$/);
    if (roomRoute) {
      if (!requireAuth(user, res)) return;
      const room = friendRooms.get(roomRoute[1]);
      if (!room) return json(res, 404, { error: 'الغرفة غير موجودة أو انتهت صلاحيتها' });
      const player = room.players.find(p => p.userId === user.id);
      if (!player) return json(res, 403, { error: 'انضم للغرفة أولاً' });
      room.lastActivityAt = Date.now();
      if (room.status === 'playing' && Date.now() - room.questionStartedAt > 45_000) {
        const expiredQuestion = room.questions[room.index];
        if (expiredQuestion) {
          for (const p of room.players) if (!p.answers.some(a => a.questionId === expiredQuestion.id)) p.answers.push({ questionId: expiredQuestion.id, correct: false, timedOut: true });
          room.index++; room.questionStartedAt = Date.now();
          if (room.index >= room.questions.length) { room.status = 'finished'; room.finishedAt = Date.now(); }
        }
      }
      const action = roomRoute[2] || 'state';
      if (action === 'leave' && req.method === 'POST') {
        room.players = room.players.filter(p => p.userId !== user.id);
        if (!room.players.length) friendRooms.delete(room.code);
        else if (room.hostId === user.id) room.hostId = room.players[0].userId;
        room.lastActivityAt = Date.now();
        return json(res, 200, { ok: true, deleted: !friendRooms.has(room.code), room: friendRooms.has(room.code) ? roomPublic(room, user.id) : null });
      }
      if (action === 'start' && req.method === 'POST') {
        if (room.hostId !== user.id) return json(res, 403, { error: 'صاحب الغرفة فقط يمكنه بدء المباراة' });
        if (room.status !== 'waiting') return json(res, 409, { error: 'المباراة بدأت بالفعل' });
        if (room.players.length < 2) return json(res, 409, { error: 'لازم لاعب آخر ينضم قبل البداية' });
        // Re-read the bundled bank when a room starts. This repairs deployments where
        // an old PostgreSQL snapshot or stale runtime state contains an empty question array.
        const bundledRoomQuestions = await readQuestionBank();
        const mergedRoomQuestions = new Map();
        for (const q of (Array.isArray(bundledRoomQuestions) ? bundledRoomQuestions : [])) if (q?.id) mergedRoomQuestions.set(String(q.id), q);
        for (const q of (Array.isArray(questions) ? questions : [])) if (q?.id) mergedRoomQuestions.set(String(q.id), q);
        const valid = [...mergedRoomQuestions.values()].filter(isValidQuizQuestion);
        if (valid.length < 5) { console.error(`Friend room question pool too small: ${valid.length} valid / bundled=${Array.isArray(bundledRoomQuestions)?bundledRoomQuestions.length:0} / loaded=${questions.length}`); return json(res, 503, { error: `بنك الأسئلة غير متاح حالياً (${valid.length} سؤال صالح). تأكد من رفع data/questions.json أو questions.json داخل مجلد المشروع.` }); }
        room.questions = [...valid].sort(() => Math.random() - 0.5).slice(0, Math.min(10, valid.length));
        room.status = 'playing'; room.index = 0; room.startedAt = Date.now(); room.questionStartedAt = Date.now();
        return json(res, 200, { room: roomPublic(room, user.id) });
      }
      if (action === 'answer' && req.method === 'POST') {
        if (room.status !== 'playing') return json(res, 409, { error: 'المباراة ليست جارية' });
        const b = await body(req), q = room.questions[room.index];
        if (!q || String(b.questionId || '') !== String(q.id)) return json(res, 409, { error: 'السؤال غير صالح أو تم تجاوزه' });
        if (player.answers.some(a => a.questionId === q.id)) return json(res, 409, { error: 'سجلت إجابتك بالفعل لهذا السؤال' });
        const answer = Number(b.answerIndex);
        if (!Number.isInteger(answer) || answer < 0 || answer > 3) return json(res, 400, { error: 'اختيار الإجابة غير صالح' });
        const correct = answer === Number(q.answer);
        if (correct) { player.correct++; player.score += Math.max(10, Number(q.points) || (q.difficulty === 'صعب' ? 30 : q.difficulty === 'سهل' ? 10 : 20)); }
        player.answers.push({ questionId: q.id, correct });
        const allAnswered = room.players.every(p => p.answers.some(a => a.questionId === q.id));
        if (allAnswered) { room.index++; room.questionStartedAt = Date.now(); if (room.index >= room.questions.length) { room.status = 'finished'; room.finishedAt = Date.now(); } }
        return json(res, 200, { correct, correctAnswerIndex: Number(q.answer), room: roomPublic(room, user.id) });
      }
      if (req.method === 'GET' && action === 'state') return json(res, 200, { room: roomPublic(room, user.id) });
    }
    // Private knockout tournaments: 4/8 entrants, server-owned questions and scores.
    if (req.method === 'POST' && route === '/api/tournaments/create') {
      if (!requireAuth(user, res)) return;
      if (!rateLimit(req, 'tournament-create', 3, 60 * 60 * 1000)) return json(res, 429, { error: 'أنشأت بطولات كثيرة، حاول لاحقاً' });
      const b = await body(req), size = Number(b.size) === 8 ? 8 : 4;
      if (tournaments.size >= 100) return json(res, 503, { error: 'البطولات ممتلئة حالياً، حاول لاحقاً' });
      let code = ''; for (let n=0;n<20 && (!code || tournaments.has(code));n++) code=crypto.randomBytes(3).toString('hex').toUpperCase();
      const t = { code, hostId:user.id, size, status:'waiting', players:[{userId:user.id,name:user.name}], rounds:[], roundIndex:0, lastActivityAt:Date.now(), createdAt:Date.now(), champion:null };
      tournaments.set(code,t); return json(res,201,{code,tournament:tournamentPublic(t,user.id)});
    }
    if (req.method === 'POST' && route === '/api/tournaments/join') {
      if (!requireAuth(user,res)) return;
      const b=await body(req), code=clean(b.code,6).toUpperCase(), t=tournaments.get(code);
      if(!t) return json(res,404,{error:'كود البطولة غير صحيح أو انتهت صلاحيتها'});
      if(t.status!=='waiting') return json(res,409,{error:'البطولة بدأت بالفعل'});
      if(!t.players.some(p=>p.userId===user.id) && t.players.length>=t.size) return json(res,409,{error:'البطولة اكتملت'});
      if(!t.players.some(p=>p.userId===user.id)) t.players.push({userId:user.id,name:user.name});
      t.lastActivityAt=Date.now(); return json(res,200,{tournament:tournamentPublic(t,user.id)});
    }
    const tournamentRoute=route.match(/^\/api\/tournaments\/([A-Z0-9]{6})(?:\/(start|state|answer|leave))?$/);
    if(tournamentRoute){
      if(!requireAuth(user,res)) return;
      const t=tournaments.get(tournamentRoute[1]); if(!t) return json(res,404,{error:'البطولة غير موجودة أو انتهت صلاحيتها'});
      const me=t.players.find(p=>p.userId===user.id); if(!me) return json(res,403,{error:'انضم للبطولة أولاً'});
      t.lastActivityAt=Date.now(); const action=tournamentRoute[2]||'state';
      if(action==='leave' && req.method==='POST'){
        if(t.status!=='waiting') return json(res,409,{error:'لا يمكن مغادرة البطولة بعد بدايتها'});
        t.players=t.players.filter(p=>p.userId!==user.id); if(!t.players.length)tournaments.delete(t.code); else if(t.hostId===user.id)t.hostId=t.players[0].userId;
        return json(res,200,{ok:true});
      }
      if(action==='start' && req.method==='POST'){
        if(t.hostId!==user.id)return json(res,403,{error:'منشئ البطولة فقط يمكنه البدء'});
        if(t.status!=='waiting')return json(res,409,{error:'البطولة بدأت بالفعل'});
        if(t.players.length!==t.size)return json(res,409,{error:`يجب اكتمال ${t.size} لاعبين قبل البداية`});
        const bundled=await readQuestionBank(), merged=new Map();
        for(const q of [...(Array.isArray(bundled)?bundled:[]),...(Array.isArray(questions)?questions:[])])if(q?.id)merged.set(String(q.id),q);
        const valid=[...merged.values()].filter(isValidQuizQuestion);
        if(valid.length<15)return json(res,503,{error:`بنك الأسئلة غير كافٍ (${valid.length} سؤال صالح)`});
        t.questionPool=valid; const entrants=[...t.players].sort(()=>Math.random()-.5);
        const makeMatch=(a,b)=>({players:[a.userId,b.userId],names:[a.name,b.name],scores:[0,0],correct:[0,0],answers:[[],[]],questions:[...valid].sort(()=>Math.random()-.5).slice(0,5),index:0,status:'playing',winnerId:null});
        const first=[]; for(let i=0;i<entrants.length;i+=2)first.push(makeMatch(entrants[i],entrants[i+1]));
        t.rounds=[first];t.roundIndex=0;t.status='playing';return json(res,200,{tournament:tournamentPublic(t,user.id)});
      }
      if(action==='answer' && req.method==='POST'){
        if(t.status!=='playing')return json(res,409,{error:'البطولة ليست جارية'});
        const round=t.rounds[t.roundIndex], match=round?.find(m=>m.players.includes(user.id));
        if(!match)return json(res,409,{error:'لا توجد مباراة حالية لك'});
        const slot=match.players.indexOf(user.id),q=match.questions[match.index];
        const b=await body(req); if(!q||String(b.questionId||'')!==String(q.id))return json(res,409,{error:'السؤال غير صالح أو تم تجاوزه'});
        if(match.answers[slot].some(a=>a.questionId===q.id))return json(res,409,{error:'تم تسجيل إجابتك بالفعل'});
        const answer=Number(b.answerIndex);if(!Number.isInteger(answer)||answer<0||answer>3)return json(res,400,{error:'اختيار الإجابة غير صالح'});
        const correct=answer===Number(q.answer);if(correct){match.correct[slot]++;match.scores[slot]+=Math.max(10,Number(q.points)||(q.difficulty==='صعب'?30:q.difficulty==='سهل'?10:20));}
        match.answers[slot].push({questionId:q.id,correct});
        if(match.answers.every(a=>a.length===match.index+1)){
          match.index++;
          if(match.index>=match.questions.length){match.status='finished';
            // A deterministic tie-break: correct answers, then score; exact ties go to a fair random draw.
            let win=match.scores[0]===match.scores[1]?(match.correct[0]===match.correct[1]?(Math.random()<.5?0:1):(match.correct[0]>match.correct[1]?0:1)):(match.scores[0]>match.scores[1]?0:1);
            match.winnerId=match.players[win];
          }
          const allDone=round.every(m=>m.status==='finished');
          if(allDone){const winners=round.map(m=>{const i=m.players.indexOf(m.winnerId);return {userId:m.winnerId,name:m.names[i]};});
            if(winners.length===1){t.status='finished';t.champion=winners[0];t.finishedAt=Date.now();}
            else {const next=[];for(let i=0;i<winners.length;i+=2)next.push({players:[winners[i].userId,winners[i+1].userId],names:[winners[i].name,winners[i+1].name],scores:[0,0],correct:[0,0],answers:[[],[]],questions:[...t.questionPool].sort(()=>Math.random()-.5).slice(0,5),index:0,status:'playing',winnerId:null});t.rounds.push(next);t.roundIndex++;}
          }
        }
        return json(res,200,{correct,correctAnswerIndex:Number(q.answer),tournament:tournamentPublic(t,user.id)});
      }
      if(req.method==='GET'&&action==='state')return json(res,200,{tournament:tournamentPublic(t,user.id)});
    }

    if (req.method === 'GET' && route === '/api/me') return user ? json(res, 200, { user: { id:user.id, email:user.email, name:user.name, role:user.role } }) : json(res, 200, { user: null });
    if (req.method === 'GET' && route === '/api/progress') { if (!requireAuth(user,res)) return; return json(res, 200, { progress: progress[user.id] || null }); }
    if (req.method === 'PUT' && route === '/api/progress') {
      if (!requireAuth(user,res)) return;
      const b = await body(req); if (!b.progress || typeof b.progress !== 'object' || JSON.stringify(b.progress).length > 20000) return json(res,400,{error:'بيانات التقدم غير صالحة'});
      progress[user.id] = { data: b.progress, updatedAt: new Date().toISOString() }; await writeJson('progress.json', progress); return json(res,200,{ok:true,updatedAt:progress[user.id].updatedAt});
    }
    if (route === '/api/question-reports' && req.method === 'POST') {
      if (!requireAuth(user,res)) return;
      if (!rateLimit(req, `question-report:${user.id}`, 5, 60 * 60 * 1000)) return json(res,429,{error:'وصلت للحد المسموح من البلاغات مؤقتاً. حاول لاحقاً.'});
      const b=await body(req), questionText=clean(b.questionText,500), category=clean(b.category,80)||'عام';
      const reasons=['إجابة خاطئة','السؤال مكرر','صياغة غير واضحة','معلومة قديمة','سبب آخر'];
      const reason=reasons.includes(b.reason)?b.reason:'سبب آخر';
      const source=['عادي','موثقة'].includes(b.source)?b.source:'عادي';
      if(questionText.length<8) return json(res,400,{error:'تعذر تحديد السؤال المطلوب الإبلاغ عنه.'});
      const duplicate=questionReports.find(r=>r.userId===user.id&&r.questionText===questionText&&Date.now()-Date.parse(r.createdAt)<24*60*60*1000);
      if(duplicate) return json(res,409,{error:'أرسلت بلاغاً عن هذا السؤال بالفعل خلال آخر 24 ساعة.'});
      const report={id:crypto.randomUUID(),userId:user.id,userName:clean(user.name||user.username||user.email,100),questionId:clean(b.questionId,100),questionText,category,reason,details:clean(b.details,500),source,status:'new',createdAt:new Date().toISOString(),reviewedAt:null,reviewedBy:null,adminNote:''};
      questionReports.unshift(report);
      if(questionReports.length>5000) questionReports.length=5000;
      await writeJson('question-reports.json',questionReports);
      return json(res,201,{ok:true,reportId:report.id});
    }
    if (route === '/api/admin/overview' && req.method === 'GET') { if (!requireAdmin(user,res)) return; return json(res,200,{ users:users.length, admins:users.filter(u=>u.role==='admin').length, questions:questions.length, progressRecords:Object.keys(progress).length }); }
    if (route === '/api/admin/question-reports' && req.method === 'GET') {
      if (!requireAdmin(user,res)) return;
      const counts={new:0,resolved:0,rejected:0};
      for(const r of questionReports){if(counts[r.status]!==undefined)counts[r.status]++;}
      return json(res,200,{reports:questionReports.slice(0,500),counts,total:questionReports.length});
    }
    const reportMatch=route.match(/^\/api\/admin\/question-reports\/([a-f0-9-]+)$/i);
    if(reportMatch && req.method==='PATCH'){
      if(!requireAdmin(user,res)) return;
      const item=questionReports.find(r=>r.id===reportMatch[1]);
      if(!item)return json(res,404,{error:'البلاغ غير موجود'});
      const b=await body(req), status=['new','resolved','rejected'].includes(b.status)?b.status:null;
      if(!status)return json(res,400,{error:'حالة المراجعة غير صالحة'});
      item.status=status;item.adminNote=clean(b.adminNote,500);item.reviewedAt=status==='new'?null:new Date().toISOString();item.reviewedBy=user.id;
      await writeJson('question-reports.json',questionReports);
      return json(res,200,{ok:true,report:item});
    }
    if (route === '/api/admin/questions' && req.method === 'GET') { if (!requireAdmin(user,res)) return; return json(res,200,{questions}); }
    if (route === '/api/admin/questions' && req.method === 'POST') {
      if (!requireAdmin(user,res)) return; const b=await body(req), q=clean(b.question,500), options=Array.isArray(b.options)?b.options.slice(0,6).map(x=>clean(x,160)):[], answer=Number(b.answer);
      if(q.length<8 || options.length!==4 || new Set(options).size!==4 || options.some(x=>!x) || !Number.isInteger(answer) || answer<0 || answer>=options.length) return json(res,400,{error:'أدخل السؤال وأربعة اختيارات مختلفة ورقم إجابة صحيح'});
      const item={id:crypto.randomUUID(),question:q,options,answer,category:clean(b.category,40)||'عام',difficulty:['سهل','متوسط','صعب'].includes(b.difficulty)?b.difficulty:'متوسط',createdAt:new Date().toISOString()}; questions.push(item); await writeJson('questions.json',questions); return json(res,201,{question:item});
    }
    const del = route.match(/^\/api\/admin\/questions\/([a-f0-9-]+)$/i);
    if (del && req.method === 'DELETE') { if (!requireAdmin(user,res)) return; const i=questions.findIndex(q=>q.id===del[1]); if(i<0)return json(res,404,{error:'السؤال غير موجود'}); questions.splice(i,1); await writeJson('questions.json',questions); return json(res,200,{ok:true}); }
    if (req.method === 'GET' && route === '/') { res.writeHead(302,{Location:'/index.html'}); return res.end(); }
    if (req.method === 'GET' && !route.startsWith('/api/')) {
      const safePath = route === '/' ? '/index.html' : decodeURIComponent(route);
      const file = path.resolve(ROOT, `.${safePath}`);
      if (!file.startsWith(ROOT + path.sep)) return json(res,403,{error:'Forbidden'});
      const ext=path.extname(file), types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.json':'application/json'};
      try { const data=await fs.readFile(file); res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()'}); return res.end(data); } catch { return json(res,404,{error:'Not found'}); }
    }
    return json(res,404,{error:'المسار غير موجود'});
  } catch (e) { console.error(e); return json(res,e.status||500,{error:e.status?e.message:'حدث خطأ داخلي'}); }
});
server.listen(PORT, HOST, () => console.log(`Football Quiz Pro API running at http://${HOST}:${PORT}`));
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, async () => { try { await pool?.end(); } finally { process.exit(0); } });
