import * as eventRepository from "./event.repository.ts";
import * as analyticsService from "../analytics/analytics.service.ts";
import * as webhookService from "../webhooks/webhook.service.ts";
import * as notificationService from "../notifications/notification.service.ts";
import type {
  DomainEvent,
  ProcessEventsResult,
  PublishEventInput,
} from "./event.model.ts";
import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";
import { withRetry } from "../../../../../packages/shared/src/utils/retry.ts";
import type { PoolClient } from "pg";
import { logger } from "../../../../../packages/logger/src/logger.ts";


type Consumer = (event: DomainEvent) => Promise<unknown>;

async function analyticsConsumer(event: DomainEvent): Promise<void> {
  if (
    event.type === "analytics.aggregate_requested" ||
    event.type.startsWith("usage.")
  ) {
    const from = typeof event.payload.from === "string" ? event.payload.from : undefined;
    const to = typeof event.payload.to === "string" ? event.payload.to : undefined;
    await analyticsService.aggregateUsage(from, to);
  }
}

async function notificationsConsumer(event: DomainEvent): Promise<void> {
  const explicit = event.payload.notification as
    | { title?: unknown; message?: unknown; type?: unknown; channel?: unknown }
    | undefined;

  if (explicit && typeof explicit === "object") {
    const targetUserId =
      (typeof event.payload.notify_user_id === "string" ? event.payload.notify_user_id : null) ??
      event.user_id;
    if (!targetUserId) return;
    await notificationService.createNotification({
      user_id: targetUserId,
      organization_id: event.organization_id,
      type: typeof explicit.type === "string" ? explicit.type : event.type,
      title: typeof explicit.title === "string" ? explicit.title : "Notification",
      message: typeof explicit.message === "string" ? explicit.message : "",
      channel: explicit.channel === "email" ? "email" : "in_app",
      metadata: { event_id: event.id, event_type: event.type },
    });
    return;
  }

  if (event.type.startsWith("notification.") && event.user_id) {
    const title = typeof event.payload.title === "string" ? event.payload.title : event.type;
    const message =
      typeof event.payload.message === "string" ? event.payload.message : JSON.stringify(event.payload);
    await notificationService.createNotification({
      user_id: event.user_id,
      organization_id: event.organization_id,
      type: event.type,
      title,
      message,
      channel: "in_app",
      metadata: { event_id: event.id },
    });
  }
}

const CONSUMERS: Record<string, Consumer> = {
  analytics: analyticsConsumer,
  webhooks: (event) => webhookService.dispatchEventToWebhooks(event),
  notifications: notificationsConsumer,
};


/**
 * Publish a domain event to the transactional outbox.
 * Pass a pg client to write within an existing transaction.
 */
export async function publishEvent(
  input: PublishEventInput,
  client?: PoolClient
): Promise<DomainEvent> {
  return eventRepository.insertEvent(
    {
      ...input,
      payload: input.payload ?? {},
    },
    client
  );
}


export async function getEventById(id: string): Promise<DomainEvent> {
  const event = await eventRepository.findEventById(id);
  if (!event) {
    throw new AppError("Event not found", HTTP_STATUS.NOT_FOUND);
  }
  return event;
}

/** Tenant-scoped fetch: returns null when the event is outside the caller's scope. */
export async function getEventForUser(
  id: string,
  userId: string
): Promise<DomainEvent | null> {
  const event = await eventRepository.findEventById(id);
  if (!event) return null;
  const visible = await eventRepository.findEventsForUser(userId, { limit: 500 });
  return visible.some((e) => e.id === event.id) ? event : null;
}


export async function listEvents(
  userId: string,
  filters: { status?: string; type?: string; organization_id?: string } = {}
) {
  return eventRepository.findEventsForUser(userId, filters);
}


export async function getStats(userId?: string) {
  return eventRepository.getEventStats(userId);
}


export async function retryEvent(id: string): Promise<DomainEvent> {
  const event = await getEventById(id);
  if (event.status === "processed") {
    throw new AppError("Event already processed", HTTP_STATUS.BAD_REQUEST);
  }
  const reset = await eventRepository.resetEventForRetry(id);
  return reset as DomainEvent;
}


/**
 * Synchronously drain pending outbox events through every consumer.
 * Idempotent per consumer via processed_events; exhausted events are
 * dead-lettered (status = 'dead_letter') after max_attempts.
 */
export async function processPendingEvents(limit = 50): Promise<ProcessEventsResult> {
  const result: ProcessEventsResult = {
    processed: 0,
    failed: 0,
    dead_lettered: 0,
    skipped: 0,
  };

  const events = await eventRepository.findPendingEvents(limit);

  for (const event of events) {
    let eventFailed = false;
    let lastError: string | null = null;

    for (const [consumerName, consumer] of Object.entries(CONSUMERS)) {
      const alreadyDone = await eventRepository.isEventProcessedBy(event.id, consumerName);
      if (alreadyDone) {
        result.skipped++;
        continue;
      }

      try {
        await withRetry(async () => consumer(event), {
          maxAttempts: 2,
          baseDelayMs: 50,
          maxDelayMs: 200,
          jitter: false,
        });
        await eventRepository.recordProcessedEvent(event.id, consumerName);
        await eventRepository.insertEventDelivery({
          event_id: event.id,
          consumer: consumerName,
          status: "success",
        });
      } catch (error) {
        eventFailed = true;
        lastError = error instanceof Error ? error.message : String(error);
        await eventRepository.insertEventDelivery({
          event_id: event.id,
          consumer: consumerName,
          status: "failed",
          error: lastError,
        });
      }
    }

    if (!eventFailed) {
      await eventRepository.updateEventStatus(event.id, {
        status: "processed",
        processed_at: new Date(),
        last_error: null,
      });
      result.processed++;
    } else {
      const attempts = event.attempts + 1;
      const exhausted = attempts >= event.max_attempts;
      await eventRepository.updateEventStatus(event.id, {
        status: exhausted ? "dead_letter" : "pending",
        attempts,
        last_error: lastError,
      });
      if (exhausted) {
        result.dead_lettered++;
        logger.error(
          `Event ${event.id} (${event.type}) dead-lettered after ${attempts} attempts: ${lastError}`
        );
      } else {
        result.failed++;
      }
    }
  }

  return result;
}


/**
 * Run a named scheduled job, recording start/finish/outcome in
 * scheduled_job_runs for monitoring.
 */
export async function runScheduledJob<T>(
  jobName: string,
  fn: () => Promise<T>
): Promise<T> {
  const startedAt = new Date();
  try {
    const output = await fn();
    await eventRepository.insertScheduledJobRun({
      job_name: jobName,
      status: "success",
      details: (output ?? {}) as Record<string, unknown>,
      started_at: startedAt,
      finished_at: new Date(),
    });
    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await eventRepository.insertScheduledJobRun({
      job_name: jobName,
      status: "failed",
      error: message,
      started_at: startedAt,
      finished_at: new Date(),
    });
    throw error;
  }
}


export async function runUsageAggregationJob() {
  return runScheduledJob("usage_aggregation", async () => {
    const aggregated = await analyticsService.aggregateUsage();
    return { rows_written: aggregated.rows_written, from: aggregated.from, to: aggregated.to };
  });
}


export async function runEventProcessingJob(limit = 50) {
  return runScheduledJob("event_processing", async () => {
    const processed = await processPendingEvents(limit);
    return { ...processed };
  });
}


export async function listScheduledJobRuns(limit = 50) {
  return eventRepository.findScheduledJobRuns(limit);
}
