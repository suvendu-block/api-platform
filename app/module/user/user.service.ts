
import * as userRepository from "./user.model.js";
import type {
  User,
  CreateUserInput,
  UpdateUserInput,
} from "./user.model.js";

import bcrypt from "bcryptjs";
import { AppError } from "../../../packages/shared/utils/AppError.ts";
import { HTTP_STATUS } from "../../../packages/shared/constants/httpStatus.ts";


// Register User
export async function registerUser(
  input: Omit<CreateUserInput, "password_hash"> & {
    password: string;
  }
): Promise<Omit<User, "password_hash">> {

  const existingUser = await userRepository.findUserByEmail(
    input.email
  );

  if (existingUser) {
    throw new AppError("Email already registered", HTTP_STATUS.CONFLICT);
  }

  const password_hash = await bcrypt.hash(input.password, 12);

  const user = await userRepository.createUser({
    name: input.name,
    email: input.email,
    password_hash,
  });

  const { password_hash: _, ...safeUser } = user;

  return safeUser;
}


// Get User By ID
export async function getUserById(
  id: string
): Promise<Omit<User, "password_hash"> | null> {

  const user = await userRepository.findUserById(id);

  if (!user) {
    throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  }

  const { password_hash, ...safeUser } = user;

  return safeUser;
}


// Update User
export async function updateUser(
  id: string,
  input: UpdateUserInput
): Promise<Omit<User, "password_hash">> {

  const existingUser = await userRepository.findUserById(id);

  if (!existingUser) {
    throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  }

  if (input.email && input.email !== existingUser.email) {
    const emailExists = await userRepository.findUserByEmail(
      input.email
    );

    if (emailExists) {
      throw new AppError("Email already registered", HTTP_STATUS.CONFLICT);
    }
  }

  // Never accept a plain-text password through this update operation.
  if (input.password_hash !== undefined) {
    throw new AppError("Use the change-password operation", HTTP_STATUS.BAD_REQUEST);
  }

  const user = await userRepository.updateUser(id, input);

  if (!user) {
    throw new AppError("User update failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  const { password_hash, ...safeUser } = user;

  return safeUser;
}


// Delete User
export async function deleteUser(id: string): Promise<boolean> {

  const existingUser = await userRepository.findUserById(id);

  if (!existingUser) {
    throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  }

  return userRepository.softDeleteUser(id);
}


// Change Password
export async function changePassword(
  id: string,
  currentPassword: string,
  newPassword: string
): Promise<boolean> {

  const user = await userRepository.findUserById(id);

  if (!user) {
    throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  }

  const isPasswordValid = await bcrypt.compare(
    currentPassword,
    user.password_hash
  );

  if (!isPasswordValid) {
    throw new AppError("Current password is incorrect", HTTP_STATUS.BAD_REQUEST);
  }

  const password_hash = await bcrypt.hash(newPassword, 12);

  const updatedUser = await userRepository.updateUser(id, {
    password_hash,
  });

  if (!updatedUser) {
    throw new AppError("Password update failed", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  return true;
}
