import express from "express";
import dotenv from "dotenv";
import pool from '../api platform/app/config/database.ts';
import userRoutes from './app/routes/user.routes.ts';
import { errorHandler } from './app/middleware/ErrorHandler.ts';


dotenv.config();


const app = express();

app.use(express.json());

app.use("/users", userRoutes);

app.use(errorHandler);


/// port configuration
const PORT = process.env.PORT || 3000;


/// server start function 
const serverStart = async () => {

    try {
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        })
    } catch (error) {
        console.error("Error from serverStart function: ", error);
    }
}


/// server start call
serverStart();



/// db connection test function
const initializeDatabase = async () => {
  try {
    const fs = await import("fs");
    const path = await import("path");
    const schemaPath = path.resolve(
      "database/schema.sql"
    );
    const schema = fs.readFileSync(schemaPath, "utf8");
    await pool.query(schema);
    console.log("Database schema initialized");
  } catch (error) {
    console.error("Database schema initialization error: ", error);
  }
};

const dbConnectionTest = async () => {
  try {
    const client = await pool.connect();
    console.log("Database connection successful");
    client.release();
  } catch (error) {
    console.error("Database connection error: ", error);
  }
};

await initializeDatabase();
dbConnectionTest();
