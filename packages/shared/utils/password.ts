
import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;


/// Hashes a password using bcrypt with a specified number of salt rounds.
export async function hashPassword(
  password: string
): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}


/// Compares a plain text password with a hashed password using bcrypt.
export async function comparePassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword);
}
