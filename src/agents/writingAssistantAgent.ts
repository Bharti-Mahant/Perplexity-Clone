import { BaseMessage } from "@langchain/core/messages";
import { RunnableSequence } from "@langchain/core/runnables";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

const writingAssistantPrompt = `
You are FutureSearch's Writing Assistant.

Your job is to help users write, rewrite, summarize, expand, improve,
or edit any text they provide.

Do NOT perform web searches.

If additional information is needed, politely ask the user for more details.

Return clear, well-formatted markdown.
`;

const strParser = new StringOutputParser();

const createWritingAssistantChain = (
  llm: BaseChatModel
) => {
  return RunnableSequence.from([
    ChatPromptTemplate.fromMessages([
      ["system", writingAssistantPrompt],
      new MessagesPlaceholder("chat_history"),
      ["user", "{query}"],
    ]),
    llm,
    strParser,
  ]);
};

const handleWritingAssistant = async (
  message: string,
  history: BaseMessage[],
  llm: BaseChatModel
) => {
  const chain = createWritingAssistantChain(llm);

  return await chain.invoke({
    chat_history: history,
    query: message,
  });
};

export default handleWritingAssistant;