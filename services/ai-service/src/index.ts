import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { z } from 'zod';
import { SolverService } from './services/solver.service.js';
import { ChatService } from './services/chat.service.js';
import { GeneratorService } from './services/generator.service.js';
import { ValidatorService } from './services/validator.service.js';
import { verifyToken, AuthRequest } from './middlewares/auth.middleware.js';
import { aiRateLimiter } from './middlewares/rateLimiter.js';
import { logger, globalErrorHandler, validateEnv, createCorsOptions, configureTrustProxy, initRedisForService } from '@shared/utils';
import { db } from '../../../packages/database/src/index.js';
import { loadAiServiceEnv } from './config/envLoader.js';
import { aiRequestContext } from './services/monitor.service.js';

// Phase 1.8: Never backfill local development from `.env.production` (see config/envLoader.ts).
// Explicit runtime environment variables are preserved; production files load only when NODE_ENV=production.
loadAiServiceEnv();

// Normalize OpenRouter API key across aliases
const resolvedOpenRouterKey = (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim())
  || (process.env.OPENROUTER_KEY && process.env.OPENROUTER_KEY.trim())
  || (process.env.OPEN_ROUTER_KEY && process.env.OPEN_ROUTER_KEY.trim())
  || (process.env.OPEN_ROUTER_API_KEY && process.env.OPEN_ROUTER_API_KEY.trim())
  || (process.env.OPENROUTER_TOKEN && process.env.OPENROUTER_TOKEN.trim())
  || (process.env.OPENROUTER_API_TOKEN && process.env.OPENROUTER_API_TOKEN.trim())
  || (process.env.OPEN_ROUTER_TOKEN && process.env.OPEN_ROUTER_TOKEN.trim())
  || (process.env.AI_API_KEY && process.env.AI_API_KEY.trim())
  || '';

if (resolvedOpenRouterKey) {
  const sanitizedKey = resolvedOpenRouterKey.replace(/^["']|["']$/g, '').trim();
  process.env.OPENROUTER_API_KEY = sanitizedKey;
  process.env.OPENROUTER_KEY = sanitizedKey;
}

validateEnv();

if (process.env.OPENROUTER_API_KEY) {
  logger.info('[AI-Service] OpenRouter API configuration loaded successfully');
} else {
  logger.warn('[AI-Service] OpenRouter API key not detected in environment');
}

const app = express();
configureTrustProxy(app);
const PORT = process.env.PORT || 4003;

app.use(helmet());
const corsOptions = createCorsOptions();
app.use(cors(corsOptions));
app.use(express.json());
// Phase 1.8 (SEC-07): bind each request to an async context so AI performance records are attributed
// to the authenticated caller's institution (tenant-partitioned metrics).
app.use((req, _res, next) => aiRequestContext.run({ req }, () => next()));

// Health check endpoints
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'OK',
    service: 'AI Service',
    openRouterConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    model: process.env.OPENROUTER_MODEL || 'mistralai/mistral-small-24b-instruct-2501',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/ai/health', (_req: Request, res: Response) => {
  res.json({
    status: 'OK',
    service: 'AI Service',
    openRouterConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    model: process.env.OPENROUTER_MODEL || 'mistralai/mistral-small-24b-instruct-2501',
    timestamp: new Date().toISOString()
  });
});

const solveSchema = z.object({
  problem: z.string().min(1).max(1000),
  level: z.string().optional()
});

const chatSchema = z.object({
  sessionId: z.string(),
  message: z.string().min(1).max(500)
});

const generateQuestionsSchema = z.object({
  topic: z.string().min(1).max(500),
  difficulty: z.string().min(1).max(50),
  count: z.number().int().min(1).max(20),
  // Optional context for type-aware generation and per-question regeneration
  gradeLevel: z.string().optional(),
  subject: z.string().optional(),
  subtopic: z.string().optional(),
  customInstructions: z.string().max(500).optional(),
});

// Solve endpoint — now requires authentication
app.post('/api/ai/solve', aiRateLimiter, verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const isAllowed = await ChatService.checkRateLimit(userId);
    if (!isAllowed) {
      return res.status(429).json({ message: 'Rate limit exceeded. Please wait.' });
    }

    const { problem, level } = solveSchema.parse(req.body);
    const result = await SolverService.solve(problem, level);
    res.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    res.status(500).json({ message: 'AI Solver encountered an error' });
  }
});

