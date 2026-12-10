import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import pinoHttp from "pino-http";
import pool from '../api platform/app/config/database.ts';
import userRoutes from './app/routes/user.routes.ts';
import organizationRoutes from './app/module/organization/organization.routes.ts';
import organizationSettingsRoutes from './app/module/organization/organization-settings.routes.ts';
import apiRoutes from './app/module/api/api.routes.ts';
import auditLogRoutes from './app/module/audit-logs/audit-log.routes.ts';
import apiHealthRoutes from './app/module/api-health/api-health.routes.ts';
import apiKeyRoutes from './app/module/api-keys/api-key.routes.ts';
import { errorHandler } from './app/middleware/ErrorHandler.ts';
import { logger } from './app/config/logger.ts';
import { auditLogger } from './app/middleware/auditLogger.ts';


dotenv.config();


const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(pinoHttp({ logger }));
app.use(auditLogger);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: "Too many requests, please try again later",
  },
});

app.use("/users", apiLimiter, userRoutes);
app.use("/organizations", organizationRoutes);
app.use("/organizations/:organizationId/settings", organizationSettingsRoutes);
app.use("/apis", apiRoutes);
app.use("/audit-logs", auditLogRoutes);
app.use("/apis/:apiId/health", apiHealthRoutes);
app.use("/api-keys", apiKeyRoutes);

app.use(errorHandler);


/// port configuration
const PORT = process.env.PORT || 3000;


/// server start function 
const serverStart = async () => {

    try {
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        })
    } catch (error) {
        console.error("Error from serverStart function: ", error);
    }
}


/// server start call
serverStart();


/// db connection test function
const initializeDatabase = async () => {
  try {
    const fs = await import("fs");
    const path = await import("path");
    const schemaPath = path.resolve(
      "database/schema.sql"
    );
    const schema = fs.readFileSync(schemaPath, "utf8");
    await pool.query(schema);
    console.log("Database schema initialized");
  } catch (error) {
    console.error("Database schema initialization error: ", error);
  }
};

const dbConnectionTest = async () => {
  try {
    const client = await pool.connect();
    console.log("Database connection successful");
    client.release();
  } catch (error) {
    console.error("Database connection error: ", error);
  }
};

await initializeDatabase();
dbConnectionTest();
