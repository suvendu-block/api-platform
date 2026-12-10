import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:5000";

async function registerAndLogin(request: any, suffix: string) {
  const email = `orguser${suffix}@example.com`;
  const password = "password123";

  await request.post(`${BASE_URL}/users/register`, {
    data: { name: "Org Test User", email, password },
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

test.describe("Organization API", () => {
  let accessToken: string;
  let createdOrgId: string;

  test.beforeAll(async ({ request }) => {
    accessToken = await registerAndLogin(request, String(Date.now()));
  });

  test("POST /organizations - creates a new organization", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/organizations`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Test Organization",
        slug: `test-org-${Date.now()}`,
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id");
    expect(body.data).toHaveProperty("name", "Test Organization");
    expect(body.data).toHaveProperty("slug");

    createdOrgId = body.data.id;
  });

  test("POST /organizations - rejects missing fields", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/organizations`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Incomplete Org",
      },
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("POST /organizations - rejects invalid slug format", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/organizations`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Bad Slug Org",
        slug: "Bad_Slug!",
      },
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("POST /organizations - requires authentication", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/organizations`, {
      data: {
        name: "No Auth Org",
        slug: "no-auth-org",
      },
    });

    expect(response.status()).toBe(401);
  });

  test("GET /organizations/:id - fetches organization by ID", async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/organizations/${createdOrgId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id", createdOrgId);
  });

  test("GET /organizations/:id - requires authentication", async ({
    request,
  }) => {
    const response = await request.get(`${BASE_URL}/organizations/${createdOrgId}`);

    expect(response.status()).toBe(401);
  });

  test("GET /organizations/:id - returns 404 for non-existent organization", async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/organizations/00000000-0000-0000-0000-000000000000`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(404);
  });

  test("PUT /organizations/:id - updates organization", async ({ request }) => {
    const response = await request.put(
      `${BASE_URL}/organizations/${createdOrgId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        data: {
          name: "Updated Organization Name",
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("name", "Updated Organization Name");
  });

  test("PUT /organizations/:id - requires authentication", async ({
    request,
  }) => {
    const response = await request.put(
      `${BASE_URL}/organizations/${createdOrgId}`,
      {
        data: { name: "No Auth Update" },
      }
    );

    expect(response.status()).toBe(401);
  });

  test("DELETE /organizations/:id - soft deletes organization", async ({
    request,
  }) => {
    const response = await request.delete(
      `${BASE_URL}/organizations/${createdOrgId}`,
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

  test("DELETE /organizations/:id - requires authentication", async ({
    request,
  }) => {
    const response = await request.delete(
      `${BASE_URL}/organizations/${createdOrgId}`
    );

    expect(response.status()).toBe(401);
  });
});
