import pool from "../../config/database.ts";

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  is_active: boolean;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password_hash: string;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  password_hash?: string;
  is_active?: boolean;
  email_verified_at?: Date | null;
}

/**
 * Create a new user record.
 */
export async function createUser(input: CreateUserInput): Promise<User> {
  const query = `
    INSERT INTO users (name, email, password_hash)
    VALUES ($1, $2, $3)
    RETURNING id, name, email, password_hash, is_active, email_verified_at, created_at, updated_at, deleted_at
  `;
  const values = [input.name, input.email, input.password_hash];
  const result = await pool.query(query, values);
  return result.rows[0];
}

/**
 * Find a user by their email address (excluding soft-deleted records).
 */
export async function findUserByEmail(email: string): Promise<User | null> {
  const query = `
    SELECT id, name, email, password_hash, is_active, email_verified_at, created_at, updated_at, deleted_at
    FROM users
    WHERE email = $1 AND deleted_at IS NULL
  `;
  const result = await pool.query(query, [email]);
  return result.rows[0] ?? null;
}

/**
 * Find a user by their ID (excluding soft-deleted records).
 */
export async function findUserById(id: string): Promise<User | null> {
  const query = `
    SELECT id, name, email, password_hash, is_active, email_verified_at, created_at, updated_at, deleted_at
    FROM users
    WHERE id = $1 AND deleted_at IS NULL
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0] ?? null;
}

/**
 * Update an existing user by ID. Only provided fields are updated.
 */


export async function updateUser(
  id: string,
  input: UpdateUserInput

): Promise<User | null> {
  
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;


  if (input.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(input.name);
  }
  if (input.email !== undefined) {
    fields.push(`email = $${paramIndex++}`);
    values.push(input.email);
  }

  if (input.password_hash !== undefined) {
    fields.push(`password_hash = $${paramIndex++}`);
    values.push(input.password_hash);
  }
  if (input.is_active !== undefined) {
    fields.push(`is_active = $${paramIndex++}`);
    values.push(input.is_active);
  }
  if (input.email_verified_at !== undefined) {
    fields.push(`email_verified_at = $${paramIndex++}`);
    values.push(input.email_verified_at);
  }

  if (fields.length === 0) {
    return findUserById(id);
  }

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const query = `
    UPDATE users
    SET ${fields.join(", ")}
    WHERE id = $${paramIndex} AND deleted_at IS NULL
    RETURNING id, name, email, password_hash, is_active, email_verified_at, created_at, updated_at, deleted_at
  `;
  const result = await pool.query(query, values);
  return result.rows[0] ?? null;
}

/**
 * Soft-delete a user by setting deleted_at to NOW().
 * Returns true if a row was updated, false otherwise.
 */
export async function softDeleteUser(id: string): Promise<boolean> {
  const query = `
    UPDATE users
    SET deleted_at = NOW(), updated_at = NOW()
    WHERE id = $1 AND deleted_at IS NULL
  `;
  const result = await pool.query(query, [id]);
  return (result.rowCount ?? 0) > 0;
}
