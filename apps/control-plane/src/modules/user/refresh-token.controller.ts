
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as refreshTokenService from "./refresh-token.service.ts";


// Refresh token rotation
export const refreshTokenSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1),
  }).strict(),
});


export async function rotateToken(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const result = refreshTokenSchema.safeParse({ body: req.body });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation error",
        errors: result.error.issues,
      });
    }

    const { accessToken, refreshToken: newRefreshToken } =
      await refreshTokenService.rotateRefreshToken(req.body.refreshToken);

    return res.status(200).json({
      success: true,
      message: "Token rotated successfully",
      data: {
        accessToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
}


// Logout - revoke a specific refresh token
export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const result = refreshTokenSchema.safeParse({ body: req.body });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation error",
        errors: result.error.issues,
      });
    }

    await refreshTokenService.revokeRefreshTokenService(req.body.refreshToken);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
}


// Logout all - revoke all refresh tokens for the authenticated user
export async function logoutAll(
  req: Request & { user?: { id: string } },
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    await refreshTokenService.revokeAllUserTokens(userId);

    return res.status(200).json({
      success: true,
      message: "Logged out from all sessions",
    });
  } catch (error) {
    next(error);
  }
}
