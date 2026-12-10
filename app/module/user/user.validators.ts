import { z } from "zod";

// Register User
export const registerUserSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),

    email: z.string().trim().email().max(255),

    password: z.string().min(8).max(72),
  }),
});

// Update User
export const updateUserSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),

    email: z.string().trim().email().max(255).optional(),
  }).strict(),
});

// Change Password
export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1),

    newPassword: z.string().min(8).max(72),
  }).strict(),
});

// User ID parameter
export const userIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

// Login User
export const loginUserSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(255),

    password: z.string().min(1),
  }).strict(),
});
