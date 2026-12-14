import * as metricsRepository from "./metrics.repository.ts";
import { listCircuitBreakers } from "../../../../../packages/shared/src/utils/circuitBreaker.ts";


export async function getMetrics() {
  const snapshot = await metricsRepository.getMetricsSnapshot();
  const breakers = listCircuitBreakers();

  return {
    ...snapshot,
    circuit_breakers: breakers.map((b) => ({
      key: b.key,
      state: b.state,
      failure_count: b.failureCount,
    })),
    timestamp: new Date().toISOString(),
  };
}


export async function getPrometheusMetrics(): Promise<string> {
  const snapshot = await metricsRepository.getMetricsSnapshot();
  const breakers = listCircuitBreakers();
  const lines: string[] = [];

  const gauge = (name: string, help: string, value: number, labels?: string) => {
    lines.push(`# HELP ${name} ${help}`);
    lines.push(`# TYPE ${name} gauge`);
    lines.push(labels ? `${name}{${labels}} ${value}` : `${name} ${value}`);
  };

  gauge("api_platform_database_up", "Database reachability (1 = up)", snapshot.database_up);
  gauge("api_platform_http_requests_total", "Total tracked HTTP requests", snapshot.total_requests);
  gauge("api_platform_http_avg_latency_ms", "Average tracked latency in ms", snapshot.avg_latency_ms);
  gauge("api_platform_events_pending", "Pending outbox events", snapshot.pending_events);
  gauge("api_platform_events_dead_letter", "Dead-lettered outbox events", snapshot.dead_letter_events);

  for (const [statusClass, count] of Object.entries(snapshot.requests_by_status_class)) {
    gauge(
      "api_platform_http_requests_by_status_class",
      "Tracked requests by status class",
      count,
      `status_class="${statusClass}"`
    );
  }
  for (const [status, count] of Object.entries(snapshot.events_by_status)) {
    gauge("api_platform_events_by_status", "Outbox events by status", count, `status="${status}"`);
  }
  for (const [status, count] of Object.entries(snapshot.webhook_deliveries_by_status)) {
    gauge(
      "api_platform_webhook_deliveries_by_status",
      "Webhook deliveries by status",
      count,
      `status="${status}"`
    );
  }
  for (const [status, count] of Object.entries(snapshot.subscriptions_by_status)) {
    gauge(
      "api_platform_subscriptions_by_status",
      "Subscriptions by status",
      count,
      `status="${status}"`
    );
  }
  for (const breaker of breakers) {
    gauge(
      "api_platform_circuit_breaker_state",
      "Circuit breaker state (0=closed, 1=open, 2=half-open)",
      breaker.state === "open" ? 1 : breaker.state === "half-open" ? 2 : 0,
      `key="${breaker.key}"`
    );
  }

  lines.push(`# HELP api_platform_up Process up`);
  lines.push(`# TYPE api_platform_up gauge`);
  lines.push(`api_platform_up 1`);

  return lines.join("\n") + "\n";
}
