// Supabase Edge Function: exam-gateway
// Protects question banks, license keys, and subscription quotas behind Service Role + RLS.
// Deploy via Supabase CLI: supabase functions deploy exam-gateway --no-verify-jwt

const ALL_GRADES = ['g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10'] as const;
type GradeId = (typeof ALL_GRADES)[number];
type PlanTier = 'eco' | 'basic' | 'plus' | 'ultra' | 'custom';

interface SubscriberPermissions {
  planTier: PlanTier;
  isSuspended: boolean;
  allowPdf: boolean;
  allowAnswerKey: boolean;
  allowWord: boolean;
  allowPptx: boolean;
  allowCustomQuestions: boolean;
  allowHistory: boolean;
  maxModels: number;
  maxDevices: number | null;
  examMaxQuestions: number | null;
  revisionMaxQuestions: number | null;
  pdfMaxPagesPerFile: number | null;
  wordMaxPagesPerFile: number | null;
  pptxMaxSlidesPerFile: number | null;
  pdfMaxExports: number | null;
  wordMaxExports: number | null;
  pptxMaxExports: number | null;
}

interface SubscriberUsage {
  pdfExportsCount: number;
  wordExportsCount: number;
  pptxExportsCount: number;
  lastExportAt?: string | null;
}

const PLAN_TIER_PRESETS: Record<Exclude<PlanTier, 'custom'>, Omit<SubscriberPermissions, 'isSuspended'>> = {
  eco: {
    planTier: 'eco',
    allowPdf: true,
    allowAnswerKey: false,
    allowWord: false,
    allowPptx: false,
    allowCustomQuestions: false,
    allowHistory: false,
    maxModels: 1,
    maxDevices: 1,
    examMaxQuestions: 20,
    revisionMaxQuestions: 20,
    pdfMaxPagesPerFile: null,
    wordMaxPagesPerFile: null,
    pptxMaxSlidesPerFile: null,
    pdfMaxExports: null,
    wordMaxExports: null,
    pptxMaxExports: null,
  },
  basic: {
    planTier: 'basic',
    allowPdf: true,
    allowAnswerKey: true,
    allowWord: false,
    allowPptx: false,
    allowCustomQuestions: false,
    allowHistory: false,
    maxModels: 2,
    maxDevices: 1,
    examMaxQuestions: 25,
    revisionMaxQuestions: 25,
    pdfMaxPagesPerFile: null,
    wordMaxPagesPerFile: null,
    pptxMaxSlidesPerFile: null,
    pdfMaxExports: null,
    wordMaxExports: null,
    pptxMaxExports: null,
  },
  plus: {
    planTier: 'plus',
    allowPdf: true,
    allowAnswerKey: true,
    allowWord: true,
    allowPptx: false,
    allowCustomQuestions: false,
    allowHistory: true,
    maxModels: 4,
    maxDevices: 1,
    examMaxQuestions: 40,
    revisionMaxQuestions: 80,
    pdfMaxPagesPerFile: null,
    wordMaxPagesPerFile: null,
    pptxMaxSlidesPerFile: null,
    pdfMaxExports: null,
    wordMaxExports: null,
    pptxMaxExports: null,
  },
  ultra: {
    planTier: 'ultra',
    allowPdf: true,
    allowAnswerKey: true,
    allowWord: true,
    allowPptx: true,
    allowCustomQuestions: true,
    allowHistory: true,
    maxModels: 4,
    maxDevices: 1,
    examMaxQuestions: 80,
    revisionMaxQuestions: 300,
    pdfMaxPagesPerFile: null,
    wordMaxPagesPerFile: null,
    pptxMaxSlidesPerFile: null,
    pdfMaxExports: null,
    wordMaxExports: null,
    pptxMaxExports: null,
  },
};

const DEFAULT_PERMS: SubscriberPermissions = {
  planTier: 'custom',
  isSuspended: false,
  allowPdf: true,
  allowAnswerKey: true,
  allowWord: true,
  allowPptx: true,
  allowCustomQuestions: true,
  allowHistory: true,
  maxModels: 4,
  maxDevices: 1,
  examMaxQuestions: null,
  revisionMaxQuestions: null,
  pdfMaxPagesPerFile: null,
  wordMaxPagesPerFile: null,
  pptxMaxSlidesPerFile: null,
  pdfMaxExports: null,
  wordMaxExports: null,
  pptxMaxExports: null,
};

const RATE_WINDOW_MS = 5 * 60 * 1000;
const rateMap = new Map<string, number[]>();

