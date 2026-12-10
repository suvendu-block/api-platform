
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as userService from "./user.service.ts";
import {
  registerUserSchema,
  updateUserSchema,
  changePasswordSchema,
  userIdSchema,
  loginUserSchema,
} from "./user.validators.js";

// Validate request against a Zod schema; returns false and sends 400 if invalid
function validateRequest(
  schema: z.ZodType<any>,
  input: unknown,
  res: Response
): boolean {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Validation error",
      errors: result.error.issues,
    });
    return false;
  }
  return true;
}

// Register User
export async function registerUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(registerUserSchema, { body: req.body }, res)) return;

    const user = await userService.registerUser(req.body);

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

// Get User By ID
export async function getUserById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(userIdSchema, { params: req.params }, res)) return;

    const user = await userService.getUserById(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "User fetched successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

// Update User
export async function updateUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(userIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(updateUserSchema, { body: req.body }, res)) return;

    const user = await userService.updateUser(
      req.params.id as string,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

// Delete User
export async function deleteUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(userIdSchema, { params: req.params }, res)) return;

    await userService.deleteUser(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}

// Change Password
export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(userIdSchema, { params: req.params }, res)) return;
    if (!validateRequest(changePasswordSchema, { body: req.body }, res)) return;

    await userService.changePassword(
      req.params.id as string,
      req.body.currentPassword,
      req.body.newPassword
    );

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    next(error);
  }
}

// Login User
export async function loginUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!validateRequest(loginUserSchema, { body: req.body }, res)) return;

    const { user, tokens } = await userService.loginUser(
      req.body.email,
      req.body.password
    );

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user,
        tokens,
      },
    });
  } catch (error) {
    next(error);
  }
}