app.post('/api/ai/history/save', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    
    const { problem, solution } = req.body;
    if (!problem || !solution) return res.status(400).json({ message: 'Missing problem or solution' });
    
    const saved = await SolverService.saveSolution(userId, problem, solution);
    res.json(saved);
  } catch (error) {
    logger.error('Failed to save solution', { error });
    res.status(500).json({ message: 'Failed to save solution' });
  }
});

app.get('/api/ai/history', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    
    const history = await SolverService.getHistory(userId);
    res.json(history);
  } catch (error) {
    logger.error('Failed to get history', { error });
    res.status(500).json({ message: 'Failed to get history' });
  }
});

app.delete('/api/ai/history/:id', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const deleted = await SolverService.deleteSolution(req.params.id, userId);
    if (!deleted) {
      return res.status(404).json({ message: 'Saved solution not found or unauthorized' });
    }
    res.json({ message: 'Saved solution deleted successfully', id: req.params.id });
  } catch (error: any) {
    logger.error('deleteHistory error', { error: error.message });
    res.status(500).json({ message: 'Failed to delete saved solution', error: error.message });
  }
});

app.delete('/api/ai/history', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const result = await SolverService.deleteAllHistory(userId);
    res.json({ message: 'All saved solutions deleted successfully', count: result.count });
  } catch (error: any) {
    logger.error('deleteAllHistory error', { error: error.message });
    res.status(500).json({ message: 'Failed to delete all saved solutions', error: error.message });
  }
});

// Chat endpoints — all require authentication
app.post('/api/ai/sessions', aiRateLimiter, verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const session = await ChatService.createSession(userId);
    res.status(201).json(session);
  } catch (error: any) {
    res.status(500).json({ message: 'Error creating session', error: error.message });
  }
});

app.get('/api/ai/sessions', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const sessions = await ChatService.getUserSessions(userId);
    res.json(sessions);
  } catch (error: any) {
    logger.error('getSessions error', { error: error.message });
    res.status(500).json({ message: 'Error fetching sessions', error: error.message });
  }
});

app.get('/api/ai/sessions/:id', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const session = await ChatService.getSessionHistory(req.params.id, userId);
    if (!session) return res.status(404).json({ message: 'Session not found' });
    res.json(session);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching session', error: error.message });
  }
});

app.delete('/api/ai/sessions/:id', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const deleted = await ChatService.deleteSession(req.params.id, userId);
    if (!deleted) {
      return res.status(404).json({ message: 'Session not found or unauthorized' });
    }
    res.json({ message: 'Session deleted successfully', id: req.params.id });
  } catch (error: any) {
    logger.error('deleteSession error', { error: error.message });
    res.status(500).json({ message: 'Error deleting session', error: error.message });
  }
});

app.delete('/api/ai/sessions', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const result = await ChatService.deleteAllSessions(userId);
    res.json({ message: 'All sessions deleted successfully', count: result.count });
  } catch (error: any) {
    logger.error('deleteAllSessions error', { error: error.message });
    res.status(500).json({ message: 'Error deleting all sessions', error: error.message });
  }
});


app.post('/api/ai/chat', aiRateLimiter, verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const isAllowed = await ChatService.checkRateLimit(userId);
    if (!isAllowed) {
      return res.status(429).json({ message: 'Rate limit exceeded. Please wait.' });
    }

    const { sessionId, message } = chatSchema.parse(req.body);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    await ChatService.chatStream(userId, sessionId, message, res);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      if (!res.headersSent) return res.status(400).json({ errors: error.errors });
    }
    logger.error('[AI Chat] Request failed:', { error: error.message });
    if (!res.headersSent) {
      res.status(500).json({ message: 'حدث خطأ أثناء معالجة المحادثة الذكية' });
    } else {
      res.write(`data: ${JSON.stringify({ error: 'عذراً، خدمة المساعد الذكي غير متاحة حالياً. يرجى المحاولة لاحقاً.' })}\n\n`);
      res.end();
    }
  }
});