function isRateLimited(ip: string, action: string, maxReq = 40): boolean {
  const now = Date.now();
  const key = `${action}:${ip}`;
  const list = (rateMap.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= maxReq) {
    rateMap.set(key, list);
    return true;
  }
  list.push(now);
  rateMap.set(key, list);
  return false;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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

function normalizePermissions(
  raw?: Partial<SubscriberPermissions> | null,
  fallbackTier?: unknown
): SubscriberPermissions {
  const rawObj = raw && typeof raw === 'object' ? raw : {};
  const tierRaw = String(rawObj.planTier ?? fallbackTier ?? 'custom').trim().toLowerCase();
  const planTier: PlanTier =
    tierRaw === 'eco' || tierRaw === 'basic' || tierRaw === 'plus' || tierRaw === 'ultra'
      ? tierRaw
      : 'custom';
  const base = planTier !== 'custom' ? PLAN_TIER_PRESETS[planTier] : DEFAULT_PERMS;
  const maxDevices = parseMaxDevices(rawObj.maxDevices, base.maxDevices ?? 1);
  const src: Partial<SubscriberPermissions> =
    planTier !== 'custom'
      ? { ...base, isSuspended: Boolean(rawObj.isSuspended), maxDevices, planTier }
      : { ...base, ...rawObj, maxDevices, planTier };
  const maxModelsNum = Number(src.maxModels ?? 4);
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

function normalizeDeviceList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((x) => String(x || '').trim()).filter(Boolean)));
}

type QuestionBank = Record<string, Record<string, Record<string, Record<string, unknown>[]>>>;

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

