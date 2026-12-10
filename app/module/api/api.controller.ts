
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as apiService from "./api.service.ts";
import type { AuthenticatedRequest } from "../../middleware/authenticate.js";
import {
  registerAPISchema,
  updateAPISchema,
  apiIdSchema,
  createAPIVersionSchema,
  versionIdSchema,
  createAPIEndpointSchema,
} from "./api.validators.js";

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

// Register API
export async function registerAPI(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(registerAPISchema, { body: req.body }, res)) return;

    const api = await apiService.registerAPI(
      {
        name: req.body.name,
        description: req.body.description,
        slug: req.body.slug,
        organization_id: req.body.organization_id,
        owner_id: req.user!.id,
        base_url: req.body.base_url,
        category: req.body.category,
        tags: req.body.tags,
        health_check_path: req.body.health_check_path,
        health_check_interval: req.body.health_check_interval,
      },
      req.user!.id
    );

    return res.status(201).json({
      success: true,
      message: "API registered successfully",
      data: api,
    });
  } catch (error) {
    next(error);
  }
}

// Get API By ID
export async function getAPIById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const api = await apiService.getAPIById(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API fetched successfully",
      data: api,
    });
  } catch (error) {
    next(error);
  }
}

// List APIs by Organization
export async function listAPIsByOrganization(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const apis = await apiService.listAPIsByOrganization(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "APIs fetched successfully",
      data: apis,
    });
  } catch (error) {
    next(error);
  }
}

// List Published APIs
export async function listPublishedAPIs(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const apis = await apiService.listPublishedAPIs();

    return res.status(200).json({
      success: true,
      message: "Published APIs fetched successfully",
      data: apis,
    });
  } catch (error) {
    next(error);
  }
}

// Update API
export async function updateAPI(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(updateAPISchema, { body: req.body }, res)) return;

    const api = await apiService.updateAPI(
      req.params.id as string,
      {
        name: req.body.name,
        description: req.body.description,
        slug: req.body.slug,
        base_url: req.body.base_url,
        is_published: req.body.is_published,
        is_active: req.body.is_active,
        category: req.body.category,
        tags: req.body.tags,
        health_check_path: req.body.health_check_path,
        health_check_interval: req.body.health_check_interval,
      },
      req.user!.id
    );

    return res.status(200).json({
      success: true,
      message: "API updated successfully",
      data: api,
    });
  } catch (error) {
    next(error);
  }
}

// Publish API
export async function publishAPI(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const api = await apiService.publishAPI(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API published successfully",
      data: api,
    });
  } catch (error) {
    next(error);
  }
}

// Unpublish API
export async function unpublishAPI(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const api = await apiService.unpublishAPI(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API unpublished successfully",
      data: api,
    });
  } catch (error) {
    next(error);
  }
}

// Delete API
export async function deleteAPI(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    await apiService.deleteAPI(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}

// Create API Version
export async function createAPIVersion(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createAPIVersionSchema, { body: req.body }, res)) return;

    const version = await apiService.createAPIVersion({
      api_id: req.params.id as string,
      version: req.body.version,
      description: req.body.description,
      is_default: req.body.is_default,
      openapi_spec: req.body.openapi_spec,
    });

    return res.status(201).json({
      success: true,
      message: "API version created successfully",
      data: version,
    });
  } catch (error) {
    next(error);
  }
}

// List API Versions
export async function listAPIVersions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const versions = await apiService.listAPIVersions(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API versions fetched successfully",
      data: versions,
    });
  } catch (error) {
    next(error);
  }
}

// Create API Endpoint
export async function createAPIEndpoint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(createAPIEndpointSchema, { body: req.body }, res)) return;

    const endpoint = await apiService.createAPIEndpoint({
      api_id: req.params.id as string,
      version_id: req.body.version_id,
      path: req.body.path,
      method: req.body.method,
      description: req.body.description,
      upstream_path: req.body.upstream_path,
      upstream_method: req.body.upstream_method,
    });

    return res.status(201).json({
      success: true,
      message: "API endpoint created successfully",
      data: endpoint,
    });
  } catch (error) {
    next(error);
  }
}

// List API Endpoints
export async function listAPIEndpoints(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const endpoints = await apiService.listAPIEndpoints(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API endpoints fetched successfully",
      data: endpoints,
    });
  } catch (error) {
    next(error);
  }
}

// Get API documentation (OpenAPI spec)
export async function getApiDocumentation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;

    const docs = await apiService.getApiDocumentation(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "API documentation fetched successfully",
      data: docs,
    });
  } catch (error) {
    next(error);
  }
}

// Get API version documentation (OpenAPI spec)
export async function getApiVersionDocumentation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(apiIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(versionIdSchema, { params: req.params }, res)) return;

    const docs = await apiService.getApiVersionDocumentation(
      req.params.id as string,
      req.params.versionId as string
    );

    return res.status(200).json({
      success: true,
      message: "API version documentation fetched successfully",
      data: docs,
    });
  } catch (error) {
    next(error);
  }
}
