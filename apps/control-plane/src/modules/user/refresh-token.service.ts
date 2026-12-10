
import * as refreshTokenRepository from "./refresh-token.repository.ts";
import { hashPassword, comparePassword } from "../../../../../packages/shared/src/utils/password.ts";
import { generateAccessToken, generateRefreshToken, decodeTokenUnsafe } from "../../../../../packages/shared/src/utils/jwt.ts";
import { AppError } from "../../../../../packages/shared/src/utils/AppError.ts";
import { HTTP_STATUS } from "../../../../../packages/shared/src/constants/httpStatus.ts";


/**
 * Rotate refresh tokens: verify the old refresh token, revoke it, and issue a new access + refresh token pair.
 */
export async function rotateRefreshToken(
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string }> {

  // Decode the refresh token without verification to get jti and user_id
  const decoded = decodeTokenUnsafe(refreshToken);

  if (!decoded || !decoded.sub || !decoded.jti) {
    throw new AppError("Invalid refresh token", HTTP_STATUS.UNAUTHORIZED);
  }

  // Find the stored refresh token by user_id and jti
  const storedToken = await refreshTokenRepository.findActiveRefreshToken(
    decoded.sub,
    decoded.jti
  );

  if (!storedToken) {
    throw new AppError("Invalid or revoked refresh token", HTTP_STATUS.UNAUTHORIZED);
  }

  // Check if the token is expired
  if (new Date(storedToken.expires_at) < new Date()) {
    throw new AppError("Refresh token expired", HTTP_STATUS.UNAUTHORIZED);
  }

  // Verify the presented token against the stored hash
  const isTokenValid = await comparePassword(storedToken.token_hash, refreshToken);

  if (!isTokenValid) {
    throw new AppError("Invalid refresh token", HTTP_STATUS.UNAUTHORIZED);
  }

  // Revoke the old token
  await refreshTokenRepository.revokeRefreshTokenByJti(
    decoded.sub,
    decoded.jti
  );

  // Generate new token pair
  const payload = {
    sub: decoded.sub,
  };

  const newAccessToken = generateAccessToken(payload);
  const newRefreshToken = generateRefreshToken(payload);

  // Decode the new refresh token to get its jti
  const newDecoded = decodeTokenUnsafe(newRefreshToken);
  if (!newDecoded || !newDecoded.jti) {
    throw new AppError("Failed to generate refresh token", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  // Store the new refresh token hash
  const newTokenHash = await hashPassword(newRefreshToken);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await refreshTokenRepository.createRefreshToken({
    user_id: decoded.sub,
    jti: newDecoded.jti,
    token_hash: newTokenHash,
    expires_at: expiresAt,
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}


/**
 * Revoke a refresh token (logout).
 */
export async function revokeRefreshTokenService(
  refreshToken: string
): Promise<void> {

  const decoded = decodeTokenUnsafe(refreshToken);

  if (decoded && decoded.sub && decoded.jti) {
    await refreshTokenRepository.revokeRefreshTokenByJti(
      decoded.sub,
      decoded.jti
    );
  }
}


/**
 * Revoke all refresh tokens for a user (logout all sessions).
 */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  await refreshTokenRepository.revokeAllRefreshTokens(userId);
}
