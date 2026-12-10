import pool from "../../../../../packages/database/src/connection.ts";
import type {
  User,
  CreateUserInput,
  UpdateUserInput,
} from "./user.model.ts";


// Create a new user record.
export async function createUser(input: CreateUserInput): Promise<User> {
  const query = `
    INSERT INTO users (name, email, password_hash)
    VALUES ($1, $2, $3)
    RETURNING id, name, email, password_hash, is_active,
              email_verified_at, created_at, updated_at, deleted_at
  `;

  const { rows } = await pool.query<User>(query, [
    input.name,
    input.email,
    input.password_hash,
  ]);

  return rows[0]!;
}


// Find a user by their email address (excluding soft-deleted records).
export async function findUserByEmail(
  email: string
): Promise<User | null> {
  const query = `
    SELECT id, name, email, password_hash, is_active,
           email_verified_at, created_at, updated_at, deleted_at
    FROM users
    WHERE email = $1 AND deleted_at IS NULL
    LIMIT 1
  `;

  const { rows } = await pool.query<User>(query, [email]);

  return rows[0] ?? null;
}


// Find a user by their ID (excluding soft-deleted records).
export async function findUserById(id: string): Promise<User | null> {
  const query = `
    SELECT id, name, email, password_hash, is_active,
           email_verified_at, created_at, updated_at, deleted_at
    FROM users
    WHERE id = $1 AND deleted_at IS NULL
    LIMIT 1
  `;

  const { rows } = await pool.query<User>(query, [id]);

  return rows[0] ?? null;
}


// Update a user record by their ID (excluding soft-deleted records).
export async function updateUser(
  id: string,
  input: UpdateUserInput
): Promise<User | null> {
  const fields = Object.keys(input) as (keyof UpdateUserInput)[];

  if (fields.length === 0) {
    return findUserById(id);
  }

  const values = fields.map((field) => input[field]);
  const setClause = fields
    .map((field, index) => `${field} = $${index + 1}`)
    .join(", ");

  const query = `
    UPDATE users
    SET ${setClause}, updated_at = NOW()
    WHERE id = $${fields.length + 1} AND deleted_at IS NULL
    RETURNING id, name, email, password_hash, is_active,
              email_verified_at, created_at, updated_at, deleted_at
  `;

  const { rows } = await pool.query<User>(query, [...values, id]);

  return rows[0] ?? null;
}


//// Soft delete a user record by their ID (excluding already soft-deleted records).
export async function softDeleteUser(id: string): Promise<boolean> {
  const query = `
    UPDATE users
    SET deleted_at = NOW(), updated_at = NOW()
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING id
  `;

  const { rowCount } = await pool.query(query, [id]);

  return (rowCount ?? 0) > 0;
}
