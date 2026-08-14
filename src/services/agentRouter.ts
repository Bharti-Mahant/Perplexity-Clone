import { BaseMessage } from "@langchain/core/messages";

import { llm, embeddings } from "../config/llm.js";

import handleWebSearch from "../agents/webSearchAgent.js";
import handleAcademicSearch from "../agents/academicSearchAgent.js";
import handleRedditSearch from "../agents/redditSearchAgent.js";
import handleVideoSearch from "../agents/videoSearchAgent.js";
import handleWritingAssistant from "../agents/writingAssistantAgent.js";

type AgentType =
  | "web"
  | "academic"
  | "reddit"
  | "video"
  | "writing";

export const agentRouter = async (
  message: string,
  agent: AgentType = "web"
) => {
  // Temporary empty history
  const history: BaseMessage[] = [];

  switch (agent) {
    case "academic":
      return handleAcademicSearch(
        message,
        history,
        llm,
        embeddings
      );

    case "reddit":
      return handleRedditSearch(
        message,
        history,
        llm
      );

    case "video":
      return handleVideoSearch(
        message,
        history,
        llm
      );

    case "writing":
      return handleWritingAssistant(
        message,
        history,
        llm
      );

    case "web":
    default:
      return handleWebSearch(
        message,
        history,
        llm,
        embeddings
      );
  }
};