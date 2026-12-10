import { logger } from "../../../packages/logger/src/logger.ts";
import pool from "../../../packages/database/src/connection.ts";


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

  async start() {
    this.running = true;
    logger.info("Job processor started");

    while (this.running) {
      try {
        const job = await this.fetchNextJob();
        if (job) {
          await this.processJob(job);
        }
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

  private async processUsageAnalytics(job: Job) {
    // Aggregate API usage metrics
    logger.info("Processing usage analytics job");
  }

  private async processWebhookDelivery(job: Job) {
    // Deliver webhook events to registered URLs
    logger.info("Processing webhook delivery job");
  }

  private async processBillingInvoice(job: Job) {
    // Generate billing invoices for API usage
    logger.info("Processing billing invoice job");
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
