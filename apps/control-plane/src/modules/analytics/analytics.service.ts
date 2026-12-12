import * as analyticsRepository from "./analytics.repository.ts";
import type {
  AnalyticsFilters,
  Granularity,
  GroupBy,
} from "./analytics.model.ts";


function num(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function nullableNum(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}


export async function getOverview(filters: AnalyticsFilters) {
  const row = await analyticsRepository.getOverview(filters);
  const total = num(row.total_requests);
  const failed = num(row.failed_requests);
  return {
    total_requests: total,
    successful_requests: num(row.successful_requests),
    failed_requests: failed,
    client_errors: num(row.client_errors),
    server_errors: num(row.server_errors),
    error_rate: total > 0 ? failed / total : 0,
    avg_latency_ms: num(row.avg_latency_ms),
    p50_latency_ms: nullableNum(row.p50_latency_ms),
    p95_latency_ms: nullableNum(row.p95_latency_ms),
    p99_latency_ms: nullableNum(row.p99_latency_ms),
    max_latency_ms: num(row.max_latency_ms),
    total_request_bytes: num(row.total_request_bytes),
    total_response_bytes: num(row.total_response_bytes),
    total_bandwidth_bytes: num(row.total_request_bytes) + num(row.total_response_bytes),
    active_api_keys: num(row.active_api_keys),
    active_endpoints: num(row.active_endpoints),
    active_apis: num(row.active_apis),
  };
}


export async function getGroupedUsage(filters: AnalyticsFilters, groupBy: GroupBy) {
  const rows = await analyticsRepository.getGroupedUsage(filters, groupBy);
  return rows.map((row: any) => ({
    group_key: row.group_key,
    request_count: num(row.request_count),
    error_count: num(row.error_count),
    avg_latency_ms: num(row.avg_latency_ms),
    p95_latency_ms: nullableNum(row.p95_latency_ms),
    total_bytes: num(row.total_bytes),
  }));
}


export async function getLatencyStats(filters: AnalyticsFilters) {
  const { overall, byEndpoint } = await analyticsRepository.getLatencyStats(filters);
  return {
    overall: {
      sample_count: num(overall.sample_count),
      avg_latency_ms: num(overall.avg_latency_ms),
      p50_latency_ms: nullableNum(overall.p50_latency_ms),
      p90_latency_ms: nullableNum(overall.p90_latency_ms),
      p95_latency_ms: nullableNum(overall.p95_latency_ms),
      p99_latency_ms: nullableNum(overall.p99_latency_ms),
      min_latency_ms: num(overall.min_latency_ms),
      max_latency_ms: num(overall.max_latency_ms),
    },
    by_endpoint: byEndpoint.map((row: any) => ({
      endpoint: row.endpoint,
      request_count: num(row.request_count),
      avg_latency_ms: num(row.avg_latency_ms),
      p50_latency_ms: nullableNum(row.p50_latency_ms),
      p95_latency_ms: nullableNum(row.p95_latency_ms),
      p99_latency_ms: nullableNum(row.p99_latency_ms),
    })),
  };
}


export async function getStatusCodeDistribution(filters: AnalyticsFilters) {
  const { byClass, byCode } = await analyticsRepository.getStatusCodeDistribution(filters);
  return {
    by_class: byClass.map((row: any) => ({
      status_class: row.status_class,
      request_count: num(row.request_count),
    })),
    by_code: byCode.map((row: any) => ({
      status_code: num(row.status_code),
      request_count: num(row.request_count),
    })),
  };
}


export async function getBandwidth(filters: AnalyticsFilters) {
  const { total, byEndpoint } = await analyticsRepository.getBandwidth(filters);
  return {
    total: {
      upload_bytes: num(total.upload_bytes),
      download_bytes: num(total.download_bytes),
      total_bytes: num(total.total_bytes),
      request_count: num(total.request_count),
    },
    by_endpoint: byEndpoint.map((row: any) => ({
      endpoint: row.endpoint,
      upload_bytes: num(row.upload_bytes),
      download_bytes: num(row.download_bytes),
      total_bytes: num(row.total_bytes),
      request_count: num(row.request_count),
    })),
  };
}


export async function getHistory(filters: AnalyticsFilters, granularity: Granularity) {
  const rows = await analyticsRepository.getHistory(filters, granularity);
  return rows.map((row: any) => ({
    bucket: row.bucket,
    request_count: num(row.request_count),
    error_count: num(row.error_count),
    avg_latency_ms: num(row.avg_latency_ms),
    p95_latency_ms: nullableNum(row.p95_latency_ms),
    total_bytes: num(row.total_bytes),
  }));
}


export async function getDailySummaries(filters: AnalyticsFilters) {
  const rows = await analyticsRepository.getDailySummaries(filters);
  return rows.map((row: any) => ({
    summary_date: row.summary_date,
    organization_id: row.organization_id,
    user_id: row.user_id,
    api_key_id: row.api_key_id,
    api_id: row.api_id,
    endpoint: row.endpoint,
    method: row.method,
    status_code: num(row.status_code),
    request_count: num(row.request_count),
    avg_latency_ms: num(row.avg_latency_ms),
    p50_latency_ms: nullableNum(row.p50_latency_ms),
    p95_latency_ms: nullableNum(row.p95_latency_ms),
    p99_latency_ms: nullableNum(row.p99_latency_ms),
    max_latency_ms: num(row.max_latency_ms),
    request_bytes: num(row.request_bytes),
    response_bytes: num(row.response_bytes),
  }));
}


/**
 * Aggregate raw usage records into daily summaries.
 * Defaults to the last 2 days (today + yesterday) so late-arriving
 * records are picked up. Used by the worker and POST /analytics/aggregate.
 */
export async function aggregateUsage(from?: string, to?: string): Promise<{ rows_written: number; from: string; to: string }> {
  const today = new Date();
  const toDate = to ?? today.toISOString().slice(0, 10);
  const fromDate = from ?? new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const rowsWritten = await analyticsRepository.aggregateDailySummaries(fromDate, toDate);
  return { rows_written: rowsWritten, from: fromDate, to: toDate };
}
