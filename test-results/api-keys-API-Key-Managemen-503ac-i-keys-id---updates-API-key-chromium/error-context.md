# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: api-keys.test.ts >> API Key Management API >> PUT /api-keys/:id - updates API key
- Location: test\api-keys.test.ts:130:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 400
```

# Test source

```ts
  45  |     expect(response.status()).toBe(201);
  46  |     const body = await response.json();
  47  |     expect(body.success).toBe(true);
  48  |     expect(body.data).toHaveProperty("id");
  49  |     expect(body.data).toHaveProperty("name", "Test API Key");
  50  |     expect(body.data).toHaveProperty("plain_text");
  51  |     expect(body.data.plain_text).toMatch(/^ak_/);
  52  |     expect(body.data.scopes).toEqual(["read", "write"]);
  53  |     expect(body.data.environments).toEqual(["development", "production"]);
  54  | 
  55  |     createdApiKeyId = body.data.id;
  56  |     createdApiKeyPlainText = body.data.plain_text;
  57  |   });
  58  | 
  59  |   test("POST /api-keys - rejects missing fields", async ({ request }) => {
  60  |     const response = await request.post(`${BASE_URL}/api-keys`, {
  61  |       headers: {
  62  |         Authorization: `Bearer ${accessToken}`,
  63  |       },
  64  |       data: {},
  65  |     });
  66  | 
  67  |     expect(response.status()).toBe(400);
  68  |     const body = await response.json();
  69  |     expect(body.success).toBe(false);
  70  |   });
  71  | 
  72  |   test("POST /api-keys - requires authentication", async ({ request }) => {
  73  |     const response = await request.post(`${BASE_URL}/api-keys`, {
  74  |       data: {
  75  |         name: "No Auth Key",
  76  |       },
  77  |     });
  78  | 
  79  |     expect(response.status()).toBe(401);
  80  |   });
  81  | 
  82  |   test("GET /api-keys - lists API keys for the user", async ({ request }) => {
  83  |     const response = await request.get(`${BASE_URL}/api-keys`, {
  84  |       headers: {
  85  |         Authorization: `Bearer ${accessToken}`,
  86  |       },
  87  |     });
  88  | 
  89  |     expect(response.status()).toBe(200);
  90  |     const body = await response.json();
  91  |     expect(body.success).toBe(true);
  92  |     expect(Array.isArray(body.data)).toBe(true);
  93  |     expect(body.data.length).toBeGreaterThan(0);
  94  |     expect(body.data[0]).toHaveProperty("id");
  95  |     expect(body.data[0]).toHaveProperty("name");
  96  |     expect(body.data[0]).toHaveProperty("key_prefix");
  97  |     expect(body.data[0]).not.toHaveProperty("key_hash");
  98  |     expect(body.data[0]).not.toHaveProperty("plain_text");
  99  |   });
  100 | 
  101 |   test("GET /api-keys/:id - fetches API key by ID", async ({ request }) => {
  102 |     const response = await request.get(`${BASE_URL}/api-keys/${createdApiKeyId}`, {
  103 |       headers: {
  104 |         Authorization: `Bearer ${accessToken}`,
  105 |       },
  106 |     });
  107 | 
  108 |     expect(response.status()).toBe(200);
  109 |     const body = await response.json();
  110 |     expect(body.success).toBe(true);
  111 |     expect(body.data).toHaveProperty("id", createdApiKeyId);
  112 |     expect(body.data).toHaveProperty("name", "Test API Key");
  113 |   });
  114 | 
  115 |   test("GET /api-keys/:id - returns 404 for non-existent key", async ({
  116 |     request,
  117 |   }) => {
  118 |     const response = await request.get(
  119 |       `${BASE_URL}/api-keys/00000000-0000-0000-0000-000000000000`,
  120 |       {
  121 |         headers: {
  122 |           Authorization: `Bearer ${accessToken}`,
  123 |         },
  124 |       }
  125 |     );
  126 | 
  127 |     expect(response.status()).toBe(404);
  128 |   });
  129 | 
  130 |   test("PUT /api-keys/:id - updates API key", async ({ request }) => {
  131 |     const response = await request.put(
  132 |       `${BASE_URL}/api-keys/${createdApiKeyId}`,
  133 |       {
  134 |         headers: {
  135 |           Authorization: `Bearer ${accessToken}`,
  136 |         },
  137 |         data: {
  138 |           name: "Updated API Key",
  139 |           scopes: ["read", "write", "admin"],
  140 |           is_active: true,
  141 |         },
  142 |       }
  143 |     );
  144 | 
> 145 |     expect(response.status()).toBe(200);
      |                               ^ Error: expect(received).toBe(expected) // Object.is equality
  146 |     const body = await response.json();
  147 |     expect(body.success).toBe(true);
  148 |     expect(body.data).toHaveProperty("name", "Updated API Key");
  149 |     expect(body.data.scopes).toEqual(["read", "write", "admin"]);
  150 |   });
  151 | 
  152 |   test("DELETE /api-keys/:id - revokes API key", async ({ request }) => {
  153 |     const response = await request.delete(
  154 |       `${BASE_URL}/api-keys/${createdApiKeyId}`,
  155 |       {
  156 |         headers: {
  157 |           Authorization: `Bearer ${accessToken}`,
  158 |         },
  159 |       }
  160 |     );
  161 | 
  162 |     expect(response.status()).toBe(200);
  163 |     const body = await response.json();
  164 |     expect(body.success).toBe(true);
  165 |     expect(body.message).toContain("revoked successfully");
  166 |   });
  167 | 
  168 |   test("GET /api-keys/:id - returns 404 after revocation", async ({
  169 |     request,
  170 |   }) => {
  171 |     const response = await request.get(`${BASE_URL}/api-keys/${createdApiKeyId}`, {
  172 |       headers: {
  173 |         Authorization: `Bearer ${accessToken}`,
  174 |       },
  175 |     });
  176 | 
  177 |     expect(response.status()).toBe(404);
  178 |   });
  179 | 
  180 |   test("API key authentication - validates a valid key", async ({ request }) => {
  181 |     // First create a new API key
  182 |     const createRes = await request.post(`${BASE_URL}/api-keys`, {
  183 |       headers: {
  184 |         Authorization: `Bearer ${accessToken}`,
  185 |       },
  186 |       data: {
  187 |         name: "Auth Test Key",
  188 |         scopes: ["read"],
  189 |         environments: ["development"],
  190 |       },
  191 |     });
  192 | 
  193 |     expect(createRes.status()).toBe(201);
  194 |     const createBody = await createRes.json();
  195 |     const plainTextKey = createBody.data.plain_text;
  196 | 
  197 |     // Now test that the key can be used for authentication
  198 |     // We'll test against a public endpoint that accepts API key auth
  199 |     // For now, just verify the key format is correct
  200 |     expect(plainTextKey).toMatch(/^ak_[a-f0-9]{64}$/);
  201 | 
  202 |     // Clean up - revoke the key
  203 |     await request.delete(`${BASE_URL}/api-keys/${createBody.data.id}`, {
  204 |       headers: {
  205 |         Authorization: `Bearer ${accessToken}`,
  206 |       },
  207 |     });
  208 |   });
  209 | 
  210 |   test("API key authentication - rejects invalid key format", async ({
  211 |     request,
  212 |   }) => {
  213 |     // Try to access a protected endpoint with an invalid key
  214 |     // Since we don't have a public API key-protected endpoint yet,
  215 |     // we verify the format validation by checking that the key
  216 |     // must match the pattern prefix_randomPart
  217 |     const response = await request.post(`${BASE_URL}/api-keys`, {
  218 |       headers: {
  219 |         Authorization: `Bearer ${accessToken}`,
  220 |       },
  221 |       data: {
  222 |         name: "Format Test Key",
  223 |       },
  224 |     });
  225 | 
  226 |     expect(response.status()).toBe(201);
  227 |     const body = await response.json();
  228 |     // The plain text key should follow the format prefix_randomPart
  229 |     expect(body.data.plain_text).toMatch(/^[a-z0-9_]+_[a-f0-9]+$/);
  230 | 
  231 |     // Clean up
  232 |     await request.delete(`${BASE_URL}/api-keys/${body.data.id}`, {
  233 |       headers: {
  234 |         Authorization: `Bearer ${accessToken}`,
  235 |       },
  236 |     });
  237 |   });
  238 | });
  239 | 
```