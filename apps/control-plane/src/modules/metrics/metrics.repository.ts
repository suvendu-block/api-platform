import pool from "../../../../../packages/database/src/connection.ts";


export async function getMetricsSnapshot() {
  const [usageTotals, byStatusClass, eventCounts, webhookCounts, subscriptionCounts, dbCheck] =
    await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total_requests,
                COALESCE(AVG(latency_ms), 0) AS avg_latency_ms
         FROM usage_records`
      ),
      pool.query(
        `SELECT CASE
                  WHEN status_code BETWEEN 200 AND 299 THEN '2xx'
                  WHEN status_code BETWEEN 300 AND 399 THEN '3xx'
                  WHEN status_code BETWEEN 400 AND 499 THEN '4xx'
                  WHEN status_code >= 500 THEN '5xx'
                  ELSE 'other'
                END AS status_class,
                COUNT(*)::int AS count
         FROM usage_records
         GROUP BY status_class`
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count FROM events GROUP BY status`
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count FROM webhook_deliveries GROUP BY status`
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count FROM subscriptions GROUP BY status`
      ),
      pool.query(`SELECT 1 AS ok`).catch(() => null),
    ]);

  return {
    database_up: dbCheck ? 1 : 0,
    total_requests: usageTotals.rows[0]?.total_requests ?? 0,
    avg_latency_ms: Number(usageTotals.rows[0]?.avg_latency_ms ?? 0),
    requests_by_status_class: Object.fromEntries(
      byStatusClass.rows.map((r: any) => [r.status_class, r.count as number])
    ) as Record<string, number>,
    events_by_status: Object.fromEntries(
      eventCounts.rows.map((r: any) => [r.status, r.count as number])
    ) as Record<string, number>,
    webhook_deliveries_by_status: Object.fromEntries(
      webhookCounts.rows.map((r: any) => [r.status, r.count as number])
    ) as Record<string, number>,
    subscriptions_by_status: Object.fromEntries(
      subscriptionCounts.rows.map((r: any) => [r.status, r.count as number])
    ) as Record<string, number>,
    pending_events: (eventCounts.rows.find((r: any) => r.status === "pending")?.count as number) ?? 0,
    dead_letter_events:
      (eventCounts.rows.find((r: any) => r.status === "dead_letter")?.count as number) ?? 0,
  };
}
