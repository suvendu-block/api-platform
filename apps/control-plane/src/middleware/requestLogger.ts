import pinoHttp from "pino-http";
import { logger } from "../../../../packages/logger/src/logger.ts";


/// requesting logger 
export const requestLogger = pinoHttp({
  logger,

  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },

  customSuccessMessage(req, res) {
    return `${req.method} ${req.url} - ${res.statusCode}`;
  },
});
