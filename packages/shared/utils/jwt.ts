import jwt from "jsonwebtoken";
import { env } from "../../../app/config/env.ts";
import crypto from "crypto";


interface TokenPayload {
  sub: string;
  email?: string;
  role?: string;
  jti?: string;
}


/// Generates a signed JWT access token.
export function generateAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: "15m",
    issuer: "api-platform",
    jwtid: crypto.randomUUID(),
  });
}


/// Generates a signed JWT refresh token.
export function generateRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: "7d",
    issuer: "api-platform",
    jwtid: crypto.randomUUID(),
  });
}


/// Verifies and decodes a JWT access token.
export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: "api-platform",
  }) as TokenPayload;
}


/// Verifies and decodes a JWT refresh token.
export function verifyRefreshToken(token: string): TokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, {
    issuer: "api-platform",
  }) as TokenPayload;
}


/// Decodes a JWT without verifying signature (used for refresh token lookup).
export function decodeTokenUnsafe(token: string): TokenPayload | null {
  try {
    return jwt.decode(token) as TokenPayload;
  } catch {
    return null;
  }
}
