import type { Response, NextFunction } from "express";
import { z } from "zod";
import * as eventService from "./event.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import type { DomainEvent } from "./event.model.ts";
import {
  eventIdSchema,
  listEventsQuerySchema,
  processEventsSchema,
  publishEventSchema,
} from "./event.validators.ts";


function validateRequest(
  schema: z.ZodType<any>,
  input: unknown,
  res: Response
): boolean {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Validation error",
      errors: result.error.issues,
    });
    return false;
  }
  return true;
}

function serialize(event: DomainEvent) {
  return {
    id: event.id,
    type: event.type,
    aggregate_type: event.aggregate_type,
    aggregate_id: event.aggregate_id,
    user_id: event.user_id,
    organization_id: event.organization_id,
    payload: event.payload,
    status: event.status,
    attempts: event.attempts,
    max_attempts: event.max_attempts,
    last_error: event.last_error,
    event_key: event.event_key,
    created_at: event.created_at,
    updated_at: event.updated_at,
    processed_at: event.processed_at,
  };
}

// POST /events
export async function publishEvent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(publishEventSchema, { body: req.body }, res)) return;
    const event = await eventService.publishEvent({
      type: req.body.type,
      aggregate_type: req.body.aggregate_type ?? null,
      aggregate_id: req.body.aggregate_id ?? null,
      user_id: req.user!.id,
      organization_id: req.body.organization_id ?? null,
      payload: req.body.payload ?? {},
      event_key: req.body.event_key ?? null,
    });
    return res.status(201).json({
      success: true,
      message: "Event published successfully",
      data: serialize(event),
    });
  } catch (error) {
    next(error);
  }
}

// GET /events
export async function listEvents(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(listEventsQuerySchema, { query: req.query }, res)) return;
    const events = await eventService.listEvents(req.user!.id, {
      status: req.query.status as string | undefined,
      type: req.query.type as string | undefined,
      organization_id: req.query.organization_id as string | undefined,
    });
    return res.status(200).json({
      success: true,
      message: "Events fetched successfully",
      data: events.map(serialize),
    });
  } catch (error) {
    next(error);
  }
}

// GET /events/stats
export async function getEventStats(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const stats = await eventService.getStats(req.user!.id);
    return res.status(200).json({
      success: true,
      message: "Event stats fetched successfully",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
}

// GET /events/scheduled-jobs
export async function listScheduledJobs(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const runs = await eventService.listScheduledJobRuns();
    return res.status(200).json({
      success: true,
      message: "Scheduled job runs fetched successfully",
      data: runs.map((run) => ({
        id: run.id,
        job_name: run.job_name,
        status: run.status,
        details: run.details,
        error: run.error,
        started_at: run.started_at,
        finished_at: run.finished_at,
      })),
    });
  } catch (error) {
    next(error);
  }
}

// GET /events/:id
export async function getEventById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(eventIdSchema, { params: req.params }, res)) return;
    const event = await eventService.getEventForUser(req.params.id as string, req.user!.id);
    if (!event) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }
    return res.status(200).json({
      success: true,
      message: "Event fetched successfully",
      data: serialize(event),
    });
  } catch (error) {
    next(error);
  }
}

// POST /events/process - drain the outbox now (also run by the worker)
export async function processEvents(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(processEventsSchema, { body: req.body ?? {} }, res)) return;
    const limit = (req.body?.limit as number | undefined) ?? 50;
    const result = await eventService.runEventProcessingJob(limit);
    return res.status(200).json({
      success: true,
      message: "Pending events processed",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// POST /events/:id/retry - requeue a failed/dead-lettered event
export async function retryEvent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(eventIdSchema, { params: req.params }, res)) return;
    const existing = await eventService.getEventForUser(req.params.id as string, req.user!.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }
    const event = await eventService.retryEvent(existing.id);
    return res.status(200).json({
      success: true,
      message: "Event requeued for processing",
      data: serialize(event),
    });
  } catch (error) {
    next(error);
  }
}
