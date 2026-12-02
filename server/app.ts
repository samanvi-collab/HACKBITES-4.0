import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, {type NextFunction, type Request, type Response} from 'express';
import {
  createIncidentSchema,
  deliverPendingSchema,
  explainIncidentSchema,
  globalNetworkSchema,
  networkSettingsSchema,
  replayEventSchema,
  resolveConflictSchema,
  retryMessageSchema,
  runEvaluationSchema,
  setConnectivitySchema,
  submitClaimSchema,
  uploadImageSchema,
} from '../shared/schemas.ts';
import {explainIncidentWithGemini} from './engine/assistant.ts';
import {runComparativeEvaluation} from './engine/evaluator.ts';
import {EngineError, OwnershipEngine} from './engine/ownershipEngine.ts';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function resolveUploadsDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const tmpDir = path.join(os.tmpdir(), 'woi-uploads');
    fs.mkdirSync(tmpDir, {recursive: true});
    return tmpDir;
  }
  const localUploads = path.resolve(process.cwd(), 'uploads');
  try {
    fs.mkdirSync(localUploads, {recursive: true});
    return localUploads;
  } catch {
    const tmpDir = path.join(os.tmpdir(), 'woi-uploads');
    fs.mkdirSync(tmpDir, {recursive: true});
    return tmpDir;
  }
}

export function createApiApp(engine = new OwnershipEngine()) {
  const app = express();
  const uploadsDir = resolveUploadsDir();

  const configuredOrigins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = req.headers.origin;
    if (configuredOrigins.length === 0) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (requestOrigin && configuredOrigins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  // In serverless runtimes (e.g. Vercel Node), req.body may already be parsed
  // and the request stream consumed before Express middleware runs.
  app.use((req: Request & {_body?: boolean}, _res: Response, next: NextFunction) => {
    if (req.body !== undefined && req._body === undefined) {
      if (typeof req.body === 'string' && req.headers['content-type']?.includes('application/json')) {
        try {
          req.body = req.body ? JSON.parse(req.body) : {};
        } catch {
          // Leave raw string for validation error handling
        }
      }
      req._body = true;
    }
    next();
  });

  app.use(express.json({limit: '8mb'}));
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(engine.getState());
  });

  app.get('/api/incidents', (_req: Request, res: Response) => {
    res.json({incidents: engine.getState().incidents});
  });

  app.post(
    '/api/uploads/image',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = uploadImageSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Invalid image upload payload',
          });
        }

        const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(
          parsed.data.dataUrl.trim()
        );
        if (!match) {
          return res.status(400).json({
            error: 'Unsupported image format. Please choose a JPEG, PNG, WebP, or GIF image.',
          });
        }

        const mimeType = match[1];
        const base64Data = match[2].replace(/\s+/g, '');
        const buffer = Buffer.from(base64Data, 'base64');

        if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
          return res.status(400).json({
            error: 'Image file must be larger than 0 bytes and under 5 MB.',
          });
        }

        const ext = MIME_TO_EXT[mimeType];
        const filename = `${randomUUID()}${ext}`;
        const resolvedPath = path.resolve(uploadsDir, filename);

        if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
          return res.status(400).json({error: 'Invalid upload destination.'});
        }

        await fs.promises.writeFile(resolvedPath, buffer);
        return res.status(201).json({
          imageRef: `/uploads/${filename}`,
          bytes: buffer.byteLength,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.delete('/api/uploads/image', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const imageRef = typeof req.body?.imageRef === 'string' ? req.body.imageRef.trim() : '';
      if (!imageRef.startsWith('/uploads/')) {
        return res.status(400).json({error: 'Only uploaded images can be removed.'});
      }
      const basename = path.basename(imageRef);
      if (!/^[a-f0-9-]{36}\.(jpg|png|webp|gif)$/.test(basename)) {
        return res.status(400).json({error: 'Invalid uploaded file reference.'});
      }
      const resolvedPath = path.resolve(uploadsDir, basename);
      if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
        return res.status(400).json({error: 'Invalid upload path.'});
      }
      if (fs.existsSync(resolvedPath)) {
        await fs.promises.unlink(resolvedPath);
      }
      return res.json({removed: true});
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/incidents', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createIncidentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid incident payload',
        });
      }
      const incident = engine.createIncident(parsed.data);
      return res.status(201).json({incident, state: engine.getState()});
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/claims', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = submitClaimSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid claim payload',
        });
      }
      const output = engine.submitCoordinatorClaim(parsed.data);
      return res.status(200).json(output);
    } catch (err) {
      return next(err);
    }
  });

  app.post(
    '/api/network/connectivity',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = setConnectivitySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error:
              parsed.error.issues[0]?.message ?? 'Invalid connectivity payload',
          });
        }
        const coordinator = engine.setCoordinatorConnectivity(
          parsed.data.coordinatorId,
          parsed.data.connected
        );
        return res.json({coordinator, state: engine.getState()});
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/network/deliver',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = deliverPendingSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Invalid delivery payload',
          });
        }
        const output = engine.deliverPendingMessages(parsed.data.coordinatorId);
        return res.json(output);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/network/global',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = globalNetworkSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Invalid global network payload',
          });
        }
        const state = engine.setGlobalNetwork(parsed.data.connected);
        return res.json({state});
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/network/settings',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = networkSettingsSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Invalid simulation settings',
          });
        }
        const state = engine.updateNetworkSettings(parsed.data);
        return res.json({state});
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/network/advance',
    (_req: Request, res: Response, next: NextFunction) => {
      try {
        const output = engine.advanceSimulation();
        return res.json(output);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/network/retry',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = retryMessageSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Invalid message retry payload',
          });
        }
        const output = engine.retryDroppedMessage(parsed.data.messageId);
        return res.json(output);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/network/replay',
    (_req: Request, res: Response, next: NextFunction) => {
      try {
        const output = engine.replayMainScenario();
        return res.json(output);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/events/replay',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = replayEventSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Invalid event payload',
          });
        }
        const result = engine.deliverEventToServer(parsed.data);
        return res.json({result, state: engine.getState()});
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/conflicts/resolve',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = resolveConflictSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error:
              parsed.error.issues[0]?.message ?? 'Invalid resolution payload',
          });
        }
        const output = engine.resolveConflict(parsed.data);
        return res.json(output);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.get('/api/evaluation/default', (_req: Request, res: Response) => {
    const result = runComparativeEvaluation({
      scenarioId: 'flood_partition',
      seed: 20260401,
      trialCount: 12,
    });
    res.json(result);
  });

  app.post('/api/evaluation/run', (req: Request, res: Response) => {
    const parsed = runEvaluationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid evaluation parameters',
      });
    }
    const result = runComparativeEvaluation(parsed.data);
    return res.json(result);
  });

  app.post(
    '/api/assistant/explain',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = explainIncidentSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          return res.status(400).json({
            error:
              parsed.error.issues[0]?.message ?? 'Invalid assistant explanation request',
          });
        }
        const output = await explainIncidentWithGemini({
          state: engine.getState(),
          incidentId: parsed.data.incidentId,
          language: parsed.data.language,
          topic: parsed.data.topic,
          customQuestion: parsed.data.customQuestion,
        });
        return res.json(output);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post('/api/reset', (_req: Request, res: Response) => {
    const state = engine.reset();
    res.json({state});
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof EngineError) {
      return res.status(err.statusCode).json({error: err.message});
    }
    console.error('Unhandled API error:', err);
    return res.status(500).json({error: 'Internal server error'});
  });

  return app;
}
