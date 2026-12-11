// Cloudflare Pages Function: handles all /api/* routes natively on Cloudflare Edge
// Mirrors src/server/adminRoutes.ts & server.ts security controls using Web Standard APIs.
import {
  ALL_GRADES,
  GRADE_CONFIGS,
  GradeId,
  QuestionBank,
} from '../../src/types/exam';
import {
  AdminActivityItem,
  AdminOverviewData,
  BankGradeSummary,
  DEFAULT_SUBSCRIBER_PERMISSIONS,
  PLAN_TIER_PRESETS,
  PlanTier,
  SubscriberPermissions,
  SubscriberRecord,
  SubscriberUsage,
} from '../../src/types/admin';
import {
  SERVER_FALLBACK_BANK,
  SERVER_FALLBACK_METADATA,
} from '../../src/server/fallbackBank';
import {
  applyBankOrder,
  BankOrderManifest,
  buildBankOrderManifest,
} from '../../src/utils/bankOrder';

interface CfEnv {
  SUPABASE_URL?: string;
  SUPABASE_KEY?: string;
  ADMIN_PASSCODE?: string;
  ADMIN_SESSION_SECRET?: string;
  SUPABASE_EDGE_FUNCTION_URL?: string;
  EDGE_GATEWAY_SECRET?: string;
  ALLOWED_ORIGINS?: string;
}

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const BOT_UA_RE =
  /(curl\/|wget\/|python-requests|python-urllib|httpx|aiohttp|scrapy|postmanruntime|insomnia|go-http-client|libwww-perl|java\/\d|apache-httpclient)/i;

