import http from "k6/http";
import { check, sleep } from "k6";

// Load test for the control plane.
// Usage: k6 run scripts/load-test.js
// Env: BASE_URL (default http://localhost:5000), VUS, DURATION

const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";

export const options = {
  scenarios: {
    ramp: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP_UP || "1m", target: Number(__ENV.VUS || 20) },
        { duration: __ENV.DURATION || "3m", target: Number(__ENV.VUS || 20) },
        { duration: "1m", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<1000"],
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { "health is 200": (r) => r.status === 200 });

  const metrics = http.get(`${BASE_URL}/metrics`);
  check(metrics, { "metrics is 200": (r) => r.status === 200 });

  sleep(1);
}
