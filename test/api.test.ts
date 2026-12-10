import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:5000";

async function registerAndLogin(request: any, suffix: string) {
  const email = `apiuser${suffix}@example.com`;
  const password = "password123";

  await request.post(`${BASE_URL}/users/register`, {
    data: { name: "API Test User", email, password },
  });

  const loginRes = await request.post(`${BASE_URL}/users/login`, {
    data: { email, password },
  });

  expect(loginRes.status()).toBe(200);
  const loginBody = await loginRes.json();
  expect(loginBody.success).toBe(true);
  expect(loginBody.data.tokens.accessToken).toBeDefined();

  return loginBody.data.tokens.accessToken;
}

async function createOrganization(request: any, accessToken: string, suffix: string) {
  const response = await request.post(`${BASE_URL}/organizations`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    data: {
      name: `Test Org ${suffix}`,
      slug: `test-org-${suffix}`,
    },
  });

  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data.id;
}

test.describe("API Management API", () => {
  let accessToken: string;
  let organizationId: string;
  let createdApiId: string;
  let createdVersionId: string;
  let createdEndpointId: string;

  test.beforeAll(async ({ request }) => {
    const suffix = String(Date.now());
    accessToken = await registerAndLogin(request, suffix);
    organizationId = await createOrganization(request, accessToken, suffix);
  });

  test("POST /apis - registers a new API", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/apis`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Test API",
        description: "A test API for integration testing",
        slug: `test-api-${Date.now()}`,
        organization_id: organizationId,
        base_url: "https://api.example.com",
        category: "payments",
        tags: ["v1", "public"],
        health_check_path: "/health",
        health_check_interval: 60,
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id");
    expect(body.data).toHaveProperty("name", "Test API");
    expect(body.data).toHaveProperty("slug");
    expect(body.data.is_published).toBe(false);
    expect(body.data.is_active).toBe(true);

    createdApiId = body.data.id;
  });

  test("POST /apis - rejects missing fields", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/apis`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Incomplete API",
      },
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("POST /apis - requires authentication", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/apis`, {
      data: {
        name: "No Auth API",
        slug: "no-auth-api",
        organization_id: organizationId,
        base_url: "https://api.example.com",
      },
    });

    expect(response.status()).toBe(401);
  });

  test("GET /apis/:id - fetches API by ID", async ({ request }) => {
    const response = await request.get(
      `${BASE_URL}/apis/${createdApiId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id", createdApiId);
  });

  test("GET /apis/:id - requires authentication", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/apis/${createdApiId}`);

    expect(response.status()).toBe(401);
  });

  test("GET /apis/:id - returns 404 for non-existent API", async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/apis/00000000-0000-0000-0000-000000000000`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(404);
  });

  test("GET /apis/published - lists published APIs", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/apis/published`);

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("PUT /apis/:id - updates API", async ({ request }) => {
    const response = await request.put(
      `${BASE_URL}/apis/${createdApiId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        data: {
          name: "Updated Test API",
          description: "Updated description",
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("name", "Updated Test API");
    expect(body.data).toHaveProperty("description", "Updated description");
  });

  test("POST /apis/:id/publish - publishes API", async ({ request }) => {
    const response = await request.post(
      `${BASE_URL}/apis/${createdApiId}/publish`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.is_published).toBe(true);
  });

  test("POST /apis/:id/unpublish - unpublishes API", async ({ request }) => {
    const response = await request.post(
      `${BASE_URL}/apis/${createdApiId}/unpublish`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.is_published).toBe(false);
  });

  test("POST /apis/:id/versions - creates API version", async ({ request }) => {
    const response = await request.post(
      `${BASE_URL}/apis/${createdApiId}/versions`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        data: {
          version: "v1.0.0",
          description: "First version",
          is_default: true,
          openapi_spec: {
            openapi: "3.0.0",
            info: { title: "Test API", version: "v1.0.0" },
          },
        },
      }
    );

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id");
    expect(body.data).toHaveProperty("version", "v1.0.0");
    expect(body.data.is_default).toBe(true);

    createdVersionId = body.data.id;
  });

  test("GET /apis/:id/versions - lists API versions", async ({ request }) => {
    const response = await request.get(
      `${BASE_URL}/apis/${createdApiId}/versions`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("POST /apis/:id/endpoints - creates API endpoint", async ({
    request,
  }) => {
    const response = await request.post(
      `${BASE_URL}/apis/${createdApiId}/endpoints`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        data: {
          version_id: createdVersionId,
          path: "/users",
          method: "GET",
          description: "List all users",
          upstream_path: "/api/v1/users",
          upstream_method: "GET",
        },
      }
    );

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id");
    expect(body.data).toHaveProperty("path", "/users");
    expect(body.data).toHaveProperty("method", "GET");

    createdEndpointId = body.data.id;
  });

  test("GET /apis/:id/endpoints - lists API endpoints", async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/apis/${createdApiId}/endpoints`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("DELETE /apis/:id - soft deletes API", async ({ request }) => {
    const response = await request.delete(
      `${BASE_URL}/apis/${createdApiId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.message).toContain("deleted successfully");
  });
});
