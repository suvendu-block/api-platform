import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

interface AccessTokenPayload {
  sub: string;
  role?: string;
}



/// authenticate 
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role?: string;
  };
}



/// Authenticate middleware
export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;


    // Check if the authorization header is present and starts with "Bearer "
    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];


    // Check if the token is present
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Invalid authorization header",
      });
    }


    // decoded for the access token
    const decoded = jwt.verify(
      token,
      process.env.JWT_ACCESS_SECRET!
    ) as AccessTokenPayload;

    
    // Check if the decoded payload has a valid user ID
    if (typeof decoded.sub !== "string" || !decoded.sub) {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload",
      });
    }

    req.user = {
      id: decoded.sub,
      role: decoded.role,
    };

    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired access token",
    });
  }
}