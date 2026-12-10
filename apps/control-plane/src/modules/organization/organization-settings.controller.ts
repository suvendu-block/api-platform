
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as orgSettingsService from "./organization-settings.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.ts";
import {
  upsertOrganizationSettingSchema,
  settingKeySchema,
} from "./organization-settings.validators.ts";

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

// Upsert organization setting
export async function upsertOrganizationSetting(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (
      !validateRequest(upsertOrganizationSettingSchema, { body: req.body }, res)
    ) return;

    const setting = await orgSettingsService.upsertOrganizationSetting({
      organization_id: req.params.organizationId as string,
      key: req.body.key,
      value: req.body.value,
    });

    return res.status(200).json({
      success: true,
      message: "Setting saved successfully",
      data: setting,
    });
  } catch (error) {
    next(error);
  }
}

// Get organization setting by key
export async function getOrganizationSetting(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(settingKeySchema, { params: req.params }, res)) return;

    const setting = await orgSettingsService.getOrganizationSetting(
      req.params.organizationId as string,
      req.params.key as string
    );

    if (!setting) {
      return res.status(404).json({
        success: false,
        message: "Setting not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Setting fetched successfully",
      data: setting,
    });
  } catch (error) {
    next(error);
  }
}

// Get all organization settings
export async function getOrganizationSettings(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const settings = await orgSettingsService.getOrganizationSettings(
      req.params.organizationId as string
    );

    return res.status(200).json({
      success: true,
      message: "Settings fetched successfully",
      data: settings,
    });
  } catch (error) {
    next(error);
  }
}

// Delete organization setting
export async function deleteOrganizationSetting(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(settingKeySchema, { params: req.params }, res)) return;

    const deleted = await orgSettingsService.deleteOrganizationSetting(
      req.params.organizationId as string,
      req.params.key as string
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Setting not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Setting deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}
