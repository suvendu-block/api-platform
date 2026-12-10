import pool from "../../../../../packages/database/src/connection.ts";

export interface RefreshToken {
  id: string;
  user_id: string;
  jti: string;
  token_hash: string;
  expires_at: Date;
  created_at: Date;
  revoked_at: Date | null;
}

export interface CreateRefreshTokenInput {
  user_id: string;
  jti: string;
  token_hash: string;
  expires_at: Date;
}


/**
 * Create a new refresh token record.
 */
export async function createRefreshToken(
  input: CreateRefreshTokenInput
): Promise<RefreshToken> {
  const query = `
    INSERT INTO refresh_tokens (user_id, jti, token_hash, expires_at)
    VALUES ($1, $2, $3, $4)
    RETURNING id, user_id, jti, token_hash, expires_at, created_at, revoked_at
  `;
  const values = [input.user_id, input.jti, input.token_hash, input.expires_at];
  const result = await pool.query(query, values);
  return result.rows[0];
}


/**
 * Find an active (non-revoked, non-expired) refresh token by user ID and JTI.
 */
export async function findActiveRefreshToken(
  userId: string,
  jti: string
): Promise<RefreshToken | null> {
  const query = `
    SELECT id, user_id, jti, token_hash, expires_at, created_at, revoked_at
    FROM refresh_tokens
    WHERE user_id = $1 AND jti = $2 AND revoked_at IS NULL
    LIMIT 1
  `;
  const result = await pool.query(query, [userId, jti]);
  return result.rows[0] ?? null;
}


/**
 * Revoke a refresh token by setting revoked_at to NOW().
 */
export async function revokeRefreshTokenByJti(
  userId: string,
  jti: string
): Promise<boolean> {
  const query = `
    UPDATE refresh_tokens
    SET revoked_at = NOW()
    WHERE user_id = $1 AND jti = $2 AND revoked_at IS NULL
  `;
  const result = await pool.query(query, [userId, jti]);
  return (result.rowCount ?? 0) > 0;
}


/**
 * Revoke all refresh tokens for a user.
 */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  const query = `
    UPDATE refresh_tokens
    SET revoked_at = NOW()
    WHERE user_id = $1 AND revoked_at IS NULL
  `;
  await pool.query(query, [userId]);
}


/**
 * Delete expired and revoked refresh tokens.
 */
export async function deleteExpiredRefreshTokens(): Promise<void> {
  const query = `
    DELETE FROM refresh_tokens
    WHERE expires_at < NOW() OR revoked_at IS NOT NULL
  `;
  await pool.query(query);
}
