import * as userModel from './user.model.ts';
import type { User, CreateUserInput, UpdateUserInput } from './user.model.ts';
import bcrypt from 'bcryptjs';




/// register a new user 
export async function registerUser(
    input: Omit<CreateUserInput, "password_hash"> & { password: string;}
) : Promise<Omit<User, "password_hash">> {
    // hash the password 
    
}