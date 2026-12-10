import cors from "cors";
import { env } from "../../../../packages/shared/src/config/env.ts";


/// cors middleware
export const corsMiddleware = cors({
  origin: env.CLIENT_URL,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
});
