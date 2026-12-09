import express from "express";
import dotenv from "dotenv";
import pool from '../api platform/app/config/database.ts';


dotenv.config();


const app = express();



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
const dbConnectionTest = async () => {
    try {
        const client = await pool.connect();
        console.log("Database connection successful");
        client.release();
    } catch (error) {
        console.error("Database connection error: ", error);
    }
}



dbConnectionTest();