Deno.serve(async (req: Request) => {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  const expectedEdgeSecret = (Deno.env.get('EDGE_GATEWAY_SECRET') || '').trim();
  const allowedOriginsEnv = (Deno.env.get('ALLOWED_ORIGINS') || '').trim();

  const allowedOrigins = new Set(
    allowedOriginsEnv
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
      .filter(Boolean)
  );

  const origin = (req.headers.get('origin') || '').replace(/\/+$/, '');
  const originAllowed =
    !origin || allowedOrigins.size === 0 || allowedOrigins.has(origin.toLowerCase());

  const corsHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    ...(origin && originAllowed ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-edge-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (req.method === 'OPTIONS') {
    if (!originAllowed) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
      status: 405,
      headers: corsHeaders,
    });
  }

  // Optional shared secret when invoked behind Express / Cloudflare backend
  let hasValidEdgeSecret = false;
  if (expectedEdgeSecret) {
    const providedSecret = (req.headers.get('x-edge-secret') || '').trim();
    if (!providedSecret || !constantTimeEqual(providedSecret, expectedEdgeSecret)) {
      return new Response(JSON.stringify({ error: 'Gateway authentication failed.' }), {
        status: 401,
        headers: corsHeaders,
      });
    }
    hasValidEdgeSecret = true;
  }

  const isLocalOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  if (!originAllowed && !(hasValidEdgeSecret && isLocalOrigin)) {
    return new Response(JSON.stringify({ error: 'Origin denied.' }), {
      status: 403,
      headers: corsHeaders,
    });
  }

  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Edge gateway database configuration missing.' }), {
      status: 500,
      headers: corsHeaders,
    });
  }

  const clientIp =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('cf-connecting-ip') ||
    'unknown';

  const sbHeaders = (extra: Record<string, string> = {}) => ({
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    ...extra,
  });

  const sbFetch = (path: string, init: RequestInit = {}) =>
    fetch(`${supabaseUrl}${path}`, {
      ...init,
      headers: { ...sbHeaders(), ...((init.headers as Record<string, string>) || {}) },
    });

  const jsonResp = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: corsHeaders });

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || '').trim();

    if (isRateLimited(clientIp, action || 'default', action === 'bank' ? 30 : 40)) {
      return jsonResp({ valid: false, error: 'Too many requests. Please slow down.' }, 429);
    }

    const resolveSubscriber = async (username: string, licenseKey: string, deviceId: string) => {
      const cleanUser = username.trim();
      const cleanKey = licenseKey.trim();
      if (!cleanUser || !cleanKey) {
        return { valid: false as const, message: 'اسم المستخدم ومفتاح التفعيل مطلوبان.' };
      }

      // 1. Check unified teachers table
      const tResp = await sbFetch(
        `/rest/v1/teachers?license_key=eq.${encodeURIComponent(cleanKey)}&select=*`
      );
      let row: Record<string, unknown> | null = null;
      let grades: GradeId[] = [];
      let expiresAt: string | null = null;
      let canonicalUser = cleanUser;

      if (tResp.ok) {
        const rows = (await tResp.json()) as Record<string, unknown>[];
        const found = (rows || []).find(
          (r) => String(r.username || '').trim().toLowerCase() === cleanUser.toLowerCase()
        );
        if (found) {
          row = found;
          canonicalUser = String(found.username || cleanUser).trim();
          grades = parseGrades(found.subscribed_grades);
          expiresAt = found.expires_at ? String(found.expires_at) : null;
        }
      }

      // 2. Fallback to legacy grade license tables
      if (!row) {
        const legacyGrades: GradeId[] = [];
        let legacyDev: string | null = null;
        for (const g of ALL_GRADES) {
          const r = await sbFetch(
            `/rest/v1/${g}license?${g}license_key=eq.${encodeURIComponent(cleanKey)}&select=*`
          );
          if (!r.ok) continue;
          const rows = (await r.json()) as Record<string, unknown>[];
          const found = (rows || []).find(
            (x) => String(x[`${g}username`] || '').trim().toLowerCase() === cleanUser.toLowerCase()
          );
          if (found) {
            legacyGrades.push(g);
            canonicalUser = String(found[`${g}username`] || cleanUser).trim();
            if (!expiresAt && found[`${g}expires_at`]) {
              expiresAt = String(found[`${g}expires_at`]);
            }
            if (!legacyDev && found[`${g}device_id`]) {
              legacyDev = String(found[`${g}device_id`]);
            }
          }
        }
        if (legacyGrades.length > 0) {
          grades = legacyGrades;
          row = { username: canonicalUser, license_key: cleanKey, device_id: legacyDev };
        }
      }

      if (!row) {
        return { valid: false as const, message: 'مفتاح التفعيل أو اسم المستخدم غير صحيح.' };
      }

      const rawPerm =
        row.permissions && typeof row.permissions === 'object'
          ? (row.permissions as Partial<SubscriberPermissions> & {
              _usage?: Partial<SubscriberUsage>;
              _boundDevices?: string[];
            })
          : {};

      const perms = normalizePermissions(
        {
          ...rawPerm,
          ...(typeof row.is_suspended === 'boolean' ? { isSuspended: row.is_suspended } : {}),
        },
        row.plan_tier
      );
      const usage = normalizeUsage(rawPerm._usage);

      if (perms.isSuspended) {
        return {
          valid: false as const,
          suspended: true,
          message: 'تم إيقاف هذا الاشتراك مؤقتاً من قِبل الإدارة.',
        };
      }
      if (expiresAt && new Date() > new Date(expiresAt)) {
        return {
          valid: false as const,
          expired: true,
          message: 'انتهت مدة هذا الاشتراك. تواصل مع الإدارة للتجديد.',
        };
      }

      const bound = normalizeDeviceList(
        Array.isArray(rawPerm._boundDevices)
          ? rawPerm._boundDevices
          : row.device_id
          ? [String(row.device_id)]
          : []
      );
      if (deviceId && !bound.includes(deviceId) && perms.maxDevices !== null && bound.length >= perms.maxDevices) {
        return {
          valid: false as const,
          deviceLimitReached: true,
          message: `تم الوصول للحد الأقصى للأجهزة المسموح بها (${bound.length}/${perms.maxDevices}).`,
        };
      }

      return {
        valid: true as const,
        canonicalUsername: canonicalUser,
        licenseKey: cleanKey,
        subscribedGrades: grades.length > 0 ? grades : (['g4'] as GradeId[]),
        expiresAt,
        permissions: perms,
        usage,
        boundDevices: bound,
      };
    };

    const syncDevicesAndMeta = async (
      username: string,
      licenseKey: string,
      permissions: SubscriberPermissions,
      usage: SubscriberUsage,
      boundDevices: string[]
    ) => {
      const nowIso = new Date().toISOString();
      const primaryDev = boundDevices[0] || null;
      await sbFetch(
        `/rest/v1/teachers?license_key=eq.${encodeURIComponent(licenseKey)}&username=eq.${encodeURIComponent(username)}`,
        {
          method: 'PATCH',
          headers: sbHeaders({ Prefer: 'return=minimal' }),
          body: JSON.stringify({
            device_id: primaryDev,
            last_used: nowIso,
            plan_tier: permissions.planTier,
            permissions: {
              ...permissions,
              _usage: usage,
              _boundDevices: boundDevices,
            },
          }),
        }
      ).catch(() => undefined);
    };

    if (action === 'login' || action === 'permissions') {
      const username = String(body.username || '').trim();
      const licenseKey = String(body.licenseKey || '').trim();
      const deviceId = String(body.deviceId || '').trim();
      const res = await resolveSubscriber(username, licenseKey, deviceId);
      if (!res.valid) {
        return jsonResp({
          valid: false,
          suspended: Boolean(res.suspended),
          expired: Boolean(res.expired),
          deviceLimitReached: Boolean(res.deviceLimitReached),
          message: res.message,
        });
      }
      const nextBound = [...res.boundDevices];
      if (deviceId && !nextBound.includes(deviceId)) {
        nextBound.push(deviceId);
        await syncDevicesAndMeta(
          res.canonicalUsername,
          res.licenseKey,
          res.permissions,
          res.usage,
          nextBound
        );
      }
      return jsonResp({
        valid: true,
        allowedGrades: res.subscribedGrades,
        canonicalUsername: res.canonicalUsername,
        expiresAt: res.expiresAt,
        permissions: res.permissions,
        usage: res.usage,
        boundDevices: nextBound,
      });
    }

    if (action === 'logout-device') {
      const username = String(body.username || '').trim();
      const licenseKey = String(body.licenseKey || '').trim();
      const deviceId = String(body.deviceId || '').trim();
      const res = await resolveSubscriber(username, licenseKey, '');
      if (res.valid && deviceId) {
        const nextBound = res.boundDevices.filter((d) => d !== deviceId);
        await syncDevicesAndMeta(
          res.canonicalUsername,
          res.licenseKey,
          res.permissions,
          res.usage,
          nextBound
        );
      }
      return jsonResp({ ok: true });
    }

    if (action === 'bank') {
      const isDemo = Boolean(body.isDemo);
      const grade: GradeId = isDemo ? 'g7' : normalizeGrade(body.grade);

      if (!isDemo) {
        const res = await resolveSubscriber(
          String(body.username || ''),
          String(body.licenseKey || ''),
          String(body.deviceId || '')
        );
        if (!res.valid) {
          return jsonResp({ error: res.message }, 403);
        }
        if (!res.subscribedGrades.includes(grade)) {
          return jsonResp({ error: 'Grade not included in subscription.' }, 403);
        }

        let bank: QuestionBank = {};
        let subtitle = `${grade.toUpperCase()} Science`;
        let lastUpdated = new Date().toLocaleDateString();

        const uResp = await sbFetch(
          `/rest/v1/question_banks?grade=eq.${encodeURIComponent(grade)}&select=data,last_updated&limit=1`
        );
        if (uResp.ok) {
          const rows = (await uResp.json()) as Record<string, unknown>[];
          if (rows?.length > 0) {
            const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
            if (parsed?.questionBank) {
              bank = parsed.questionBank;
              subtitle = String(parsed.subtitle || subtitle);
              lastUpdated = rows[0].last_updated ? String(rows[0].last_updated) : lastUpdated;
            }
          }
        }

        if (Object.keys(bank).length === 0) {
          const lResp = await sbFetch(
            `/rest/v1/${grade}question_bank?select=${grade}data,${grade}last_updated&order=${grade}last_updated.desc&limit=1`
          );
          if (lResp.ok) {
            const rows = (await lResp.json()) as Record<string, unknown>[];
            if (rows?.length > 0) {
              const rawD = rows[0][`${grade}data`];
              const parsed = typeof rawD === 'string' ? JSON.parse(rawD) : rawD;
              if (parsed?.questionBank) {
                bank = parsed.questionBank;
                subtitle = String(parsed.subtitle || subtitle);
                lastUpdated = rows[0][`${grade}last_updated`]
                  ? String(rows[0][`${grade}last_updated`])
                  : lastUpdated;
              }
            }
          }
        }

        const safeBank = res.permissions.allowAnswerKey ? bank : stripAnswerKeysFromBank(bank);
        return jsonResp({
          bank: safeBank,
          subtitle,
          lastUpdated,
          source: Object.keys(safeBank).length > 0 ? 'supabase' : 'embedded',
        });
      }

      // Demo: strictly Grade 7 Lesson 1
      let demoBank: QuestionBank = {};
      let subtitle = 'Prep 1 Science (Demo)';
      let lastUpdated = new Date().toLocaleDateString();
      const uResp = await sbFetch(`/rest/v1/question_banks?grade=eq.g7&select=data,last_updated&limit=1`);
      if (uResp.ok) {
        const rows = (await uResp.json()) as Record<string, unknown>[];
        if (rows?.length > 0) {
          const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
          if (parsed?.questionBank) {
            demoBank = restrictBankToFirstLesson(parsed.questionBank);
            subtitle = String(parsed.subtitle || subtitle);
            lastUpdated = rows[0].last_updated ? String(rows[0].last_updated) : lastUpdated;
          }
        }
      }
      return jsonResp({ bank: demoBank, subtitle, lastUpdated, source: 'supabase' });
    }

    return jsonResp({ error: 'Unknown gateway action.' }, 400);
  } catch (err) {
    console.error('[exam-gateway] Error:', err);
    return jsonResp({ error: 'Gateway internal error.' }, 500);
  }
});
