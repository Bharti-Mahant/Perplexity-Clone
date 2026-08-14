import { Request, Response } from "express";
import { agentRouter } from "../services/agentRouter.js";

export const chatController = async (
  req: Request,
  res: Response
) => {
  try {
    const {
      message,
      agent = "web",
    } = req.body;

    const response = await agentRouter(
      message,
      agent
    );

    res.json({
      success: true,
      data: response,
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      error: "Internal Server Error",
    });
  }
};