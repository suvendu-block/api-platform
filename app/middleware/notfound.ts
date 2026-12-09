import {  type Request,type  Response,type  NextFunction } from "express";


/// not found middleware
export const notFoundMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  console.log("Not found middleware executed");

  next();
};