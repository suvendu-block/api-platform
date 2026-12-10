
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as organizationService from "./organization.service.js";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
  organizationIdSchema,
} from "./organization.validators.js";
import type { AuthenticatedRequest } from "../../middleware/authenticate.js";

// Validate request against a Zod schema; returns false and sends 400 if invalid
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

// Create Organization
export async function createOrganization(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createOrganizationSchema, { body: req.body }, res)) return;

    const org = await organizationService.createOrganization({
      name: req.body.name,
      slug: req.body.slug,
      owner_id: req.user!.id,
    });

    return res.status(201).json({
      success: true,
      message: "Organization created successfully",
      data: org,
    });
  } catch (error) {
    next(error);
  }
}

// Get Organization By ID
export async function getOrganizationById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(organizationIdSchema, { params: req.params }, res)) return;

    const org = await organizationService.getOrganizationById(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "Organization fetched successfully",
      data: org,
    });
  } catch (error) {
    next(error);
  }
}

// Update Organization
export async function updateOrganization(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(organizationIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(updateOrganizationSchema, { body: req.body }, res)) return;

    const org = await organizationService.updateOrganization(
      req.params.id as string,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Organization updated successfully",
      data: org,
    });
  } catch (error) {
    next(error);
  }
}

// Delete Organization
export async function deleteOrganization(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(organizationIdSchema, { params: req.params }, res)) return;

    await organizationService.deleteOrganization(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "Organization deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}
