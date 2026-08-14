import { BaseMessage } from "@langchain/core/messages";
import {
  RunnableSequence,
  RunnableMap,
  RunnableLambda,
} from "@langchain/core/runnables";
import {
  PromptTemplate,
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { searchSearxng } from "../lib/searxng.js";
import formatChatHistoryAsString from "../utils/formatHistory.js";
import { Document } from "@langchain/core/documents";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

const redditSearchRetrieverPrompt = `
You will be given a conversation below and a follow up question.

Rephrase the follow-up question into a standalone search query that can be used to search Reddit.

Conversation:
{chat_history}

Follow up question:
{query}

Rephrased question:
`;

const redditSearchResponsePrompt = `
You are FutureSearch, an AI assistant specialized in summarizing Reddit discussions.

Answer the user's question using ONLY the provided Reddit search results.

<context>
{context}
</context>

Your response should:
- Summarize the overall discussion.
- Mention differing opinions if they exist.
- Be neutral.
- Use markdown formatting.
- Cite information using [number] notation.
`;

const strParser = new StringOutputParser();

type RedditChainInput = {
  chat_history: BaseMessage[];
  query: string;
};

const createRedditSearchRetrieverChain = (llm: BaseChatModel) => {
  return RunnableSequence.from([
    PromptTemplate.fromTemplate(redditSearchRetrieverPrompt),
    llm,
    strParser,

    RunnableLambda.from(async (input: string) => {
      const res = await searchSearxng(input, {
        language: "en",
        engines: ["reddit"],
      });

      const results = Array.isArray(res?.results)
  ? res.results
  : [];

const documents = results.map(
  (result: any) =>
    new Document({
      pageContent: result.content ?? "",
      metadata: {
        title: result.title,
        url: result.url,
      },
    })
);

return {
  query: input,
  docs: documents,
};
    }),
  ]);
};

const processDocs = async (docs: Document[]) => {
  return docs
    .map((doc, index) => `${index + 1}. ${doc.pageContent}`)
    .join("\n");
};

const createRedditSearchAnsweringChain = (llm: BaseChatModel) => {
  const retrieverChain = createRedditSearchRetrieverChain(llm);

  return RunnableSequence.from([
    RunnableMap.from({
      query: (input: RedditChainInput) => input.query,
      chat_history: (input: RedditChainInput) => input.chat_history,

      context: RunnableSequence.from([
        (input: RedditChainInput) => ({
          query: input.query,
          chat_history: formatChatHistoryAsString(input.chat_history),
        }),

        retrieverChain.pipe(async (input: any) => {
          return await processDocs(input.docs);
        }),
      ]),
    }),

    ChatPromptTemplate.fromMessages([
      ["system", redditSearchResponsePrompt],
      new MessagesPlaceholder("chat_history"),
      ["user", "{query}"],
    ]),

    llm,

    strParser,
  ]);
};

const handleRedditSearch = async (
  message: string,
  history: BaseMessage[],
  llm: BaseChatModel
) => {
  const chain = createRedditSearchAnsweringChain(llm);

  return await chain.invoke({
    chat_history: history,
    query: message,
  });
};

export default handleRedditSearch;