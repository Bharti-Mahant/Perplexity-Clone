import { BaseMessage } from "@langchain/core/messages";
import {
  RunnableSequence,
  RunnableMap,
  RunnableLambda,
} from "@langchain/core/runnables";

import { PromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { searchSearxng } from "../lib/searxng.js";
import formatChatHistoryAsString from "../utils/formatHistory.js";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

const videoSearchChainPrompt = `
You will be given a conversation below and a follow up question.

Rephrase the follow-up question so it becomes a standalone search query for searching YouTube videos.

Conversation:
{chat_history}

Follow up question:
{query}

Standalone query:
`;
const strParser = new StringOutputParser();
type VideoSearchInput = {
  chat_history: BaseMessage[];
  query: string;
};
const getYouTubeVideoId = (url: string): string | null => {
  try {
    const parsedUrl = new URL(url);

    if (parsedUrl.hostname === "youtu.be") {
      return parsedUrl.pathname.slice(1);
    }

    if (
      parsedUrl.hostname === "www.youtube.com" ||
      parsedUrl.hostname === "youtube.com"
    ) {
      return parsedUrl.searchParams.get("v");
    }

    return null;
  } catch {
    return null;
  }
};
const createVideoSearchChain = (llm: BaseChatModel) => {
  return RunnableSequence.from([
    RunnableMap.from({
      chat_history: (input: VideoSearchInput) =>
        formatChatHistoryAsString(input.chat_history),
      query: (input: VideoSearchInput) => input.query,
    }),

    PromptTemplate.fromTemplate(videoSearchChainPrompt),

    llm,

    strParser,

    RunnableLambda.from(async (input: string) => {
      const res = await searchSearxng(input, {
  include_domains: ["youtube.com", "youtu.be"],
  max_results: 10,
});

      const searchResults = Array.isArray(res?.results)
  ? res.results
  : [];

const results = searchResults
  .filter((result: any) => result.url && result.title)
  .map((result: any) => {
    const videoId = getYouTubeVideoId(result.url);

    return {
      img_src: videoId
        ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
        : "",
      url: result.url,
      title: result.title,
      iframe_src: videoId
        ? `https://www.youtube.com/embed/${videoId}`
        : "",
    };
  });

return results.slice(0, 10);
    }),
  ]);
};

const handleVideoSearch = async (
  message: string,
  history: BaseMessage[],
  llm: BaseChatModel
) => {
  const videoSearchChain = createVideoSearchChain(llm);

  const results = await videoSearchChain.invoke({
    chat_history: history,
    query: message,
  });

  return results;
};
export default handleVideoSearch;