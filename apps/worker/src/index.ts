import { logger } from "../../../packages/logger/src/logger.ts";
import pool from "../../../packages/database/src/connection.ts";
import { aggregateUsage } from "../../control-plane/src/modules/analytics/analytics.service.ts";
import {
  processPendingEvents,
  runScheduledJob,
} from "../../control-plane/src/modules/events/event.service.ts";
import {
  generateDueInvoices,
  generateInvoice,
} from "../../control-plane/src/modules/billing/billing.service.ts";
import * as webhookService from "../../control-plane/src/modules/webhooks/webhook.service.ts";


interface Job {
  id: string;
  type: string;
  payload: any;
  status: "pending" | "processing" | "completed" | "failed";
  created_at: Date;
  updated_at: Date;
  attempts: number;
  max_attempts: number;
  error?: string;
}


/**
 * Background job processor for analytics, webhooks, billing, etc.
 */
class JobProcessor {
  private running = false;
  private lastAggregationAt = 0;
  private lastEventProcessingAt = 0;
  private lastBillingAt = 0;
  private static readonly AGGREGATION_INTERVAL_MS = 60_000;
  private static readonly EVENT_INTERVAL_MS = 15_000;
  private static readonly BILLING_INTERVAL_MS = 300_000;

  async start() {
    this.running = true;
    logger.info("Job processor started");

    while (this.running) {
      try {
        const job = await this.fetchNextJob();
        if (job) {
          await this.processJob(job);
        }
        await this.runPeriodicAggregation();
        await this.runPeriodicEventProcessing();
        await this.runPeriodicBilling();
      } catch (error) {
        logger.error(`Job processor error: ${error instanceof Error ? error.message : String(error)}`);
      }

      // Poll interval
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }

  stop() {
    this.running = false;
    logger.info("Job processor stopped");
  }

  private async fetchNextJob(): Promise<Job | null> {
    // In production, this would use a queue like RabbitMQ or BullMQ
    const result = await pool.query(
      `SELECT * FROM background_jobs WHERE status = 'pending' ORDER BY created_at ASC LIMIT 1`
    );
    return result.rows[0] ?? null;
  }

  private async processJob(job: Job) {
    logger.info(`Processing job ${job.id} of type ${job.type}`);

    try {
      switch (job.type) {
        case "usage_analytics":
          await this.processUsageAnalytics(job);
          break;
        case "webhook_delivery":
          await this.processWebhookDelivery(job);
          break;
        case "billing_invoice":
          await this.processBillingInvoice(job);
          break;
        case "billing_invoices":
          await this.processBillingInvoice(job);
          break;
        case "event_processing":
          await runScheduledJob("event_processing", async () => processPendingEvents(50));
          break;
        default:
          logger.warn(`Unknown job type: ${job.type}`);
      }

      await pool.query(
        `UPDATE background_jobs SET status = 'completed', updated_at = NOW() WHERE id = $1`,
        [job.id]
      );
    } catch (error) {
      const attempts = job.attempts + 1;
      const status = attempts >= job.max_attempts ? "failed" : "pending";

      await pool.query(
        `UPDATE background_jobs SET status = $1, attempts = $2, error = $3, updated_at = NOW() WHERE id = $4`,
        [status, attempts, error instanceof Error ? error.message : String(error), job.id]
      );

      logger.error(`Job ${job.id} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async runPeriodicAggregation() {
    const now = Date.now();
    if (now - this.lastAggregationAt < JobProcessor.AGGREGATION_INTERVAL_MS) {
      return;
    }
    this.lastAggregationAt = now;

    try {
      const result = await aggregateUsage();
      logger.info(
        `Periodic usage aggregation wrote ${result.rows_written} summary rows (${result.from} to ${result.to})`
      );
    } catch (error) {
      logger.error(
        `Periodic usage aggregation failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async runPeriodicEventProcessing() {
    const now = Date.now();
    if (now - this.lastEventProcessingAt < JobProcessor.EVENT_INTERVAL_MS) {
      return;
    }
    this.lastEventProcessingAt = now;

    try {
      const result = await runScheduledJob("event_processing", async () => {
        return processPendingEvents(50);
      });
      if (result.processed > 0 || result.failed > 0 || result.dead_lettered > 0) {
        logger.info(
          `Processed outbox events: ${result.processed} processed, ${result.failed} failed, ${result.dead_lettered} dead-lettered`
        );
      }
    } catch (error) {
      logger.error(
        `Periodic event processing failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async runPeriodicBilling() {
    const now = Date.now();
    if (now - this.lastBillingAt < JobProcessor.BILLING_INTERVAL_MS) {
      return;
    }
    this.lastBillingAt = now;

    try {
      const result = await runScheduledJob("billing_invoices", async () => {
        return generateDueInvoices();
      });
      logger.info(`Periodic billing generated ${result.generated} invoices`);
    } catch (error) {
      logger.error(
        `Periodic billing failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async processUsageAnalytics(job: Job) {
    const from = typeof job.payload?.from === "string" ? job.payload.from : undefined;
    const to = typeof job.payload?.to === "string" ? job.payload.to : undefined;
    const result = await aggregateUsage(from, to);
    this.lastAggregationAt = Date.now();
    logger.info(
      `Usage analytics job aggregated ${result.rows_written} summary rows (${result.from} to ${result.to})`
    );
  }

  private async processWebhookDelivery(job: Job) {
    // Deliver webhook events to registered URLs
    const webhookId = typeof job.payload?.webhook_id === "string" ? job.payload.webhook_id : null;
    if (!webhookId) {
      logger.info("Processing webhook delivery job");
      return;
    }
    const webhook = await webhookService.getWebhookById(webhookId);
    const eventType =
      typeof job.payload?.event_type === "string" ? job.payload.event_type : "webhook.test";
    const payload =
      job.payload?.payload && typeof job.payload.payload === "object"
        ? job.payload.payload
        : { event: eventType, job_id: job.id };
    const delivery = await webhookService.deliverWebhook(webhook, {
      eventType,
      payload,
      eventId: typeof job.payload?.event_id === "string" ? job.payload.event_id : null,
    });
    logger.info(`Webhook delivery ${delivery.id} finished with status ${delivery.status}`);
  }

  private async processBillingInvoice(job: Job) {
    // Generate billing invoices for API usage
    const subscriptionId =
      typeof job.payload?.subscription_id === "string" ? job.payload.subscription_id : null;
    if (subscriptionId) {
      const invoice = await generateInvoice(subscriptionId);
      logger.info(`Generated invoice ${invoice.id} for subscription ${subscriptionId}`);
      return;
    }
    const result = await generateDueInvoices();
    logger.info(`Billing invoice job generated ${result.generated} invoices`);
  }
}


const processor = new JobProcessor();

// Graceful shutdown
process.on("SIGTERM", () => {
  processor.stop();
  process.exit(0);
});

process.on("SIGINT", () => {
  processor.stop();
  process.exit(0);
});

processor.start();

export { JobProcessor, processor };
