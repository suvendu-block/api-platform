import pool from "../../../../../packages/database/src/connection.ts";
import type {
  AnalyticsFilters,
  CreateUsageRecordInput,
  Granularity,
  GroupBy,
  UsageRecord,
} from "./analytics.model.ts";


/**
 * Insert a single usage record.
 */
export async function insertUsageRecord(
  input: CreateUsageRecordInput
): Promise<UsageRecord> {
  const query = `
    INSERT INTO usage_records (user_id, organization_id, api_key_id, api_id,
                               method, path, endpoint, status_code, latency_ms,
                               request_bytes, response_bytes, ip_address, user_agent)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING id, user_id, organization_id, api_key_id, api_id, method, path,
              endpoint, status_code, latency_ms, request_bytes, response_bytes,
              ip_address, user_agent, created_at
  `;
  const values = [
    input.user_id ?? null,
    input.organization_id ?? null,
    input.api_key_id ?? null,
    input.api_id ?? null,
    input.method,
    input.path,
    input.endpoint,
    input.status_code,
    input.latency_ms,
    input.request_bytes ?? 0,
    input.response_bytes ?? 0,
    input.ip_address ?? null,
    input.user_agent ?? null,
  ];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Build the mandatory tenant-scope WHERE clause.
 * A user can see usage they generated themselves plus usage in
 * organizations they own or are a member of.
 */
function buildScope(filters: AnalyticsFilters): { clause: string; values: unknown[] } {
  const values: unknown[] = [filters.userId];
  let clause = `(
      user_id = $1
      OR organization_id IN (
        SELECT id FROM organizations WHERE owner_id = $1
        UNION
        SELECT organization_id FROM organization_members WHERE user_id = $1
      )
    )`;

  if (filters.organization_id) {
    values.push(filters.organization_id);
    clause += ` AND organization_id = $${values.length}`;
  }
  if (filters.api_key_id) {
    values.push(filters.api_key_id);
    clause += ` AND api_key_id = $${values.length}`;
  }
  if (filters.api_id) {
    values.push(filters.api_id);
    clause += ` AND api_id = $${values.length}`;
  }
  if (filters.from) {
    values.push(filters.from);
    clause += ` AND created_at >= $${values.length}`;
  }
  if (filters.to) {
    values.push(filters.to);
    clause += ` AND created_at < $${values.length}::timestamp + INTERVAL '1 day'`;
  }

  return { clause, values };
}


/**
 * Overall usage overview (counts, error rate, latency percentiles, bandwidth).
 */
export async function getOverview(filters: AnalyticsFilters) {
  const { clause, values } = buildScope(filters);
  const query = `
    SELECT
      COUNT(*)::int AS total_requests,
      COUNT(*) FILTER (WHERE status_code BETWEEN 200 AND 299)::int AS successful_requests,
      COUNT(*) FILTER (WHERE status_code >= 400)::int AS failed_requests,
      COUNT(*) FILTER (WHERE status_code BETWEEN 400 AND 499)::int AS client_errors,
      COUNT(*) FILTER (WHERE status_code >= 500)::int AS server_errors,
      COALESCE(AVG(latency_ms), 0) AS avg_latency_ms,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) AS p50_latency_ms,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
      percentile_cont(0.99) WITHIN GROUP (ORDER BY latency_ms) AS p99_latency_ms,
      MAX(latency_ms) AS max_latency_ms,
      COALESCE(SUM(request_bytes), 0)::bigint AS total_request_bytes,
      COALESCE(SUM(response_bytes), 0)::bigint AS total_response_bytes,
      COUNT(DISTINCT api_key_id) FILTER (WHERE api_key_id IS NOT NULL)::int AS active_api_keys,
      COUNT(DISTINCT endpoint)::int AS active_endpoints,
      COUNT(DISTINCT api_id) FILTER (WHERE api_id IS NOT NULL)::int AS active_apis
    FROM usage_records
    WHERE ${clause}
  `;
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Usage grouped by a dimension (api_key, endpoint, api, status, day, ...).
 */
export async function getGroupedUsage(filters: AnalyticsFilters, groupBy: GroupBy) {
  const { clause, values } = buildScope(filters);

  const expressions: Record<GroupBy, string> = {
    api_key: "api_key_id",
    endpoint: "endpoint",
    api: "api_id",
    status: "status_code",
    day: "CAST(created_at AS DATE)",
    organization: "organization_id",
    user: "user_id",
  };
  const expr = expressions[groupBy];

  const query = `
    SELECT
      ${expr} AS group_key,
      COUNT(*)::int AS request_count,
      COUNT(*) FILTER (WHERE status_code >= 400)::int AS error_count,
      COALESCE(AVG(latency_ms), 0) AS avg_latency_ms,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
      COALESCE(SUM(request_bytes + response_bytes), 0)::bigint AS total_bytes
    FROM usage_records
    WHERE ${clause}
    GROUP BY ${expr}
    ORDER BY request_count DESC
    LIMIT 100
  `;
  const result = await pool.query(query, values);
  return result.rows;
}


/**
 * Latency percentiles overall and per endpoint.
 */
export async function getLatencyStats(filters: AnalyticsFilters) {
  const { clause, values } = buildScope(filters);

  const overallQuery = `
    SELECT
      COUNT(*)::int AS sample_count,
      COALESCE(AVG(latency_ms), 0) AS avg_latency_ms,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) AS p50_latency_ms,
      percentile_cont(0.9) WITHIN GROUP (ORDER BY latency_ms) AS p90_latency_ms,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
      percentile_cont(0.99) WITHIN GROUP (ORDER BY latency_ms) AS p99_latency_ms,
      MIN(latency_ms) AS min_latency_ms,
      MAX(latency_ms) AS max_latency_ms
    FROM usage_records
    WHERE ${clause}
  `;
  const overall = await pool.query(overallQuery, [...values]);

  const byEndpointQuery = `
    SELECT
      endpoint,
      COUNT(*)::int AS request_count,
      COALESCE(AVG(latency_ms), 0) AS avg_latency_ms,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) AS p50_latency_ms,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
      percentile_cont(0.99) WITHIN GROUP (ORDER BY latency_ms) AS p99_latency_ms
    FROM usage_records
    WHERE ${clause}
    GROUP BY endpoint
    ORDER BY request_count DESC
    LIMIT 50
  `;
  const byEndpoint = await pool.query(byEndpointQuery, [...values]);

  return { overall: overall.rows[0], byEndpoint: byEndpoint.rows };
}


/**
 * Status code distribution (by class and exact code).
 */
export async function getStatusCodeDistribution(filters: AnalyticsFilters) {
  const { clause, values } = buildScope(filters);

  const byClassQuery = `
    SELECT
      CASE
        WHEN status_code BETWEEN 200 AND 299 THEN '2xx'
        WHEN status_code BETWEEN 300 AND 399 THEN '3xx'
        WHEN status_code BETWEEN 400 AND 499 THEN '4xx'
        WHEN status_code >= 500 THEN '5xx'
        ELSE 'other'
      END AS status_class,
      COUNT(*)::int AS request_count
    FROM usage_records
    WHERE ${clause}
    GROUP BY status_class
    ORDER BY status_class
  `;
  const byClass = await pool.query(byClassQuery, [...values]);

  const byCodeQuery = `
    SELECT status_code, COUNT(*)::int AS request_count
    FROM usage_records
    WHERE ${clause}
    GROUP BY status_code
    ORDER BY status_code
  `;
  const byCode = await pool.query(byCodeQuery, [...values]);

  return { byClass: byClass.rows, byCode: byCode.rows };
}


/**
 * Bandwidth totals overall and per endpoint / api key.
 */
export async function getBandwidth(filters: AnalyticsFilters) {
  const { clause, values } = buildScope(filters);

  const totalQuery = `
    SELECT
      COALESCE(SUM(request_bytes), 0)::bigint AS upload_bytes,
      COALESCE(SUM(response_bytes), 0)::bigint AS download_bytes,
      COALESCE(SUM(request_bytes + response_bytes), 0)::bigint AS total_bytes,
      COUNT(*)::int AS request_count
    FROM usage_records
    WHERE ${clause}
  `;
  const total = await pool.query(totalQuery, [...values]);

  const byEndpointQuery = `
    SELECT
      endpoint,
      COALESCE(SUM(request_bytes), 0)::bigint AS upload_bytes,
      COALESCE(SUM(response_bytes), 0)::bigint AS download_bytes,
      COALESCE(SUM(request_bytes + response_bytes), 0)::bigint AS total_bytes,
      COUNT(*)::int AS request_count
    FROM usage_records
    WHERE ${clause}
    GROUP BY endpoint
    ORDER BY total_bytes DESC
    LIMIT 50
  `;
  const byEndpoint = await pool.query(byEndpointQuery, [...values]);

  return { total: total.rows[0], byEndpoint: byEndpoint.rows };
}


/**
 * Historical time-series buckets (hour or day granularity).
 */
export async function getHistory(filters: AnalyticsFilters, granularity: Granularity) {
  const { clause, values } = buildScope(filters);
  const trunc = granularity === "hour" ? "hour" : "day";

  const query = `
    SELECT
      date_trunc('${trunc}', created_at) AS bucket,
      COUNT(*)::int AS request_count,
      COUNT(*) FILTER (WHERE status_code >= 400)::int AS error_count,
      COALESCE(AVG(latency_ms), 0) AS avg_latency_ms,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
      COALESCE(SUM(request_bytes + response_bytes), 0)::bigint AS total_bytes
    FROM usage_records
    WHERE ${clause}
    GROUP BY bucket
    ORDER BY bucket ASC
    LIMIT 500
  `;
  const result = await pool.query(query, values);
  return result.rows;
}


/**
 * Aggregate raw usage records into usage_daily_summaries for [fromDate, toDate].
 * Idempotent: existing summaries for the range are replaced. Returns rows written.
 */
export async function aggregateDailySummaries(fromDate: string, toDate: string): Promise<number> {
  const query = `
    WITH deleted AS (
      DELETE FROM usage_daily_summaries
      WHERE summary_date >= $1::date AND summary_date <= $2::date
      RETURNING 1
    ),
    agg AS (
      SELECT
        CAST(created_at AS DATE) AS summary_date,
        organization_id,
        user_id,
        api_key_id,
        api_id,
        endpoint,
        method,
        status_code,
        COUNT(*)::int AS request_count,
        COALESCE(SUM(latency_ms), 0)::bigint AS total_latency_ms,
        COALESCE(AVG(latency_ms), 0) AS avg_latency_ms,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) AS p50_latency_ms,
        percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
        percentile_cont(0.99) WITHIN GROUP (ORDER BY latency_ms) AS p99_latency_ms,
        MAX(latency_ms) AS max_latency_ms,
        COALESCE(SUM(request_bytes), 0)::bigint AS request_bytes,
        COALESCE(SUM(response_bytes), 0)::bigint AS response_bytes
      FROM usage_records
      WHERE CAST(created_at AS DATE) >= $1::date AND CAST(created_at AS DATE) <= $2::date
      GROUP BY summary_date, organization_id, user_id, api_key_id, api_id, endpoint, method, status_code
    )
    INSERT INTO usage_daily_summaries (summary_date, organization_id, user_id, api_key_id,
                                       api_id, endpoint, method, status_code, request_count,
                                       total_latency_ms, avg_latency_ms, p50_latency_ms,
                                       p95_latency_ms, p99_latency_ms, max_latency_ms,
                                       request_bytes, response_bytes)
    SELECT summary_date, organization_id, user_id, api_key_id, api_id, endpoint, method,
           status_code, request_count, total_latency_ms, avg_latency_ms, p50_latency_ms,
           p95_latency_ms, p99_latency_ms, max_latency_ms, request_bytes, response_bytes
    FROM agg
    RETURNING id
  `;
  const result = await pool.query(query, [fromDate, toDate]);
  return result.rows.length;
}


/**
 * List daily summaries within the caller scope.
 */
export async function getDailySummaries(filters: AnalyticsFilters) {
  const values: unknown[] = [filters.userId];
  let clause = `(
      user_id = $1
      OR organization_id IN (
        SELECT id FROM organizations WHERE owner_id = $1
        UNION
        SELECT organization_id FROM organization_members WHERE user_id = $1
      )
    )`;

  if (filters.organization_id) {
    values.push(filters.organization_id);
    clause += ` AND organization_id = $${values.length}`;
  }
  if (filters.api_key_id) {
    values.push(filters.api_key_id);
    clause += ` AND api_key_id = $${values.length}`;
  }
  if (filters.api_id) {
    values.push(filters.api_id);
    clause += ` AND api_id = $${values.length}`;
  }
  if (filters.from) {
    values.push(filters.from);
    clause += ` AND summary_date >= $${values.length}::date`;
  }
  if (filters.to) {
    values.push(filters.to);
    clause += ` AND summary_date <= $${values.length}::date`;
  }

  const query = `
    SELECT summary_date, organization_id, user_id, api_key_id, api_id, endpoint,
           method, status_code, request_count, avg_latency_ms, p50_latency_ms,
           p95_latency_ms, p99_latency_ms, max_latency_ms, request_bytes,
           response_bytes, created_at, updated_at
    FROM usage_daily_summaries
    WHERE ${clause}
    ORDER BY summary_date DESC, request_count DESC
    LIMIT 500
  `;
  const result = await pool.query(query, values);
  return result.rows;
}
