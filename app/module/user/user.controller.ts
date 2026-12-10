
import type { Request, Response, NextFunction } from "express";
import * as userService from "./user.service.js";

// Register User
export async function registerUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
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
    const user = await userService.getUserById(
      req.params.id as string
    );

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


// login user 
export async function loginUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { email, password } = req.body;
    const user = await userService.loginUser(email, password);

    return res.status(200).json({
      success: true,
      message: "User logged in successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}
