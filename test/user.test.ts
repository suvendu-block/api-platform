import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:5000";

test.describe("User API", () => {
  let createdUserId: string;
  
  test("POST /users/register - registers a new user", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/users/register`, {
      data: {
        name: "Test User",
        email: `test${Date.now()}@example.com`,
        password: "password123",
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty("id");
    expect(body.data).not.toHaveProperty("password_hash");

    createdUserId = body.data.id;
  });

  test("POST /users/register - rejects missing fields", async ({ request }) => {
    const response = await request.post(`${BASE_URL}/users/register`, {
      data: {
        name: "Test User",
      },
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("POST /users/register - rejects duplicate email", async ({ request }) => {
    const email = `dup${Date.now()}@example.com`;

    await request.post(`${BASE_URL}/users/register`, {
      data: { name: "User One", email, password: "password123" },
    });

    const response = await request.post(`${BASE_URL}/users/register`, {
      data: { name: "User Two", email, password: "password123" },
    });

    expect(response.status()).toBe(409);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.message).toContain("already registered");
  });

  test("GET /users/:id - requires authentication", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/users/${createdUserId}`);

    expect(response.status()).toBe(401);
  });

  test("PUT /users/:id - requires authentication", async ({ request }) => {
    const response = await request.put(`${BASE_URL}/users/${createdUserId}`, {
      data: { name: "Updated Name" },
    });

    expect(response.status()).toBe(401);
  });

  test("DELETE /users/:id - requires authentication", async ({ request }) => {
    const response = await request.delete(`${BASE_URL}/users/${createdUserId}`);

    expect(response.status()).toBe(401);
  });

  test("PUT /users/:id/change-password - requires authentication", async ({
    request,
  }) => {
    const response = await request.put(
      `${BASE_URL}/users/${createdUserId}/change-password`,
      {
        data: {
          currentPassword: "password123",
          newPassword: "newpassword123",
        },
      }
    );

    expect(response.status()).toBe(401);
  });
});