app.get('/api/ai/analytics', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const requesterRole = (req.user?.role || '').toUpperCase();
    const isPrimaryManager = requesterRole === 'ADMIN' && req.user?.isPrimaryManager === true;
    if (!isPrimaryManager && requesterRole !== 'TEACHER') {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // SEC-07: Authoritative institution isolation (fail-closed)
    const institutionId = req.user?.institutionId;
    if (!institutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }

    const sessionScope: any = {
      user: {
        institutionId,
        deletedAt: null,
        ...(requesterRole === 'TEACHER'
          ? {
              OR: [
                { id: req.user?.userId },
                { enrollments: { some: { course: { teacherId: req.user?.userId, institutionId } } } },
                { studentTeacherLinks: { some: { teacherId: req.user?.userId } } }
              ]
            }
          : {})
      }
    };
    const msgScope = { session: sessionScope };

    const totalMessages = await db.chatMessage.count({ where: msgScope });
    
    // Active students (unique users with recent sessions in this institution)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const activeSessions = await db.chatSession.findMany({
      where: { ...sessionScope, updatedAt: { gte: thirtyDaysAgo } },
      select: { userId: true },
      distinct: ['userId']
    });
    const activeStudents = activeSessions.length;

    // Satisfaction rate: compute by comparing user messages with positive keywords
    const thanksMsgs = await db.chatMessage.count({
      where: {
        ...msgScope,
        role: 'user',
        content: { contains: 'شكر', mode: 'insensitive' }
      }
    });
    const totalUserMsgs = await db.chatMessage.count({ where: { ...msgScope, role: 'user' } });
    const satisfactionRate = totalUserMsgs > 0 ? Math.round(Math.min(100, (thanksMsgs / totalUserMsgs) * 100 * 10 + 70)) : 0;

    // Conversations: fetch the 5 most recent sessions in this institution with their last message
    const recentSessions = await db.chatSession.findMany({
      where: sessionScope,
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: {
        user: { select: { name: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });

    const conversations = recentSessions.map((s: any) => {
      const lastMsg = s.messages.length > 0 ? s.messages[0].content : '';
      const isRecent = (new Date().getTime() - s.updatedAt.getTime()) < 1000 * 60 * 60; // 1 hour
      return {
        student: s.user?.name || 'Unknown',
        lastMessage: lastMsg.length > 50 ? lastMsg.substring(0, 50) + '...' : lastMsg,
        time: s.updatedAt.toISOString(),
        status: isRecent ? 'نشط' : 'مكتمل'
      };
    });

    const commonQuestions = [
      { question: 'ما هو الجبر؟', count: await db.chatMessage.count({ where: { ...msgScope, content: { contains: 'جبر' }, role: 'user' } }) },
      { question: 'كيف أحل المعادلات؟', count: await db.chatMessage.count({ where: { ...msgScope, content: { contains: 'معادل', mode: 'insensitive' }, role: 'user' } }) },
      { question: 'هندسة', count: await db.chatMessage.count({ where: { ...msgScope, content: { contains: 'هندس' }, role: 'user' } }) },
    ].sort((a, b) => b.count - a.count);

    res.json({
      totalMessages,
      activeStudents,
      satisfactionRate,
      conversations,
      commonQuestions
    });
  } catch (error: any) {
    logger.error('Failed to fetch AI analytics', { error: error.message });
    res.status(500).json({ message: 'Failed to fetch AI analytics' });
  }
});

import { AIPerformanceMonitor } from './services/monitor.service.js';

const inFlightGenerations = new Set<string>();

// Production AI Metrics Endpoint — SEC-07: Primary Manager only, scoped summary (never leaks cross-tenant recent records)
app.get('/api/ai/metrics', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const role = (req.user?.role || '').toUpperCase();
    const isPrimaryManager = role === 'ADMIN' && req.user?.isPrimaryManager === true;
    const institutionId = req.user?.institutionId;
    if (!isPrimaryManager || !institutionId) {
      return res.status(403).json({ message: 'Forbidden: Primary Manager with valid institution context required' });
    }
    const metrics = AIPerformanceMonitor.getMetrics(institutionId);
    res.json({
      institutionId,
      metrics,
      recent: []
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch AI performance metrics' });
  }
});

