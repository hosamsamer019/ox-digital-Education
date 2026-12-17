import { AsyncLocalStorage } from 'async_hooks';

/**
 * Phase 1.8 (SEC-07): per-request context so every performance record is attributed to the authenticated
 * caller's institution (populated by verifyToken before any AI generation runs).
 */
export const aiRequestContext = new AsyncLocalStorage<{ req?: any }>();

export interface AIPerformanceRecord {
  requestId: string;
  /** Phase 1.8 (SEC-07): owning tenant; records without an institution are never exposed to tenants */
  institutionId?: string | null;
  model: string;
  questionCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  timeToFirstToken?: number;
  modelDuration: number;
  validationDuration: number;
  retryCount: number;
  totalDuration: number;
  success: boolean;
  timestamp: Date;
  fallbackUsed?: boolean;
}

export interface AIMetricsSummary {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  totalQuestionsGenerated: number;
  totalTokensUsed: number;
  totalRetries: number;
  totalFallbacks: number;
  avgTotalDurationMs: number;
  avgModelDurationMs: number;
  avgValidationDurationMs: number;
  p50DurationMs: number;
  p95DurationMs: number;
  p99DurationMs: number;
  avgTokensPerQuestion: number;
  modelDistribution: Record<string, number>;
}

export class AIPerformanceMonitor {
  private static records: AIPerformanceRecord[] = [];
  private static readonly MAX_RECORDS = 1000;

  static record(entry: AIPerformanceRecord) {
    const ctxInstitutionId = aiRequestContext.getStore()?.req?.user?.institutionId;
    const attributed: AIPerformanceRecord = {
      ...entry,
      institutionId: entry.institutionId ?? (typeof ctxInstitutionId === 'string' && ctxInstitutionId ? ctxInstitutionId : null),
    };
    this.records.push(attributed);
    if (this.records.length > this.MAX_RECORDS) {
      this.records.shift();
    }

    // Precise structured production log as requested
    console.log(
      `[AI PERF] requestId=${entry.requestId} model=${entry.model} questionCount=${entry.questionCount} ` +
      `promptTokens=${entry.promptTokens} completionTokens=${entry.completionTokens} totalTokens=${entry.totalTokens} ` +
      `timeToFirstToken=${entry.timeToFirstToken || 0}ms modelDuration=${entry.modelDuration}ms ` +
      `validationDuration=${entry.validationDuration}ms retryCount=${entry.retryCount} totalDuration=${entry.totalDuration}ms ` +
      `success=${entry.success}`
    );
  }

  /**
   * Phase 1.8 (SEC-07): metrics are ALWAYS tenant-partitioned. A missing/blank institutionId returns an empty
   * summary (fail closed) instead of platform-wide aggregates. There is no platform-wide role in this system.
   */
  static getMetrics(institutionId: string | null | undefined): AIMetricsSummary {
    const scoped = typeof institutionId === 'string' && institutionId.trim()
      ? this.records.filter(r => r.institutionId === institutionId)
      : [];
    return AIPerformanceMonitor.summarize(scoped);
  }

  private static summarize(records: AIPerformanceRecord[]): AIMetricsSummary {
    const total = records.length;
    if (total === 0) {
      return {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        totalQuestionsGenerated: 0,
        totalTokensUsed: 0,
        totalRetries: 0,
        totalFallbacks: 0,
        avgTotalDurationMs: 0,
        avgModelDurationMs: 0,
        avgValidationDurationMs: 0,
        p50DurationMs: 0,
        p95DurationMs: 0,
        p99DurationMs: 0,
        avgTokensPerQuestion: 0,
        modelDistribution: {}
      };
    }

    const successes = records.filter(r => r.success);
    const failures = records.filter(r => !r.success);
    const totalQuestions = successes.reduce((acc, r) => acc + r.questionCount, 0);
    const totalTokens = records.reduce((acc, r) => acc + r.totalTokens, 0);
    const totalRetries = records.reduce((acc, r) => acc + r.retryCount, 0);
    const totalFallbacks = records.filter(r => r.fallbackUsed).length;

    const durations = records.map(r => r.totalDuration).sort((a, b) => a - b);
    const p50 = durations[Math.floor(durations.length * 0.5)] || 0;
    const p95 = durations[Math.floor(durations.length * 0.95)] || 0;
    const p99 = durations[Math.floor(durations.length * 0.99)] || 0;

    const avgTotal = Math.round(durations.reduce((a, b) => a + b, 0) / total);
    const avgModel = Math.round(records.reduce((acc, r) => acc + r.modelDuration, 0) / total);
    const avgValidation = Math.round(records.reduce((acc, r) => acc + r.validationDuration, 0) / total);

    const modelDistribution: Record<string, number> = {};
    for (const r of records) {
      modelDistribution[r.model] = (modelDistribution[r.model] || 0) + 1;
    }

    return {
      totalRequests: total,
      successfulRequests: successes.length,
      failedRequests: failures.length,
      totalQuestionsGenerated: totalQuestions,
      totalTokensUsed: totalTokens,
      totalRetries,
      totalFallbacks,
      avgTotalDurationMs: avgTotal,
      avgModelDurationMs: avgModel,
      avgValidationDurationMs: avgValidation,
      p50DurationMs: p50,
      p95DurationMs: p95,
      p99DurationMs: p99,
      avgTokensPerQuestion: totalQuestions > 0 ? Math.round(totalTokens / totalQuestions) : 0,
      modelDistribution
    };
  }

  static getRecentRecords(institutionId: string | null | undefined, limit = 20): AIPerformanceRecord[] {
    if (typeof institutionId !== 'string' || !institutionId.trim()) return [];
    return this.records.filter(r => r.institutionId === institutionId).slice(-limit).reverse();
  }

  /** Test-only reset (guarded). */
  static __resetForTesting() {
    if (process.env.NODE_ENV !== 'test') throw new Error('Only available in tests');
    this.records = [];
  }
}
