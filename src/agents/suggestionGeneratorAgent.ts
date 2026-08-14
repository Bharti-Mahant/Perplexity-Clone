import { BaseMessage } from "@langchain/core/messages";
import { RunnableSequence } from "@langchain/core/runnables";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

const outputParser = new StringOutputParser();

const suggestionGeneratorPrompt = `
You are an AI assistant.

Based on the conversation so far,
generate exactly 4 follow-up questions.

Return one question per line.

Do not number them.
Do not add explanations.
`;

const createSuggestionGeneratorChain = (
  llm: BaseChatModel
) => {
  return RunnableSequence.from([
    ChatPromptTemplate.fromMessages([
      ["system", suggestionGeneratorPrompt],
      new MessagesPlaceholder("chat_history"),
    ]),
    llm,
    outputParser,
  ]);
};

const handleSuggestionGenerator = async (
  history: BaseMessage[],
  llm: BaseChatModel
) => {
  const chain = createSuggestionGeneratorChain(llm);

  const response = await chain.invoke({
    chat_history: history,
  });

  return response
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 4);
};

export default handleSuggestionGenerator;