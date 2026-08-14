import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import chatRouter from "./routes/chat.js";

console.log("✅ app.ts loaded");

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

app.use("/chat", chatRouter);

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Perplexity Clone Backend Running 🚀",
  });
});

export default app;