function sanitizeEnv(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

function sanitizeSupabaseUrl(raw?: string): string {
  let clean = sanitizeEnv(raw).replace(/\/+$/, '');
  const dashMatch = clean.match(/^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9_-]+)/i);
  if (dashMatch?.[1]) clean = `https://${dashMatch[1]}.supabase.co`;
  return clean.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function getHmacKey(env: CfEnv): Promise<CryptoKey> {
  const rawSecret =
    sanitizeEnv(env.ADMIN_SESSION_SECRET) ||
    `${sanitizeEnv(env.ADMIN_PASSCODE)}::${sanitizeEnv(env.SUPABASE_KEY)}::cf_studio_v1`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawSecret));
  return crypto.subtle.importKey('raw', digest, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function signToken(env: CfEnv, payloadObj: Record<string, unknown>): Promise<string> {
  const key = await getHmacKey(env);
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

async function verifyToken<T extends Record<string, unknown>>(
  env: CfEnv,
  token: string
): Promise<T | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const key = await getHmacKey(env);
    const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    const expectedSig = toBase64Url(new Uint8Array(sigBuf));
    if (!constantTimeEqual(sig, expectedSig)) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as T & {
      exp?: number;
    };
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeGrade(raw: unknown): GradeId {
  const clean = String(raw || 'g4').trim().toLowerCase() as GradeId;
  return ALL_GRADES.includes(clean) ? clean : 'g4';
}

function parseGrades(raw: unknown): GradeId[] {
  let list: string[] = [];
  if (Array.isArray(raw)) list = raw.map((x) => String(x || '').trim().toLowerCase());
  else if (typeof raw === 'string') {
    list = raw
      .replace(/[{}[\]"']/g, '')
      .split(',')
      .map((x) => x.trim().toLowerCase());
  }
  const set = new Set(list);
  return ALL_GRADES.filter((g) => set.has(g));
}

function parseOptionalLimit(val: unknown): number | null {
  if (val === null || val === undefined || val === '' || val === 0) return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

function parseMaxDevices(val: unknown, fallback: number | null = 1): number | null {
  if (val === undefined) return fallback;
  if (val === null || val === '' || val === 0 || val === 'unlimited') return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.max(1, Math.floor(n)) : fallback;
}

function normalizeDeviceList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((x) => String(x || '').trim()).filter(Boolean)));
}

function normalizePlanTier(val: unknown): PlanTier {
  const clean = String(val || '').trim().toLowerCase();
  if (clean === 'eco' || clean === 'basic' || clean === 'plus' || clean === 'ultra' || clean === 'custom') {
    return clean;
  }
  return 'custom';
}

function normalizePermissions(
  raw?: Partial<SubscriberPermissions> | null,
  fallbackTier?: unknown
): SubscriberPermissions {
  const rawObj = raw && typeof raw === 'object' ? raw : {};
  const planTier = normalizePlanTier(rawObj.planTier ?? fallbackTier);
  const presetBase = planTier !== 'custom' ? PLAN_TIER_PRESETS[planTier] : DEFAULT_SUBSCRIBER_PERMISSIONS;
  const maxDevices = parseMaxDevices(rawObj.maxDevices, presetBase.maxDevices ?? 1);
  const src: Partial<SubscriberPermissions> =
    planTier !== 'custom'
      ? { ...presetBase, isSuspended: Boolean(rawObj.isSuspended), maxDevices, planTier }
      : { ...presetBase, ...rawObj, maxDevices, planTier };
  const maxModelsNum = Number(src.maxModels ?? DEFAULT_SUBSCRIBER_PERMISSIONS.maxModels);
  return {
    planTier,
    isSuspended: Boolean(src.isSuspended),
    allowPdf: src.allowPdf !== false,
    allowAnswerKey: src.allowAnswerKey !== false,
    allowWord: src.allowWord !== false,
    allowPptx: src.allowPptx !== false,
    allowCustomQuestions: src.allowCustomQuestions !== false,
    allowHistory: src.allowHistory !== false,
    maxModels:
      Number.isFinite(maxModelsNum) && maxModelsNum >= 1 && maxModelsNum <= 4
        ? Math.round(maxModelsNum)
        : 4,
    maxDevices,
    examMaxQuestions: parseOptionalLimit(src.examMaxQuestions),
    revisionMaxQuestions: parseOptionalLimit(src.revisionMaxQuestions),
    pdfMaxPagesPerFile: parseOptionalLimit(src.pdfMaxPagesPerFile),
    wordMaxPagesPerFile: parseOptionalLimit(src.wordMaxPagesPerFile),
    pptxMaxSlidesPerFile: parseOptionalLimit(src.pptxMaxSlidesPerFile),
    pdfMaxExports: parseOptionalLimit(src.pdfMaxExports),
    wordMaxExports: parseOptionalLimit(src.wordMaxExports),
    pptxMaxExports: parseOptionalLimit(src.pptxMaxExports),
  };
}

function normalizeUsage(raw?: Partial<SubscriberUsage> | null): SubscriberUsage {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    pdfExportsCount: Math.max(0, Number(src.pdfExportsCount) || 0),
    wordExportsCount: Math.max(0, Number(src.wordExportsCount) || 0),
    pptxExportsCount: Math.max(0, Number(src.pptxExportsCount) || 0),
    lastExportAt: src.lastExportAt ? String(src.lastExportAt) : null,
  };
}

function makeSubKey(username: string, licenseKey: string): string {
  return `${username.trim().toLowerCase()}::${licenseKey.trim()}`;
}

function restrictBankToFirstLesson(bank: QuestionBank): QuestionBank {
  const units = Object.keys(bank || {});
  if (units.length === 0) return {};
  const u = units[0];
  const concepts = Object.keys(bank[u] || {});
  if (concepts.length === 0) return {};
  const c = concepts[0];
  const lessons = Object.keys(bank[u][c] || {});
  if (lessons.length === 0) return {};
  const l = lessons[0];
  return { [u]: { [c]: { [l]: bank[u][c][l] || [] } } };
}

function stripAnswerKeysFromBank(bank: QuestionBank): QuestionBank {
  const out: QuestionBank = {};
  for (const u of Object.keys(bank || {})) {
    out[u] = {};
    for (const c of Object.keys(bank[u] || {})) {
      out[u][c] = {};
      for (const l of Object.keys(bank[u][c] || {})) {
        const list = Array.isArray(bank[u][c][l]) ? bank[u][c][l] : [];
        out[u][c][l] = list.map((q) => ({ ...q, answer: '', answers: undefined }));
      }
    }
  }
  return out;
}

function countBankStats(bank: QuestionBank) {
  let unitsCount = 0;
  let conceptsCount = 0;
  let lessonsCount = 0;
  let questionsCount = 0;
  for (const u of Object.keys(bank || {})) {
    unitsCount++;
    for (const c of Object.keys(bank[u] || {})) {
      conceptsCount++;
      for (const l of Object.keys(bank[u][c] || {})) {
        lessonsCount++;
        const qs = bank[u][c][l];
        if (Array.isArray(qs)) questionsCount += qs.length;
      }
    }
  }
  return { unitsCount, conceptsCount, lessonsCount, questionsCount };
}

export const onRequest = async (context: { request: Request; env: CfEnv }): Promise<Response> => {
  const { request: req, env } = context;
  const url = new URL(req.url);
  const apiPath = url.pathname.replace(/^\/api/, '') || '/';

  // Origin check (strict same-origin or ALLOWED_ORIGINS)
  const origin = req.headers.get('origin');
  const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host || '').toLowerCase();
  const extraAllowed = new Set(
    sanitizeEnv(env.ALLOWED_ORIGINS)
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
      .filter(Boolean)
  );

  const corsHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Access-Control-Allow-Methods': 'POST, GET, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const originFull = origin.replace(/\/+$/, '').toLowerCase();
      const allowed =
        (reqHost && originHost === reqHost) ||
        extraAllowed.has(originHost) ||
        extraAllowed.has(originFull);
      if (!allowed) {
        return new Response(JSON.stringify({ error: 'Cross-origin API request denied.' }), {
          status: 403,
          headers: corsHeaders,
        });
      }
      corsHeaders['Access-Control-Allow-Origin'] = origin;
      corsHeaders['Vary'] = 'Origin';
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid origin.' }), {
        status: 403,
        headers: corsHeaders,
      });
    }
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: corsHeaders });

  if (apiPath.startsWith('/subscriber')) {
    const ua = req.headers.get('user-agent') || '';
    if (!ua || BOT_UA_RE.test(ua)) {
      return json({ error: 'Automated scraper access denied.' }, 403);
    }
  }

  const cleanSupabaseUrl = sanitizeSupabaseUrl(env.SUPABASE_URL);
  const cleanSupabaseKey = sanitizeEnv(env.SUPABASE_KEY);
  const cleanEdgeUrl = sanitizeEnv(env.SUPABASE_EDGE_FUNCTION_URL).replace(/\/+$/, '');
  const cleanEdgeSecret = sanitizeEnv(env.EDGE_GATEWAY_SECRET);

  const sbHeaders = (extra: Record<string, string> = {}) => ({
    apikey: cleanSupabaseKey,
    ...(cleanSupabaseKey.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${cleanSupabaseKey}` }),
    'Content-Type': 'application/json',
    ...extra,
  });

  const sbFetch = async (urlPath: string, init: RequestInit = {}) => {
    if (!cleanSupabaseUrl || !cleanSupabaseKey) {
      return new Response(
        JSON.stringify({ error: 'Supabase variables (SUPABASE_URL, SUPABASE_KEY) are not configured.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return fetch(`${cleanSupabaseUrl}${urlPath}`, {
      ...init,
      headers: { ...sbHeaders(), ...((init.headers as Record<string, string>) || {}) },
    });
  };

  const callEdgeGateway = async (action: string, payload: Record<string, unknown>) => {
    if (!cleanEdgeUrl || !/^https?:\/\//i.test(cleanEdgeUrl)) return null;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cleanEdgeSecret) headers['x-edge-secret'] = cleanEdgeSecret;
      if (origin) headers.Origin = origin;
      const resp = await fetch(cleanEdgeUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, ...payload }),
      });
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      return { ok: resp.ok, status: resp.status, data };
    } catch {
      return null;
    }
  };

  const readBody = async (): Promise<Record<string, unknown>> => {
    try {
      return (await req.json()) as Record<string, unknown>;
    } catch {
      return {};
    }
  };

  const saveMetaToSupabase = async (
    username: string,
    licenseKey: string,
    meta: { permissions: SubscriberPermissions; usage: SubscriberUsage; notes?: string; boundDevices?: string[] }
  ) => {
    const normalizedPerms = normalizePermissions(meta.permissions);
    const normalizedUsage = normalizeUsage(meta.usage);
    const finalDevices = meta.boundDevices !== undefined ? normalizeDeviceList(meta.boundDevices) : undefined;
    const permissionsPayload = {
      ...normalizedPerms,
      _usage: normalizedUsage,
      ...(finalDevices !== undefined ? { _boundDevices: finalDevices } : {}),
    };
    const patchUrl = `/rest/v1/teachers?license_key=eq.${encodeURIComponent(licenseKey)}&username=eq.${encodeURIComponent(username)}`;
    const body: Record<string, unknown> = {
      plan_tier: normalizedPerms.planTier,
      permissions: permissionsPayload,
      is_suspended: Boolean(normalizedPerms.isSuspended),
      notes: meta.notes || '',
    };
    if (finalDevices !== undefined) body.device_id = finalDevices[0] || null;
    await sbFetch(patchUrl, {
      method: 'PATCH',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify(body),
    }).catch(() => undefined);
  };

  const loadAllSubscribers = async (): Promise<SubscriberRecord[]> => {
    const byKey = new Map<
      string,
      {
        username: string;
        licenseKey: string;
        grades: Set<GradeId>;
        expiresAt: string | null;
        deviceId: string | null;
        lastUsed: string | null;
        createdAt: string | null;
        hasUnified: boolean;
        hasLegacy: boolean;
        unifiedRow?: Record<string, unknown>;
      }
    >();

    try {
      let resp = await sbFetch('/rest/v1/teachers?select=*&order=created_at.desc');
      if (resp.status === 400) resp = await sbFetch('/rest/v1/teachers?select=*');
      if (resp.ok) {
        const rows = (await resp.json()) as Record<string, unknown>[];
        for (const row of Array.isArray(rows) ? rows : []) {
          const username = String(row.username || '').trim();
          const licenseKey = String(row.license_key || '').trim();
          if (!username || !licenseKey) continue;
          const grades = parseGrades(row.subscribed_grades);
          byKey.set(makeSubKey(username, licenseKey), {
            username,
            licenseKey,
            grades: new Set(grades.length > 0 ? grades : ['g4']),
            expiresAt: row.expires_at ? String(row.expires_at) : null,
            deviceId: row.device_id ? String(row.device_id) : null,
            lastUsed: row.last_used ? String(row.last_used) : null,
            createdAt: row.created_at ? String(row.created_at) : null,
            hasUnified: true,
            hasLegacy: false,
            unifiedRow: row,
          });
        }
      }
    } catch {
      // ignore
    }

    await Promise.all(
      ALL_GRADES.map(async (grade) => {
        try {
          const resp = await sbFetch(`/rest/v1/${grade}license?select=*`);
          if (!resp.ok) return;
          const rows = (await resp.json()) as Record<string, unknown>[];
          for (const row of Array.isArray(rows) ? rows : []) {
            const username = String(row[`${grade}username`] || '').trim();
            const licenseKey = String(row[`${grade}license_key`] || '').trim();
            if (!username || !licenseKey) continue;
            const k = makeSubKey(username, licenseKey);
            const existing = byKey.get(k);
            const expiresAt = row[`${grade}expires_at`] ? String(row[`${grade}expires_at`]) : null;
            const deviceId = row[`${grade}device_id`] ? String(row[`${grade}device_id`]) : null;
            const lastUsed = row[`${grade}last_used`] ? String(row[`${grade}last_used`]) : null;
            const createdAt =
              row[`${grade}created_at`] || row.created_at
                ? String(row[`${grade}created_at`] || row.created_at)
                : null;
            if (existing) {
              existing.grades.add(grade);
              existing.hasLegacy = true;
              if (!existing.expiresAt && expiresAt) existing.expiresAt = expiresAt;
              if (!existing.deviceId && deviceId) existing.deviceId = deviceId;
              if (!existing.lastUsed && lastUsed) existing.lastUsed = lastUsed;
            } else {
              byKey.set(k, {
                username,
                licenseKey,
                grades: new Set([grade]),
                expiresAt,
                deviceId,
                lastUsed,
                createdAt,
                hasUnified: false,
                hasLegacy: true,
              });
            }
          }
        } catch {
          // ignore
        }
      })
    );

    const out: SubscriberRecord[] = [];
    for (const e of byKey.values()) {
      const dbPerm =
        e.unifiedRow?.permissions && typeof e.unifiedRow.permissions === 'object'
          ? (e.unifiedRow.permissions as Partial<SubscriberPermissions> & {
              _usage?: Partial<SubscriberUsage>;
              _boundDevices?: string[];
            })
          : null;
      const perms = normalizePermissions(
        {
          ...(dbPerm || {}),
          ...(typeof e.unifiedRow?.is_suspended === 'boolean'
            ? { isSuspended: e.unifiedRow.is_suspended }
            : {}),
        },
        e.unifiedRow?.plan_tier
      );
      const usage = normalizeUsage(dbPerm?._usage);
      const boundDevices = Array.isArray(dbPerm?._boundDevices)
        ? normalizeDeviceList(dbPerm._boundDevices)
        : e.deviceId
        ? [e.deviceId]
        : [];
      out.push({
        username: e.username,
        licenseKey: e.licenseKey,
        subscribedGrades: ALL_GRADES.filter((g) => e.grades.has(g)),
        expiresAt: e.expiresAt,
        deviceId: boundDevices[0] || null,
        boundDevices,
        lastUsed: e.lastUsed,
        createdAt: e.createdAt,
        notes: typeof e.unifiedRow?.notes === 'string' ? e.unifiedRow.notes : '',
        source: e.hasUnified && e.hasLegacy ? 'both' : e.hasUnified ? 'unified' : 'legacy',
        permissions: perms,
        usage,
      });
    }
    return out.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta || a.username.localeCompare(b.username);
    });
  };

  const fetchGradeBankRaw = async (
    grade: GradeId
  ): Promise<{
    bank: QuestionBank;
    subtitle: string;
    lastUpdated: string | null;
    source: 'unified' | 'legacy' | 'empty';
    orderManifest?: BankOrderManifest;
  }> => {
    try {
      const uResp = await sbFetch(
        `/rest/v1/question_banks?grade=eq.${encodeURIComponent(grade)}&select=data,last_updated&limit=1`
      );
      if (uResp.ok) {
        const rows = (await uResp.json()) as Record<string, unknown>[];
        if (rows?.length > 0) {
          const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
          if (parsed?.questionBank) {
            const manifest = Array.isArray(parsed.orderManifest)
              ? (parsed.orderManifest as BankOrderManifest)
              : undefined;
            const orderedBank = applyBankOrder(parsed.questionBank || {}, manifest);
            return {
              bank: orderedBank,
              subtitle: String(parsed.subtitle || '') || `${GRADE_CONFIGS[grade].labelEn} Science`,
              lastUpdated: rows[0].last_updated ? String(rows[0].last_updated) : null,
              source: 'unified',
              orderManifest: manifest || buildBankOrderManifest(orderedBank),
            };
          }
        }
      }
    } catch {
      // ignore
    }
    try {
      const resp = await sbFetch(
        `/rest/v1/${grade}question_bank?select=${grade}data,${grade}last_updated&order=${grade}last_updated.desc&limit=1`
      );
      if (resp.ok) {
        const rows = (await resp.json()) as Record<string, unknown>[];
        if (rows?.length > 0) {
          const rawData = rows[0][`${grade}data`];
          const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
          if (parsed?.questionBank) {
            const manifest = Array.isArray(parsed.orderManifest)
              ? (parsed.orderManifest as BankOrderManifest)
              : undefined;
            const orderedBank = applyBankOrder(parsed.questionBank || {}, manifest);
            return {
              bank: orderedBank,
              subtitle: String(parsed.subtitle || '') || `${GRADE_CONFIGS[grade].labelEn} Science`,
              lastUpdated: rows[0][`${grade}last_updated`]
                ? String(rows[0][`${grade}last_updated`])
                : null,
              source: 'legacy',
              orderManifest: manifest || buildBankOrderManifest(orderedBank),
            };
          }
        }
      }
    } catch {
      // ignore
    }
    if (grade === 'g4') {
      return {
        bank: SERVER_FALLBACK_BANK,
        subtitle: SERVER_FALLBACK_METADATA.subtitle,
        lastUpdated: SERVER_FALLBACK_METADATA.lastUpdated,
        source: 'empty',
        orderManifest: buildBankOrderManifest(SERVER_FALLBACK_BANK),
      };
    }
    return { bank: {}, subtitle: `${GRADE_CONFIGS[grade].labelEn} Science`, lastUpdated: null, source: 'empty' };
  };

  const resolveActiveSubscriber = async (username: string, licenseKey: string, deviceId: string) => {
    const cleanUser = username.trim();
    const cleanKey = licenseKey.trim();
    if (!cleanUser || !cleanKey) {
      return { valid: false as const, message: 'اسم المستخدم ومفتاح التفعيل مطلوبان.' };
    }
    if (!cleanSupabaseUrl || !cleanSupabaseKey) {
      return { valid: false as const, message: 'إعدادات قاعدة البيانات غير مضبوطة (SUPABASE_URL / SUPABASE_KEY).' };
    }
    const all = await loadAllSubscribers();
    const match = all.find(
      (s) =>
        s.licenseKey.trim().toLowerCase() === cleanKey.toLowerCase() &&
        s.username.trim().toLowerCase() === cleanUser.toLowerCase()
    );
    if (!match) return { valid: false as const, message: 'مفتاح التفعيل أو اسم المستخدم غير صحيح.' };
    if (match.permissions.isSuspended) {
      return { valid: false as const, suspended: true, message: 'تم إيقاف هذا الاشتراك مؤقتاً من قِبل الإدارة.' };
    }
    if (match.expiresAt && new Date() > new Date(match.expiresAt)) {
      return { valid: false as const, expired: true, message: 'انتهت مدة هذا الاشتراك. تواصل مع الإدارة للتجديد.' };
    }
    const bound = normalizeDeviceList(match.boundDevices || (match.deviceId ? [match.deviceId] : []));
    const maxDev = match.permissions.maxDevices;
    if (deviceId && !bound.includes(deviceId) && maxDev !== null && bound.length >= maxDev) {
      return {
        valid: false as const,
        deviceLimitReached: true,
        message: `تم الوصول للحد الأقصى للأجهزة المسموح بها لهذا الحساب (${bound.length}/${maxDev}).`,
      };
    }
    return { valid: true as const, subscriber: match, boundDevices: bound };
  };

  const requireAdmin = async (): Promise<boolean> => {
    const auth = req.headers.get('authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return false;
    const claims = await verifyToken<{ role?: string }>(env, token);
    return claims?.role === 'admin';
  };

  const requireSubscriber = async () => {
    const auth = req.headers.get('authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return null;
    const claims = await verifyToken<{
      role?: string;
      username?: string;
      licenseKey?: string;
      deviceId?: string;
    }>(env, token);
    if (claims?.role !== 'subscriber' || !claims.username || !claims.licenseKey) return null;
    const resolved = await resolveActiveSubscriber(
      claims.username,
      claims.licenseKey,
      String(claims.deviceId || '')
    );
    return resolved.valid ? resolved.subscriber : null;
  };

  // =========================================================================
  // ADMIN AUTH & MANAGEMENT ROUTES
  // =========================================================================
  if (apiPath === '/admin/auth/status' && req.method === 'GET') {
    const envPass = sanitizeEnv(env.ADMIN_PASSCODE);
    return json({ mode: envPass ? 'env' : 'needs_setup' });
  }

  if (apiPath === '/admin/auth/bootstrap' && req.method === 'POST') {
    const envPass = sanitizeEnv(env.ADMIN_PASSCODE);
    if (!envPass) {
      return json(
        { error: 'Set ADMIN_PASSCODE in Cloudflare Pages Environment Variables to enable admin login.' },
        409
      );
    }
    return json({ error: 'Admin passcode is already configured.' }, 409);
  }

  if (apiPath === '/admin/auth/login' && req.method === 'POST') {
    const body = await readBody();
    const passcode = String(body.passcode || '').trim();
    const envPass = sanitizeEnv(env.ADMIN_PASSCODE);
    if (!envPass) {
      return json({ error: 'ADMIN_PASSCODE is not set in Cloudflare Environment Variables.' }, 409);
    }
    if (!passcode || !constantTimeEqual(passcode, envPass)) {
      return json({ error: 'Invalid admin passcode.' }, 401);
    }
    const expiresAt = Date.now() + TOKEN_TTL_MS;
    const token = await signToken(env, { role: 'admin', exp: expiresAt });
    return json({ ok: true, token, expiresAt });
  }

  if (apiPath === '/admin/auth/change-passcode' && req.method === 'POST') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    return json({ error: 'Update ADMIN_PASSCODE inside Cloudflare Environment Variables.' }, 400);
  }

  if (apiPath === '/admin/overview' && req.method === 'GET') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const subscribers = await loadAllSubscribers();
    const now = Date.now();
    let activeSubscribers = 0;
    let expiredSubscribers = 0;
    let suspendedSubscribers = 0;
    let boundDevices = 0;
    let totalExportsLogged = 0;
    const tierCounts: Record<PlanTier, number> = { eco: 0, basic: 0, plus: 0, ultra: 0, custom: 0 };
    const subscribersPerGrade: Record<GradeId, number> = { g4: 0, g5: 0, g6: 0, g7: 0, g8: 0, g9: 0, g10: 0 };

    for (const sub of subscribers) {
      const isExpired = Boolean(sub.expiresAt && new Date(sub.expiresAt).getTime() < now);
      if (sub.permissions.isSuspended) suspendedSubscribers++;
      else if (isExpired) expiredSubscribers++;
      else activeSubscribers++;
      boundDevices += sub.boundDevices?.length ?? (sub.deviceId ? 1 : 0);
      totalExportsLogged +=
        sub.usage.pdfExportsCount + sub.usage.wordExportsCount + sub.usage.pptxExportsCount;
      const tier = sub.permissions.planTier || 'custom';
      tierCounts[tier] = (tierCounts[tier] || 0) + 1;
      for (const g of sub.subscribedGrades) subscribersPerGrade[g] = (subscribersPerGrade[g] || 0) + 1;
    }

    const gradeSummaries: BankGradeSummary[] = await Promise.all(
      ALL_GRADES.map(async (grade) => {
        const b = await fetchGradeBankRaw(grade);
        return { grade, ...countBankStats(b.bank), lastUpdated: b.lastUpdated, source: b.source };
      })
    );

    const payload: AdminOverviewData = {
      totalSubscribers: subscribers.length,
      activeSubscribers,
      expiredSubscribers,
      suspendedSubscribers,
      boundDevices,
      totalQuestions: gradeSummaries.reduce((s, g) => s + g.questionsCount, 0),
      totalExportsLogged,
      tierCounts,
      gradeSummaries,
      recentActivities: [],
      subscribersPerGrade,
    };
    return json(payload);
  }

  if (apiPath === '/admin/subscribers' && req.method === 'GET') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const subscribers = await loadAllSubscribers();
    return json({ subscribers });
  }

  if (apiPath === '/admin/subscribers' && req.method === 'POST') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const body = await readBody();
    const username = String(body.username || '').trim();
    const licenseKey = String(body.licenseKey || '').trim();
    const subscribedGrades = parseGrades(body.subscribedGrades);
    const expiresAt = body.expiresAt ? String(body.expiresAt).trim() : null;
    const notes = String(body.notes || '').trim();
    const permissions = normalizePermissions(body.permissions as Partial<SubscriberPermissions>);
    if (!username || !licenseKey || subscribedGrades.length === 0) {
      return json({ error: 'Username, licenseKey, and at least one grade are required.' }, 400);
    }
    const nowIso = new Date().toISOString();
    await sbFetch('/rest/v1/teachers?on_conflict=username,license_key', {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        username,
        license_key: licenseKey,
        subscribed_grades: subscribedGrades,
        expires_at: expiresAt,
        created_at: nowIso,
      }),
    });
    await Promise.all(
      subscribedGrades.map((grade) =>
        sbFetch(`/rest/v1/${grade}license`, {
          method: 'POST',
          headers: sbHeaders({ Prefer: 'return=minimal' }),
          body: JSON.stringify({
            [`${grade}username`]: username,
            [`${grade}license_key`]: licenseKey,
            [`${grade}expires_at`]: expiresAt,
          }),
        }).catch(() => undefined)
      )
    );
    await saveMetaToSupabase(username, licenseKey, {
      permissions,
      usage: { pdfExportsCount: 0, wordExportsCount: 0, pptxExportsCount: 0, lastExportAt: null },
      notes,
      boundDevices: [],
    });
    return json({ ok: true });
  }

  if (apiPath === '/admin/subscribers/bulk-tier' && req.method === 'POST') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const body = await readBody();
    const targetTier = normalizePlanTier(body.tier);
    if (targetTier === 'custom') return json({ error: 'Specify preset tier.' }, 400);
    const all = await loadAllSubscribers();
    let updatedCount = 0;
    for (const sub of all) {
      await saveMetaToSupabase(sub.username, sub.licenseKey, {
        permissions: {
          ...PLAN_TIER_PRESETS[targetTier],
          isSuspended: sub.permissions.isSuspended,
          maxDevices: sub.permissions.maxDevices ?? 1,
        },
        usage: sub.usage,
        notes: sub.notes,
        boundDevices: sub.boundDevices,
      });
      updatedCount++;
    }
    return json({ ok: true, tier: targetTier, updatedCount });
  }

  if (apiPath.startsWith('/admin/subscribers/') && apiPath.endsWith('/reset-usage') && req.method === 'POST') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const keyPart = apiPath.replace('/admin/subscribers/', '').replace('/reset-usage', '');
    const licenseKey = decodeURIComponent(keyPart).trim();
    const body = await readBody();
    const username = String(body.username || '').trim();
    const all = await loadAllSubscribers();
    const match = all.find((s) => s.licenseKey === licenseKey && s.username.toLowerCase() === username.toLowerCase());
    if (match) {
      await saveMetaToSupabase(match.username, match.licenseKey, {
        permissions: match.permissions,
        usage: { pdfExportsCount: 0, wordExportsCount: 0, pptxExportsCount: 0, lastExportAt: null },
        notes: match.notes,
        boundDevices: match.boundDevices,
      });
    }
    return json({ ok: true });
  }

  if (apiPath.startsWith('/admin/subscribers/') && req.method === 'PATCH') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const oldLicenseKey = decodeURIComponent(apiPath.replace('/admin/subscribers/', '')).trim();
    const body = await readBody();
    const oldUsername = String(body.oldUsername || body.username || '').trim();
    const newUsername = String(body.username || oldUsername).trim();
    const newLicenseKey = String(body.newLicenseKey || oldLicenseKey).trim();
    const subscribedGrades = parseGrades(body.subscribedGrades);
    const expiresAt =
      body.expiresAt === null || body.expiresAt === ''
        ? null
        : body.expiresAt !== undefined
        ? String(body.expiresAt)
        : undefined;
    const resetDevice = Boolean(body.resetDevice);
    const removeDeviceId = typeof body.removeDeviceId === 'string' ? body.removeDeviceId.trim() : '';

    const all = await loadAllSubscribers();
    const existing = all.find(
      (s) => s.licenseKey === oldLicenseKey && s.username.toLowerCase() === oldUsername.toLowerCase()
    );
    let nextBoundDevices = existing?.boundDevices || [];
    if (resetDevice) nextBoundDevices = [];
    else if (removeDeviceId) nextBoundDevices = nextBoundDevices.filter((d) => d !== removeDeviceId);

    const patchPayload: Record<string, unknown> = { username: newUsername, license_key: newLicenseKey };
    if (subscribedGrades.length > 0) patchPayload.subscribed_grades = subscribedGrades;
    if (expiresAt !== undefined) patchPayload.expires_at = expiresAt;
    if (resetDevice || removeDeviceId) patchPayload.device_id = nextBoundDevices[0] || null;

    await sbFetch(
      `/rest/v1/teachers?license_key=eq.${encodeURIComponent(oldLicenseKey)}&username=eq.${encodeURIComponent(oldUsername)}`,
      { method: 'PATCH', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify(patchPayload) }
    );

    const permissions = body.permissions
      ? normalizePermissions(body.permissions as Partial<SubscriberPermissions>)
      : existing?.permissions || DEFAULT_SUBSCRIBER_PERMISSIONS;
    await saveMetaToSupabase(newUsername, newLicenseKey, {
      permissions,
      usage: existing?.usage || { pdfExportsCount: 0, wordExportsCount: 0, pptxExportsCount: 0, lastExportAt: null },
      notes: typeof body.notes === 'string' ? body.notes.trim() : existing?.notes || '',
      boundDevices: nextBoundDevices,
    });
    return json({ ok: true, boundDevices: nextBoundDevices });
  }

  if (apiPath.startsWith('/admin/subscribers/') && req.method === 'DELETE') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const licenseKey = decodeURIComponent(apiPath.replace('/admin/subscribers/', '')).trim();
    const username = (url.searchParams.get('username') || '').trim();
    const userFilter = username ? `&username=eq.${encodeURIComponent(username)}` : '';
    await sbFetch(`/rest/v1/teachers?license_key=eq.${encodeURIComponent(licenseKey)}${userFilter}`, {
      method: 'DELETE',
      headers: sbHeaders(),
    }).catch(() => undefined);
    await Promise.all(
      ALL_GRADES.map((g) =>
        sbFetch(`/rest/v1/${g}license?${g}license_key=eq.${encodeURIComponent(licenseKey)}`, {
          method: 'DELETE',
          headers: sbHeaders(),
        }).catch(() => undefined)
      )
    );
    return json({ ok: true });
  }

  if (apiPath.startsWith('/admin/banks/') && req.method === 'GET') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const grade = normalizeGrade(apiPath.replace('/admin/banks/', ''));
    const data = await fetchGradeBankRaw(grade);
    return json({ grade, ...data });
  }

  if (apiPath.startsWith('/admin/banks/') && req.method === 'PUT') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const grade = normalizeGrade(apiPath.replace('/admin/banks/', ''));
    const body = await readBody();
    const incomingBank = body.bank as QuestionBank;
    const subtitle = String(body.subtitle || '').trim() || `${GRADE_CONFIGS[grade].labelEn} Science`;
    if (!incomingBank || typeof incomingBank !== 'object' || Array.isArray(incomingBank)) {
      return json({ error: 'Valid questionBank object is required.' }, 400);
    }
    const orderManifest: BankOrderManifest = Array.isArray(body.orderManifest)
      ? (body.orderManifest as BankOrderManifest)
      : buildBankOrderManifest(incomingBank);
    const orderedBank = applyBankOrder(incomingBank, orderManifest);
    const nowIso = new Date().toISOString();
    const payload = { questionBank: orderedBank, subtitle, orderManifest };
    await sbFetch('/rest/v1/question_banks?on_conflict=grade', {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        grade,
        grade_name: `${GRADE_CONFIGS[grade].labelEn} Science`,
        grade_name_ar: GRADE_CONFIGS[grade].labelAr,
        data: payload,
        last_updated: nowIso,
      }),
    });
    return json({ ok: true, grade, lastUpdated: nowIso, ...countBankStats(orderedBank) });
  }

  if (apiPath === '/admin/activities' && req.method === 'GET') {
    if (!(await requireAdmin())) return json({ error: 'Admin authentication required.' }, 401);
    const gradeParam = String(url.searchParams.get('grade') || 'all').toLowerCase();
    const targetGrades = gradeParam === 'all' ? ALL_GRADES : [normalizeGrade(gradeParam)];
    const userFilter = String(url.searchParams.get('username') || '').trim().toLowerCase();
    const lists = await Promise.all(
      targetGrades.map(async (grade) => {
        try {
          const resp = await sbFetch(`/rest/v1/${grade}user_activities?select=*&order=${grade}created_at.desc&limit=40`);
          if (!resp.ok) return [] as AdminActivityItem[];
          const rows = (await resp.json()) as Record<string, unknown>[];
          return (Array.isArray(rows) ? rows : []).map((row) => ({
            grade,
            userId: String(row[`${grade}user_id`] || ''),
            activityType: String(row[`${grade}activity_type`] || ''),
            details:
              row[`${grade}activity_details`] && typeof row[`${grade}activity_details`] === 'object'
                ? (row[`${grade}activity_details`] as Record<string, unknown>)
                : {},
            deviceId: row[`${grade}device_id`] ? String(row[`${grade}device_id`]) : null,
            licenseKey: row[`${grade}license_key`] ? String(row[`${grade}license_key`]) : null,
            createdAt: String(row[`${grade}created_at`] || ''),
          }));
        } catch {
          return [] as AdminActivityItem[];
        }
      })
    );
    let merged = lists.flat().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (userFilter) merged = merged.filter((x) => x.userId.toLowerCase().includes(userFilter));
    return json({ activities: merged.slice(0, 120) });
  }

  // =========================================================================
  // SUBSCRIBER AUTH, BANK & DATA ROUTES
  // =========================================================================
  if ((apiPath === '/subscriber/login' || apiPath === '/subscriber/permissions') && req.method === 'POST') {
    const body = await readBody();
    const username = String(body.username || '').trim();
    const licenseKey = String(body.licenseKey || '').trim();
    const deviceId = String(body.deviceId || '').trim();
    const action = apiPath === '/subscriber/login' ? 'login' : 'permissions';

    const gw = await callEdgeGateway(action, { username, licenseKey, deviceId });
    if (gw) {
      if (!gw.data?.valid) return json(gw.data, gw.status === 200 ? 200 : gw.status);
      const token = await signToken(env, {
        role: 'subscriber',
        username: String(gw.data.canonicalUsername || username),
        licenseKey,
        deviceId,
        exp: Date.now() + TOKEN_TTL_MS,
      });
      return json({ ...gw.data, token });
    }

    const resolved = await resolveActiveSubscriber(username, licenseKey, deviceId);
    if (!resolved.valid) {
      return json({
        valid: false,
        suspended: Boolean(resolved.suspended),
        expired: Boolean(resolved.expired),
        deviceLimitReached: Boolean(resolved.deviceLimitReached),
        message: resolved.message,
      });
    }
    const nextBound = [...resolved.boundDevices];
    if (deviceId && !nextBound.includes(deviceId)) {
      nextBound.push(deviceId);
      await saveMetaToSupabase(resolved.subscriber.username, resolved.subscriber.licenseKey, {
        permissions: resolved.subscriber.permissions,
        usage: resolved.subscriber.usage,
        notes: resolved.subscriber.notes,
        boundDevices: nextBound,
      });
    }
    const token = await signToken(env, {
      role: 'subscriber',
      username: resolved.subscriber.username,
      licenseKey: resolved.subscriber.licenseKey,
      deviceId,
      exp: Date.now() + TOKEN_TTL_MS,
    });
    return json({
      valid: true,
      token,
      allowedGrades: resolved.subscriber.subscribedGrades,
      canonicalUsername: resolved.subscriber.username,
      expiresAt: resolved.subscriber.expiresAt,
      permissions: resolved.subscriber.permissions,
      usage: resolved.subscriber.usage,
      boundDevices: nextBound,
    });
  }

  if (apiPath === '/subscriber/logout-device' && req.method === 'POST') {
    const body = await readBody();
    const username = String(body.username || '').trim();
    const licenseKey = String(body.licenseKey || '').trim();
    const deviceId = String(body.deviceId || '').trim();
    if (!username || !licenseKey || !deviceId) return json({ ok: true });
    const gw = await callEdgeGateway('logout-device', { username, licenseKey, deviceId });
    if (gw) return json(gw.data, gw.status);
    const all = await loadAllSubscribers();
    const match = all.find((s) => s.licenseKey === licenseKey && s.username.toLowerCase() === username.toLowerCase());
    if (match) {
      const nextBound = (match.boundDevices || []).filter((d) => d !== deviceId);
      await saveMetaToSupabase(match.username, match.licenseKey, {
        permissions: match.permissions,
        usage: match.usage,
        notes: match.notes,
        boundDevices: nextBound,
      });
    }
    return json({ ok: true });
  }

  if (apiPath === '/subscriber/bank' && req.method === 'POST') {
    const body = await readBody();
    const isDemo = Boolean(body.isDemo);
    if (isDemo) {
      const gw = await callEdgeGateway('bank', { grade: 'g7', isDemo: true });
      if (gw && gw.ok && gw.data?.bank) {
        const orderedGw = applyBankOrder(
          gw.data.bank as QuestionBank,
          gw.data.orderManifest as BankOrderManifest | undefined
        );
        return json({
          ...gw.data,
          bank: orderedGw,
          orderManifest: gw.data.orderManifest || buildBankOrderManifest(orderedGw),
        });
      }
      const raw = await fetchGradeBankRaw('g7');
      const restricted = restrictBankToFirstLesson(raw.bank);
      return json({
        bank: restricted,
        orderManifest: buildBankOrderManifest(restricted),
        subtitle: raw.subtitle,
        lastUpdated: raw.lastUpdated || new Date().toLocaleDateString(),
        source: raw.source === 'empty' ? 'embedded' : 'supabase',
      });
    }
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Valid subscriber authorization required.' }, 401);
    const grade = normalizeGrade(body.grade);
    if (!sub.subscribedGrades.includes(grade)) return json({ error: 'Grade not included.' }, 403);
    const gw = await callEdgeGateway('bank', {
      grade,
      isDemo: false,
      username: sub.username,
      licenseKey: sub.licenseKey,
      deviceId: sub.deviceId || '',
    });
    if (gw) {
      if (gw.ok && gw.data?.bank) {
        const orderedGw = applyBankOrder(
          gw.data.bank as QuestionBank,
          gw.data.orderManifest as BankOrderManifest | undefined
        );
        return json(
          {
            ...gw.data,
            bank: orderedGw,
            orderManifest: gw.data.orderManifest || buildBankOrderManifest(orderedGw),
          },
          gw.status
        );
      }
      return json(gw.data, gw.status);
    }
    const raw = await fetchGradeBankRaw(grade);
    const safeBank = sub.permissions.allowAnswerKey ? raw.bank : stripAnswerKeysFromBank(raw.bank);
    return json({
      bank: safeBank,
      orderManifest: raw.orderManifest || buildBankOrderManifest(safeBank),
      subtitle: raw.subtitle,
      lastUpdated: raw.lastUpdated || new Date().toLocaleDateString(),
      source: raw.source === 'empty' ? 'embedded' : 'supabase',
    });
  }

  if (apiPath === '/subscriber/track-export' && req.method === 'POST') {
    const body = await readBody();
    const username = String(body.username || '').trim();
    const licenseKey = String(body.licenseKey || '').trim();
    const deviceId = String(body.deviceId || '').trim();
    const format = String(body.format || '').trim().toLowerCase();
    const exportKind = String(body.exportKind || 'exam').trim().toLowerCase();
    const countValue = Number(body.countValue) || 1;
    const editionMode = body.editionMode === 'revision' ? 'revision' : 'exam';
    const questionCount = Number(body.questionCount) || 0;
    if (!['pdf', 'docx', 'pptx'].includes(format)) return json({ error: 'Invalid export format.' }, 400);

    const resolved = await resolveActiveSubscriber(username, licenseKey, deviceId);
    if (!resolved.valid) {
      return json({ errorCode: 'SUBSCRIPTION_BLOCKED', messageAr: resolved.message, messageEn: resolved.message }, 403);
    }
    const sub = resolved.subscriber;
    const p = sub.permissions;
    const u = { ...sub.usage };
    const qCap = editionMode === 'revision' ? p.revisionMaxQuestions : p.examMaxQuestions;
    if (qCap !== null && questionCount > qCap) {
      return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `الحد الأقصى للأسئلة: ${qCap}`, messageEn: `Max questions: ${qCap}` }, 403);
    }
    if (format === 'pdf') {
      if (!p.allowPdf) return json({ errorCode: 'PERMISSION_DENIED', messageAr: 'تصدير PDF غير مسموح.' }, 403);
      if (exportKind !== 'exam' && !p.allowAnswerKey) return json({ errorCode: 'PERMISSION_DENIED', messageAr: 'نموذج الإجابة غير متاح في باقة Eco.' }, 403);
      if (p.pdfMaxPagesPerFile !== null && countValue > p.pdfMaxPagesPerFile) return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `الحد الأقصى لصفحات PDF: ${p.pdfMaxPagesPerFile}` }, 403);
      if (p.pdfMaxExports !== null && u.pdfExportsCount >= p.pdfMaxExports) return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `تم استهلاك حد تصدير PDF (${p.pdfMaxExports})` }, 403);
      u.pdfExportsCount += 1;
    } else if (format === 'docx') {
      if (!p.allowWord) return json({ errorCode: 'PERMISSION_DENIED', messageAr: 'تصدير Word غير مسموح.' }, 403);
      if (p.wordMaxPagesPerFile !== null && countValue > p.wordMaxPagesPerFile) return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `الحد الأقصى لصفحات Word: ${p.wordMaxPagesPerFile}` }, 403);
      if (p.wordMaxExports !== null && u.wordExportsCount >= p.wordMaxExports) return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `تم استهلاك حد تصدير Word (${p.wordMaxExports})` }, 403);
      u.wordExportsCount += 1;
    } else if (format === 'pptx') {
      if (!p.allowPptx) return json({ errorCode: 'PERMISSION_DENIED', messageAr: 'تصدير PowerPoint غير مسموح.' }, 403);
      if (p.pptxMaxSlidesPerFile !== null && countValue > p.pptxMaxSlidesPerFile) return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `الحد الأقصى لشرائح PPTX: ${p.pptxMaxSlidesPerFile}` }, 403);
      if (p.pptxMaxExports !== null && u.pptxExportsCount >= p.pptxMaxExports) return json({ errorCode: 'LIMIT_EXCEEDED', messageAr: `تم استهلاك حد تصدير PPTX (${p.pptxMaxExports})` }, 403);
      u.pptxExportsCount += 1;
    }
    u.lastExportAt = new Date().toISOString();
    await saveMetaToSupabase(sub.username, sub.licenseKey, { permissions: p, usage: u, notes: sub.notes, boundDevices: sub.boundDevices });
    return json({ ok: true, usage: u });
  }

  if (apiPath === '/subscriber/activity' && req.method === 'POST') {
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Unauthorized' }, 401);
    const body = await readBody();
    const grade = normalizeGrade(body.grade);
    const activityType = String(body.activityType || '').trim().slice(0, 80);
    if (!activityType) return json({ ok: true });
    await sbFetch(`/rest/v1/${grade}user_activities`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify({
        [`${grade}user_id`]: sub.username,
        [`${grade}activity_type`]: activityType,
        [`${grade}activity_details`]: body.details && typeof body.details === 'object' ? body.details : {},
        [`${grade}device_id`]: String(body.deviceId || sub.deviceId || 'web').slice(0, 120),
        [`${grade}license_key`]: sub.licenseKey,
        [`${grade}ip_address`]: String(req.headers.get('cf-connecting-ip') || 'cloudflare').slice(0, 80),
        [`${grade}user_agent`]: String(req.headers.get('user-agent') || '').slice(0, 250),
        [`${grade}created_at`]: new Date().toISOString(),
      }),
    }).catch(() => undefined);
    return json({ ok: true });
  }

  if (apiPath === '/subscriber/custom-questions/load' && req.method === 'POST') {
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Unauthorized' }, 401);
    const body = await readBody();
    const grade = normalizeGrade(body.grade);
    if (!sub.subscribedGrades.includes(grade)) return json({ error: 'Grade not included.' }, 403);
    const resp = await sbFetch(`/rest/v1/${grade}custom_questions?${grade}user_id=eq.${encodeURIComponent(sub.username)}&select=*`);
    if (!resp.ok) return json({ error: 'Failed to load custom questions.' }, 502);
    const data = (await resp.json()) as Record<string, unknown>[];
    const questions = data?.length > 0 && Array.isArray(data[0][`${grade}questions`]) ? data[0][`${grade}questions`] : [];
    return json({ questions });
  }

  if (apiPath === '/subscriber/custom-questions/save' && req.method === 'POST') {
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Unauthorized' }, 401);
    if (!sub.permissions.allowCustomQuestions) return json({ error: 'Disabled for your plan.' }, 403);
    const body = await readBody();
    const grade = normalizeGrade(body.grade);
    if (!sub.subscribedGrades.includes(grade)) return json({ error: 'Grade not included.' }, 403);
    const questions = Array.isArray(body.questions) ? body.questions : null;
    if (!questions) return json({ error: 'Questions array required.' }, 400);
    const resp = await sbFetch(`/rest/v1/${grade}custom_questions?${grade}user_id=eq.${encodeURIComponent(sub.username)}`, {
      method: 'PATCH',
      headers: sbHeaders({ Prefer: 'return=representation' }),
      body: JSON.stringify({ [`${grade}questions`]: questions, [`${grade}updated_at`]: new Date().toISOString() }),
    });
    if (resp.ok) {
      const updated = (await resp.json().catch(() => [])) as unknown[];
      if (Array.isArray(updated) && updated.length === 0) {
        const ins = await sbFetch(`/rest/v1/${grade}custom_questions`, {
          method: 'POST',
          headers: sbHeaders(),
          body: JSON.stringify({ [`${grade}user_id`]: sub.username, [`${grade}questions`]: questions, [`${grade}updated_at`]: new Date().toISOString() }),
        });
        return json({ ok: ins.ok });
      }
      return json({ ok: true });
    }
    return json({ error: 'Failed to save.' }, 502);
  }

  if (apiPath === '/subscriber/history/load' && req.method === 'POST') {
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Unauthorized' }, 401);
    const body = await readBody();
    const grade = normalizeGrade(body.grade);
    if (!sub.subscribedGrades.includes(grade)) return json({ error: 'Grade not included.' }, 403);
    const resp = await sbFetch(`/rest/v1/${grade}exam_history?${grade}user_id=eq.${encodeURIComponent(sub.username)}&order=${grade}created_at.desc&limit=15`);
    if (!resp.ok) return json({ error: 'Failed to load history.' }, 502);
    const data = (await resp.json()) as Record<string, unknown>[];
    const entries = (Array.isArray(data) ? data : []).map((r) => r[`${grade}history`]).filter((e) => Boolean(e && typeof e === 'object' && 'id' in (e as object)));
    return json({ entries });
  }

  if (apiPath === '/subscriber/history/add' && req.method === 'POST') {
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Unauthorized' }, 401);
    if (!sub.permissions.allowHistory) return json({ error: 'History disabled.' }, 403);
    const body = await readBody();
    const grade = normalizeGrade(body.grade);
    if (!sub.subscribedGrades.includes(grade)) return json({ error: 'Grade not included.' }, 403);
    if (!body.entry || typeof body.entry !== 'object') return json({ error: 'Valid entry required.' }, 400);
    const resp = await sbFetch(`/rest/v1/${grade}exam_history`, {
      method: 'POST',
      headers: sbHeaders(),
      body: JSON.stringify({ [`${grade}user_id`]: sub.username, [`${grade}history`]: body.entry, [`${grade}created_at`]: new Date().toISOString() }),
    });
    return json({ ok: resp.ok });
  }

  if (apiPath === '/subscriber/history/clear' && req.method === 'POST') {
    const sub = await requireSubscriber();
    if (!sub) return json({ error: 'Unauthorized' }, 401);
    const body = await readBody();
    const grade = normalizeGrade(body.grade);
    if (!sub.subscribedGrades.includes(grade)) return json({ error: 'Grade not included.' }, 403);
    const resp = await sbFetch(`/rest/v1/${grade}exam_history?${grade}user_id=eq.${encodeURIComponent(sub.username)}`, { method: 'DELETE' });
    return json({ ok: resp.ok });
  }

  return json({ error: 'API route not found.' }, 404);
};
