import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from './src/server/firebaseAuth.ts';
import {
  buildGeminiContents,
  CORTEX_SYSTEM_INSTRUCTION,
  createGeminiClient,
  DEFAULT_CORTEX_MODEL,
  extractUrlsFromText,
  formatGeminiErrorMessage,
  mapThinkingLevel,
  parseCortexModel,
  probeModelAvailability,
  SlidingWindowRateLimiter,
  validateCortexPayload,
  withExponentialBackoff,
  type WebSourceCitation,
} from './src/server/cortexService.ts';
import {
  DirectoryService,
  type ContactSyncInputItem,
  type DiscoverabilitySetting,
} from './src/server/directoryService.ts';
import { HttpFirestoreRestStore } from './src/server/firestoreRest.ts';
import { resolveUploadedMedia, saveUploadedMedia } from './src/server/mediaService.ts';
import { GifService } from './src/server/gifService.ts';

interface AuthenticatedRequest extends Request {
  user?: VerifiedFirebaseUser;
  idToken?: string;
}

const chatLimiter = new SlidingWindowRateLimiter(25, 60_000);
const availabilityLimiter = new SlidingWindowRateLimiter(12, 60_000);
const imageLimiter = new SlidingWindowRateLimiter(8, 60_000);
const mediaLimiter = new SlidingWindowRateLimiter(20, 60_000);
const gifLimiter = new SlidingWindowRateLimiter(45, 60_000);
const activeCortexUsers = new Set<string>();
const directoryService = new DirectoryService({ store: new HttpFirestoreRestStore() });
const gifService = new GifService();

function resolveAppOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  return `${proto}://${host}`.replace(/\/$/, '');
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to continue.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    req.user = await verifyFirebaseIdToken(token);
    req.idToken = token;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid authentication session.';
    res.status(401).json({ error: message });
  }
}

function sendSse(res: Response, event: Record<string, unknown>): void {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
}

const DEFAULT_NATIVE_ORIGINS = new Set<string>([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'app://pulsechat',
]);

function normalizeOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'capacitor:' ||
      parsed.protocol === 'app:'
    ) {
      return `${parsed.protocol}//${parsed.host}`;
    }
    return null;
  } catch {
    return null;
  }
}

