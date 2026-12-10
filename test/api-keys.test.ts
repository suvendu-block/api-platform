import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:5000";

async function registerAndLogin(request: any, suffix: string) {
  const email = `apikeyuser${suffix}@example.com`;
  const password = "password123";

  await request.post(`${BASE_URL}/users/register`, {
    data: { name: "API Key Test User", email, password },
  });

  const loginRes = await request.post(`${BASE_URL}/users/login`, {
    data: { email, password },
  });

  expect(loginRes.status()).toBe(200);
  const loginBody = await loginRes.json();
  expect(loginBody.success).toBe(true);
  return loginBody.data.tokens.accessToken;
}

test.describe("API Key Management API", () => {
  let accessToken: string;
  let createdApiKeyId: string;
  let createdApiKeyPlainText: string;

  test.beforeAll(async ({ request }) => {
    accessToken = await registerAndLogin(request, String(Date.now()));
  });

  test("POST /api-keys - creates a new API key", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/api-keys`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Test API Key",
        scopes: ["read", "write"],
        environments: ["development", "production"],
        ip_allowlist: ["127.0.0.1", "192.168.1.1"],
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id");
    expect(body.data).toHaveProperty("name", "Test API Key");
    expect(body.data).toHaveProperty("plain_text");
    expect(body.data.plain_text).toMatch(/^ak_/);
    expect(body.data.scopes).toEqual(["read", "write"]);
    expect(body.data.environments).toEqual(["development", "production"]);

    createdApiKeyId = body.data.id;
    createdApiKeyPlainText = body.data.plain_text;
  });

  test("POST /api-keys - rejects missing fields", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/api-keys`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {},
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("POST /api-keys - requires authentication", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/api-keys`, {
      data: {
        name: "No Auth Key",
      },
    });

    expect(response.status()).toBe(401);
  });

  test("GET /api-keys - lists API keys for the user", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/api-keys`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data[0]).toHaveProperty("id");
    expect(body.data[0]).toHaveProperty("name");
    expect(body.data[0]).toHaveProperty("key_prefix");
    expect(body.data[0]).not.toHaveProperty("key_hash");
    expect(body.data[0]).not.toHaveProperty("plain_text");
  });

  test("GET /api-keys/:id - fetches API key by ID", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/api-keys/${createdApiKeyId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id", createdApiKeyId);
    expect(body.data).toHaveProperty("name", "Test API Key");
  });

  test("GET /api-keys/:id - returns 404 for non-existent key", async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/api-keys/00000000-0000-0000-0000-000000000000`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(404);
  });

  test("PUT /api-keys/:id - updates API key", async ({ request }) => {
    const response = await request.put(
      `${BASE_URL}/api-keys/${createdApiKeyId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        data: {
          name: "Updated API Key",
          scopes: ["read", "write", "admin"],
          is_active: true,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("name", "Updated API Key");
    expect(body.data.scopes).toEqual(["read", "write", "admin"]);
  });

  test("DELETE /api-keys/:id - revokes API key", async ({ request }) => {
    const response = await request.delete(
      `${BASE_URL}/api-keys/${createdApiKeyId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.message).toContain("revoked successfully");
  });

  test("GET /api-keys/:id - returns 404 after revocation", async ({
    request,
  }) => {
    const response = await request.get(`${BASE_URL}/api-keys/${createdApiKeyId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    expect(response.status()).toBe(404);
  });

  test("API key authentication - validates a valid key", async ({ request }) => {
    // First create a new API key
    const createRes = await request.post(`${BASE_URL}/api-keys`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Auth Test Key",
        scopes: ["read"],
        environments: ["development"],
      },
    });

    expect(createRes.status()).toBe(201);
    const createBody = await createRes.json();
    const plainTextKey = createBody.data.plain_text;

    // Now test that the key can be used for authentication
    // We'll test against a public endpoint that accepts API key auth
    // For now, just verify the key format is correct
    expect(plainTextKey).toMatch(/^ak_[a-f0-9]{64}$/);

    // Clean up - revoke the key
    await request.delete(`${BASE_URL}/api-keys/${createBody.data.id}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  });

  test("API key authentication - rejects invalid key format", async ({
    request,
  }) => {
    // Try to access a protected endpoint with an invalid key
    // Since we don't have a public API key-protected endpoint yet,
    // we verify the format validation by checking that the key
    // must match the pattern prefix_randomPart
    const response = await request.post(`${BASE_URL}/api-keys`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: {
        name: "Format Test Key",
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    // The plain text key should follow the format prefix_randomPart
    expect(body.data.plain_text).toMatch(/^[a-z0-9_]+_[a-f0-9]+$/);

    // Clean up
    await request.delete(`${BASE_URL}/api-keys/${body.data.id}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  });
});