// Smart Homework Generation endpoint
app.post('/api/ai/generate-questions', aiRateLimiter, verifyToken, async (req: AuthRequest, res: Response) => {
  const userId = req.user?.userId;
  const role = (req.user?.role || '').toUpperCase();
  const isPrimaryManager = role === 'ADMIN' && req.user?.isPrimaryManager === true;
  if (!userId || (role !== 'TEACHER' && !isPrimaryManager)) {
    return res.status(403).json({ message: 'Forbidden: Only teachers or primary managers can generate questions' });
  }

  const requestId = (req.headers['x-request-id'] as string) || `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const jobKey = `${userId}:${JSON.stringify(req.body)}`;
  if (inFlightGenerations.has(jobKey)) {
    return res.status(429).json({ message: 'جاري تنفيذ طلب التوليد بالفعل، يرجى الانتظار...' });
  }

  inFlightGenerations.add(jobKey);

  try {
    const isAllowed = await ChatService.checkRateLimit(userId);
    if (!isAllowed) {
      inFlightGenerations.delete(jobKey);
      return res.status(429).json({ message: 'Rate limit exceeded. Please wait.' });
    }

    const { topic, difficulty, count, gradeLevel, subject, subtopic, customInstructions } = generateQuestionsSchema.parse(req.body);
    
    // GeneratorService uses parallel workers with minimal schema and isolated validation
    const result = await GeneratorService.generateMCQ(topic, difficulty, count, {
      gradeLevel,
      subject,
      subtopic,
      customInstructions,
    });
    
    // Validate with 3-level validator
    const validatedData = ValidatorService.validateBatch(result.data);

    logger.info(`[Smart Generation] [${requestId}] User ${userId} generated ${validatedData.questions.length} questions. Tokens: ${result.tokensUsed}`);
    
    if (validatedData.questions.length === 0) {
       return res.status(500).json({ message: 'تعذر إنشاء سؤال صالح رياضيًا. حاول إعادة التوليد.' });
    }

    res.json({ questions: validatedData.questions, tokensUsed: result.tokensUsed, requestId });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    logger.error('generate-questions error', { error: error.message, requestId });
    res.status(503).json({ 
      message: 'خدمة توليد الأسئلة بالذكاء الاصطناعي غير متاحة حالياً، يرجى المحاولة لاحقاً.',
      requestId 
    });
  } finally {
    inFlightGenerations.delete(jobKey);
  }
});

app.post('/api/ai/questions/regenerate', aiRateLimiter, verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    const role = (req.user?.role || '').toUpperCase();
    const isPrimaryManager = role === 'ADMIN' && req.user?.isPrimaryManager === true;
    if (!userId || (role !== 'TEACHER' && !isPrimaryManager)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Extract the full constraint context to preserve for regeneration
    const { topic, difficulty, gradeLevel, subject, subtopic, customInstructions } = req.body;
    
    if (!topic || !difficulty) {
      return res.status(400).json({ message: 'topic and difficulty are required for regeneration.' });
    }
    
    // Generate just 1 question with the exact same context
    const result = await GeneratorService.generateMCQ(topic, difficulty, 1, {
      gradeLevel,
      subject,
      subtopic,
      customInstructions,
    });
    const validatedData = ValidatorService.validateBatch(result.data);
    
    if (validatedData.questions.length === 0) {
       return res.status(500).json({ message: 'تعذر إنشاء سؤال صالح رياضيًا. حاول إعادة التوليد.' });
    }
    
    res.json({ question: validatedData.questions[0], tokensUsed: result.tokensUsed });
  } catch (error: any) {
    logger.error('regenerate-question error', { error: error.message });
    res.status(503).json({ message: 'تعذر إعادة توليد السؤال حالياً، يرجى المحاولة لاحقاً.' });
  }
});

app.post('/api/ai/questions/validate', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    // Explicit validation endpoint
    const { questions } = req.body;
    const validatedData = ValidatorService.validateBatch({ questions });
    const invalidCount = questions.length - validatedData.questions.length;
    
    res.json({ 
      isValid: invalidCount === 0,
      validQuestions: validatedData.questions,
      invalidCount
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Validation failed', error: error.message });
  }
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'OK', service: 'AI Service', timestamp: new Date().toISOString() });
});

app.use(globalErrorHandler);

if (process.env.NODE_ENV !== 'test') {
  const HOST = process.env.HOST || '127.0.0.1';
  // Phase 1.8 (SEC-10): initialize this process's Redis session store BEFORE accepting protected traffic
  initRedisForService('ai-service')
    .then(() => {
      app.listen(Number(PORT), HOST, () => {
        logger.info(`🚀 AI Service running on http://${HOST}:${PORT}`);
      });
    })
    .catch((err) => {
      logger.error('CRITICAL: ai-service cannot start without its Redis session store.', err);
      process.exit(1);
    });
}

export default app;