function getAllowedCorsOrigins(): Set<string> {
  const allowed = new Set<string>(DEFAULT_NATIVE_ORIGINS);
  const appUrlOrigin = normalizeOrigin(process.env.APP_URL);
  if (appUrlOrigin) {
    allowed.add(appUrlOrigin);
  }
  const extra = process.env.ALLOWED_ORIGINS || '';
  for (const item of extra.split(',')) {
    const normalized = normalizeOrigin(item);
    if (normalized) {
      allowed.add(normalized);
    }
  }
  return allowed;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '18mb' }));

  const allowedCorsOrigins = getAllowedCorsOrigins();
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const originHeader = req.headers.origin;
    if (originHeader) {
      const normalized = normalizeOrigin(originHeader);
      const reqHost = req.get('x-forwarded-host') || req.get('host');
      const sameHost = Boolean(
        normalized && reqHost && (normalized === `https://${reqHost}` || normalized === `http://${reqHost}`)
      );

      if (normalized && (sameHost || allowedCorsOrigins.has(normalized))) {
        res.setHeader('Access-Control-Allow-Origin', normalized);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Requested-With');
        res.setHeader('Access-Control-Max-Age', '600');
      }

      if (req.method === 'OPTIONS') {
        res.status(normalized && (sameHost || allowedCorsOrigins.has(normalized)) ? 204 : 403).end();
        return;
      }
    }

    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const key = process.env.GEMINI_API_KEY;
    res.json({
      ok: true,
      aiConfigured: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
      smsConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID?.trim() &&
          process.env.TWILIO_AUTH_TOKEN?.trim() &&
          process.env.TWILIO_FROM_NUMBER?.trim()
      ),
      gifOnlineConfigured: gifService.hasOnlineProvider(),
      service: 'PulseChat',
    });
  });

  app.post('/api/phone/request-otp', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as { phone?: unknown; defaultCountryCode?: unknown };
      const rawPhone = typeof body.phone === 'string' ? body.phone : '';
      const defaultCountryCode =
        typeof body.defaultCountryCode === 'string' ? body.defaultCountryCode : '+880';
      const result = await directoryService.requestPhoneOtp({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        rawPhone,
        defaultCountryCode,
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'OTP request failed.' });
    }
  });

  app.post('/api/phone/verify-otp', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        phone?: unknown;
        defaultCountryCode?: unknown;
        code?: unknown;
        displayName?: unknown;
        username?: unknown;
        photoURL?: unknown;
        about?: unknown;
        discoverable?: unknown;
      };
      const result = await directoryService.verifyPhoneOtp({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        rawPhone: typeof body.phone === 'string' ? body.phone : '',
        defaultCountryCode:
          typeof body.defaultCountryCode === 'string' ? body.defaultCountryCode : '+880',
        code: typeof body.code === 'string' ? body.code : '',
        profile: {
          displayName: typeof body.displayName === 'string' ? body.displayName : req.user!.name || 'PulseChat User',
          username: typeof body.username === 'string' ? body.username : undefined,
          photoURL: typeof body.photoURL === 'string' ? body.photoURL : undefined,
          about: typeof body.about === 'string' ? body.about : undefined,
          discoverable: body.discoverable === 'nobody' ? 'nobody' : 'everyone',
        },
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'OTP verification failed.' });
    }
  });

  app.post('/api/phone/bind-firebase', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const verifiedPhone = req.user?.phoneNumber;
      if (!verifiedPhone) {
        res.status(400).json({ error: 'Your active authentication token does not contain a verified phone number.' });
        return;
      }
      const body = req.body as {
        displayName?: unknown;
        username?: unknown;
        photoURL?: unknown;
        about?: unknown;
        discoverable?: unknown;
      };
      const discoverable: DiscoverabilitySetting =
        body.discoverable === 'nobody' ? 'nobody' : 'everyone';
      await directoryService.claimVerifiedPhone({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        normalizedPhone: verifiedPhone,
        profile: {
          displayName: typeof body.displayName === 'string' ? body.displayName : req.user!.name || 'PulseChat User',
          username: typeof body.username === 'string' ? body.username : undefined,
          photoURL: typeof body.photoURL === 'string' ? body.photoURL : undefined,
          about: typeof body.about === 'string' ? body.about : undefined,
          discoverable,
        },
      });
      res.json({ verified: true, normalizedPhone: verifiedPhone, discoverable });
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Could not bind phone number.' });
    }
  });

  app.post('/api/phone/sync-profile', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        displayName?: unknown;
        username?: unknown;
        photoURL?: unknown;
        about?: unknown;
        discoverable?: unknown;
      };
      const result = await directoryService.syncDirectoryProfile({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        profile: {
          displayName: typeof body.displayName === 'string' ? body.displayName : '',
          username: typeof body.username === 'string' ? body.username : undefined,
          photoURL: typeof body.photoURL === 'string' ? body.photoURL : undefined,
          about: typeof body.about === 'string' ? body.about : undefined,
          discoverable:
            body.discoverable === 'nobody'
              ? 'nobody'
              : body.discoverable === 'everyone'
                ? 'everyone'
                : undefined,
        },
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Profile sync failed.' });
    }
  });

  app.post('/api/contacts/lookup', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        phone?: unknown;
        defaultCountryCode?: unknown;
        inviterName?: unknown;
      };
      const result = await directoryService.lookupPhoneNumber({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        rawPhone: typeof body.phone === 'string' ? body.phone : '',
        defaultCountryCode:
          typeof body.defaultCountryCode === 'string' ? body.defaultCountryCode : '+880',
        origin: resolveAppOrigin(req),
        inviterName: typeof body.inviterName === 'string' ? body.inviterName : req.user!.name,
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Phone lookup failed.' });
    }
  });

  app.post('/api/contacts/lookup-account', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        identifier?: unknown;
        defaultCountryCode?: unknown;
        inviterName?: unknown;
      };
      const result = await directoryService.lookupAccount({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        identifier: typeof body.identifier === 'string' ? body.identifier : '',
        defaultCountryCode:
          typeof body.defaultCountryCode === 'string' ? body.defaultCountryCode : '+880',
        origin: resolveAppOrigin(req),
        inviterName: typeof body.inviterName === 'string' ? body.inviterName : req.user!.name,
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Account lookup failed.' });
    }
  });

  app.post('/api/account/sync-directory', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        displayName?: unknown;
        username?: unknown;
        photoURL?: unknown;
        about?: unknown;
        discoverable?: unknown;
      };
      const result = await directoryService.syncAccountDirectory({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        email: req.user?.email,
        profile: {
          displayName: typeof body.displayName === 'string' ? body.displayName : req.user?.name || '',
          username: typeof body.username === 'string' ? body.username : undefined,
          photoURL: typeof body.photoURL === 'string' ? body.photoURL : undefined,
          about: typeof body.about === 'string' ? body.about : undefined,
          discoverable:
            body.discoverable === 'nobody'
              ? 'nobody'
              : body.discoverable === 'everyone'
                ? 'everyone'
                : undefined,
        },
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Account directory sync failed.' });
    }
  });

  app.post('/api/contacts/sync', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        contacts?: unknown;
        defaultCountryCode?: unknown;
        inviterName?: unknown;
      };
      const contacts = Array.isArray(body.contacts) ? (body.contacts as ContactSyncInputItem[]) : [];
      const result = await directoryService.syncContactsBatch({
        callerUid: req.user!.uid,
        idToken: req.idToken!,
        contacts,
        defaultCountryCode:
          typeof body.defaultCountryCode === 'string' ? body.defaultCountryCode : '+880',
        origin: resolveAppOrigin(req),
        inviterName: typeof body.inviterName === 'string' ? body.inviterName : req.user!.name,
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Contact synchronization failed.' });
    }
  });

  app.post('/api/media/upload', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const rate = mediaLimiter.check(req.user!.uid);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Upload rate limit reached. Please wait ${rate.retryAfterSec} seconds.`,
      });
      return;
    }

    try {
      const body = req.body as {
        mimeType?: unknown;
        dataBase64?: unknown;
        originalName?: unknown;
      };
      const saved = saveUploadedMedia({
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : '',
        dataBase64: typeof body.dataBase64 === 'string' ? body.dataBase64 : '',
        originalName: typeof body.originalName === 'string' ? body.originalName : undefined,
      });
      res.json(saved);
    } catch (err) {
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to store media attachment.' });
    }
  });

  app.get('/api/media/:fileName', (req: Request, res: Response) => {
    const fileName = String(req.params.fileName || '');
    const resolved = resolveUploadedMedia(fileName);
    if (!resolved) {
      res.status(404).json({ error: 'Media attachment not found.' });
      return;
    }
    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved.filePath);
  });

  app.get('/api/gifs/trending', async (req: Request, res: Response) => {
    const rateKey = req.ip || 'anon';
    const rate = gifLimiter.check(rateKey);
    if (!rate.allowed) {
      res.status(429).json({ error: `GIF rate limit reached. Wait ${rate.retryAfterSec}s.` });
      return;
    }
    const category = typeof req.query.category === 'string' ? req.query.category : 'trending';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 24;
    const result = await gifService.getTrending(category, limit);
    res.json(result);
  });

  app.get('/api/gifs/search', async (req: Request, res: Response) => {
    const rateKey = req.ip || 'anon';
    const rate = gifLimiter.check(rateKey);
    if (!rate.allowed) {
      res.status(429).json({ error: `GIF rate limit reached. Wait ${rate.retryAfterSec}s.` });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 24;
    const result = await gifService.search(q, category, limit);
    res.json(result);
  });

  app.get('/api/cortex/availability', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.uid;
    const rate = availabilityLimiter.check(uid);
    if (!rate.allowed) {
      res.status(429).json({
        available: false,
        error: `Availability check rate limit reached. Wait ${rate.retryAfterSec} seconds.`,
      });
      return;
    }

    let model;
    try {
      model = parseCortexModel(typeof req.query.model === 'string' ? req.query.model : undefined);
    } catch (err) {
      res.status(400).json({
        available: false,
        error: err instanceof Error ? err.message : 'Unsupported model.',
      });
      return;
    }

    const result = await probeModelAvailability(model);
    res.json(result);
  });

  app.post('/api/cortex/chat', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.uid;
    if (activeCortexUsers.has(uid)) {
      res.status(429).json({
        error: 'A Cortex AI request is already in progress. Please wait for it to finish before sending another.',
      });
      return;
    }

    const rate = chatLimiter.check(uid);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Rate limit reached. Please wait ${rate.retryAfterSec} seconds before sending another message.`,
      });
      return;
    }

    let payload;
    try {
      payload = validateCortexPayload(req.body);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid request payload.',
      });
      return;
    }

    const selectedModel = payload.model ?? DEFAULT_CORTEX_MODEL;

    activeCortexUsers.add(uid);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let aborted = false;
    req.on('close', () => {
      aborted = true;
      abortController.abort();
      activeCortexUsers.delete(uid);
    });

    try {
      const ai = createGeminiClient();
      const contents = buildGeminiContents(payload);
      const urls = extractUrlsFromText(payload.message);
      const tools: Array<Record<string, unknown>> = [];

      if (payload.searchEnabled) {
        tools.push({ googleSearch: {} });
        if (urls.length > 0) {
          tools.push({ urlContext: {} });
        }
        sendSse(res, { type: 'status', phase: 'searching', model: selectedModel });
      } else if (urls.length > 0) {
        tools.push({ urlContext: {} });
        sendSse(res, { type: 'status', phase: 'searching', model: selectedModel });
      } else {
        sendSse(res, { type: 'status', phase: 'thinking', model: selectedModel });
      }

      const stream = await withExponentialBackoff(
        () =>
          ai.models.generateContentStream({
            model: selectedModel,
            contents,
            config: {
              systemInstruction: CORTEX_SYSTEM_INSTRUCTION,
              ...(selectedModel === 'gemini-4-hydrogen'
                ? {
                    thinkingConfig: {
                      thinkingLevel: mapThinkingLevel(payload.reasoningMode ?? 'balanced'),
                    },
                  }
                : {}),
              ...(tools.length > 0 ? { tools } : {}),
            },
          }),
        {
          maxRetries: 2,
          baseDelayMs: 1200,
          maxDelayMs: 6000,
          model: selectedModel,
          searchEnabled: payload.searchEnabled,
          signal: abortController.signal,
          onRetry: ({ attempt, delayMs }) => {
            if (!aborted) {
              sendSse(res, {
                type: 'status',
                phase: 'retrying',
                attempt,
                delayMs,
                model: selectedModel,
              });
            }
          },
        }
      );

      const sourceMap = new Map<string, WebSourceCitation>();
      const searchQueries = new Set<string>();
      let streamedAnyText = false;

      for await (const chunk of stream) {
        if (aborted) break;

        const grounding = chunk.candidates?.[0]?.groundingMetadata;
        if (grounding?.webSearchQueries) {
          for (const q of grounding.webSearchQueries) {
            if (typeof q === 'string' && q.trim()) searchQueries.add(q.trim());
          }
        }
        if (grounding?.groundingChunks) {
          for (const gChunk of grounding.groundingChunks) {
            const web = gChunk.web;
            if (web?.uri && !sourceMap.has(web.uri)) {
              sourceMap.set(web.uri, {
                uri: web.uri,
                title: web.title || web.uri,
              });
            }
          }
        }

        const delta = chunk.text;
        if (delta) {
          if (!streamedAnyText) {
            streamedAnyText = true;
            sendSse(res, { type: 'status', phase: 'streaming', model: selectedModel });
          }
          sendSse(res, { type: 'delta', text: delta });
        }
      }

      if (!aborted) {
        const sources = Array.from(sourceMap.values()).slice(0, 12);
        if (sources.length > 0 || searchQueries.size > 0) {
          sendSse(res, {
            type: 'sources',
            sources,
            searchQueries: Array.from(searchQueries).slice(0, 5),
          });
        }
        sendSse(res, { type: 'done', model: selectedModel });
      }
      res.end();
    } catch (err) {
      if (!aborted) {
        const formatted = formatGeminiErrorMessage(err, {
          model: selectedModel,
          searchEnabled: payload.searchEnabled,
        });
        sendSse(res, {
          type: 'error',
          status: formatted.status,
          error: formatted.message,
          ...(formatted.quota ? { quota: formatted.quota } : {}),
        });
      }
      if (!res.writableEnded) {
        res.end();
      }
    } finally {
      activeCortexUsers.delete(uid);
    }
  });

  app.post(
    '/api/cortex/generate-image',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.user!.uid;
      const rate = imageLimiter.check(uid);
      if (!rate.allowed) {
        res.status(429).json({
          error: `Image rate limit reached. Please wait ${rate.retryAfterSec} seconds.`,
        });
        return;
      }

      const body = req.body as { prompt?: unknown; aspectRatio?: unknown; highQuality?: unknown };
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > 2000) {
        res.status(400).json({ error: 'Please provide an image prompt between 1 and 2000 characters.' });
        return;
      }

      const allowedRatios = new Set(['1:1', '16:9', '4:3', '3:4', '9:16']);
      const aspectRatio =
        typeof body.aspectRatio === 'string' && allowedRatios.has(body.aspectRatio)
          ? body.aspectRatio
          : '1:1';

      const model = body.highQuality ? 'gemini-nano-banana-3' : 'gemini-3.1-flash-lite-image';

      try {
        const ai = createGeminiClient();
        const response = await ai.models.generateContent({
          model,
          contents: {
            parts: [{ text: prompt }],
          },
          config: {
            imageConfig: {
              aspectRatio,
              ...(model === 'gemini-nano-banana-3' ? { imageSize: '1K' } : {}),
            },
          },
        });

        let imageDataUrl = '';
        let caption = '';

        for (const part of response.candidates?.[0]?.content?.parts ?? []) {
          if (part.thought) continue;
          if (part.inlineData?.data) {
            const mime = part.inlineData.mimeType || 'image/png';
            imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
          } else if (part.text) {
            caption += part.text;
          }
        }

        if (!imageDataUrl) {
          res.status(502).json({
            error: 'Image model returned no image data. Please try refining your prompt.',
          });
          return;
        }

        res.json({
          imageDataUrl,
          caption: caption.trim(),
          model,
        });
      } catch (err) {
        const formatted = formatGeminiErrorMessage(err, { model, searchEnabled: false });
        res.status(formatted.status).json({
          error: formatted.message,
          ...(formatted.quota ? { quota: formatted.quota } : {}),
        });
      }
    }
  );

  app.get('/download/icon.ico', (_req: Request, res: Response) => {
    const filePath = path.resolve(process.cwd(), 'build', 'icon.ico');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('build/icon.ico not found.');
      return;
    }
    res.setHeader('Content-Type', 'image/x-icon');
    res.setHeader('Content-Disposition', 'attachment; filename="icon.ico"');
    res.sendFile(filePath);
  });

  app.get('/download/icon.png', (_req: Request, res: Response) => {
    const filePath = path.resolve(process.cwd(), 'build', 'icon.png');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('build/icon.png not found.');
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', 'attachment; filename="icon.png"');
    res.sendFile(filePath);
  });

  // Strict static allowlist for downloadable recovery & upgrade package files (no user-controlled paths).
  const RECOVERY_DOWNLOADS: Record<string, { relPath: string; contentType: string; filename: string }> = {
    'pulsechat-recovery-upgrade-package.zip': {
      relPath: 'downloads/pulsechat-recovery-upgrade-package.zip',
      contentType: 'application/zip',
      filename: 'pulsechat-recovery-upgrade-package.zip',
    },
    'CHANGELOG.md': {
      relPath: 'CHANGELOG.md',
      contentType: 'text/markdown; charset=utf-8',
      filename: 'CHANGELOG.md',
    },
    'RECOVERY_GUIDE.md': {
      relPath: 'RECOVERY_GUIDE.md',
      contentType: 'text/markdown; charset=utf-8',
      filename: 'RECOVERY_GUIDE.md',
    },
    'BUILD_SECRETS.md': {
      relPath: 'BUILD_SECRETS.md',
      contentType: 'text/markdown; charset=utf-8',
      filename: 'BUILD_SECRETS.md',
    },
    '.env.example': {
      relPath: '.env.example',
      contentType: 'text/plain; charset=utf-8',
      filename: '.env.example',
    },
    'build-android.yml': {
      relPath: '.github/workflows/build-android.yml',
      contentType: 'text/yaml; charset=utf-8',
      filename: 'build-android.yml',
    },
    'build-windows.yml': {
      relPath: '.github/workflows/build-windows.yml',
      contentType: 'text/yaml; charset=utf-8',
      filename: 'build-windows.yml',
    },
    'electron-builder.yml': {
      relPath: 'electron-builder.yml',
      contentType: 'text/yaml; charset=utf-8',
      filename: 'electron-builder.yml',
    },
    'package.json': {
      relPath: 'package.json',
      contentType: 'application/json; charset=utf-8',
      filename: 'package.json',
    },
  };

  app.get('/download/:file', (req: Request, res: Response) => {
    const key = String(req.params.file || '');
    const entry = Object.prototype.hasOwnProperty.call(RECOVERY_DOWNLOADS, key)
      ? RECOVERY_DOWNLOADS[key]
      : null;
    if (!entry) {
      res.status(404).send('Download not found.');
      return;
    }
    const rootDir = path.resolve(process.cwd());
    const filePath = path.resolve(rootDir, entry.relPath);
    if (!filePath.startsWith(rootDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).send('Requested file is unavailable.');
      return;
    }
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath, { dotfiles: 'allow' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PulseChat server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PulseChat server:', err);
  process.exit(1);
});
