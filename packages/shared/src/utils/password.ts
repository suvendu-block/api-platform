import { hash, verify } from "@node-rs/argon2";


/// Hashes a password using Argon2id.
export async function hashPassword(
  password: string
): Promise<string> {
  return hash(password);
}


/// Compares a plain text password with an Argon2id hash.
export async function comparePassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  return verify(hashedPassword, password);
}
