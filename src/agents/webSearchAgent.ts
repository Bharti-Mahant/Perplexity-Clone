import { BaseMessage } from "@langchain/core/messages";
import {
  RunnableSequence,
  RunnableMap,
  RunnableLambda,
} from "@langchain/core/runnables";
import formatChatHistoryAsString from "../utils/formatHistory.js";
import {
  PromptTemplate,
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { searchSearxng } from "../lib/searxng.js";
import { Document } from "@langchain/core/documents";
import computeSimilarity from "../utils/computeSimilarity.js";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { Embeddings } from "@langchain/core/embeddings";

const webSearchRetrieverPrompt = `
You will be given a conversation below and a follow up question.

You need to rephrase the follow-up question into a standalone web search query.

If it is a writing task or a greeting rather than a question,
return \`not_needed\`.

Example:

Follow up question:
Who invented Python?

Rephrased:
Python inventor

Conversation:
{chat_history}

Follow up question:
{query}

Rephrased question:
`;

const webSearchResponsePrompt = `
You are FutureSearch, an AI assistant that answers questions using web search results.

Generate an informative, unbiased answer using the provided context.

<context>
{context}
</context>

Use markdown formatting.

Cite every statement using [number].

If nothing relevant is found, politely tell the user.
`;

const strParser = new StringOutputParser();

type BasicChainInput = {
  chat_history: BaseMessage[];
  query: string;
};

const createWebSearchAnsweringChain = (
  llm: BaseChatModel,
  embeddings: Embeddings
) => {
  const webSearchRetrieverChain =
    createWebSearchRetrieverChain(llm);

  const processDocs = async (docs: Document[]) => {
    return docs
      .map((_, index) => `${index + 1}. ${docs[index].pageContent}`)
      .join("\n");
  };

  const rerankDocs = async ({
    query,
    docs,
  }: {
    query: string;
    docs: Document[];
  }) => {
    if (docs.length === 0) {
      return docs;
    }

    const docsWithContent = docs.filter(
      (doc) => doc.pageContent && doc.pageContent.length > 0
    );

    const [docEmbeddings, queryEmbedding] = await Promise.all([
      embeddings.embedDocuments(docsWithContent.map((doc) => doc.pageContent)),
      embeddings.embedQuery(query),
    ]);

    const similarity = docEmbeddings.map((docEmbedding, i) => {
      const sim = computeSimilarity(queryEmbedding, docEmbedding);

      return {
        index: i,
        similarity: sim,
      };
    });

    const sortedDocs = similarity
      .sort((a, b) => a.similarity - b.similarity)
      .filter((sim) => sim.similarity > 0.5)
      .slice(0, 15)
      .map((sim) => docsWithContent[sim.index]);

    return sortedDocs;
  };

  return RunnableSequence.from([
    RunnableMap.from({
      query: (input: BasicChainInput) => input.query,
      chat_history: (input: BasicChainInput) => input.chat_history,
      context: RunnableSequence.from([
        (input) => ({
          query: input.query,
          chat_history: formatChatHistoryAsString(input.chat_history),
        }),
        webSearchRetrieverChain
          .pipe(rerankDocs)
          .withConfig({
            runName: "FinalSourceRetriever",
          })
          .pipe(processDocs),
      ]),
    }),
    ChatPromptTemplate.fromMessages([
      ["system", webSearchResponsePrompt],
      new MessagesPlaceholder("chat_history"),
      ["user", "{query}"],
    ]),
    llm,
    strParser,
  ]);
};



const createWebSearchRetrieverChain = (llm: BaseChatModel) => {
  return RunnableSequence.from([
    PromptTemplate.fromTemplate(webSearchRetrieverPrompt),
    llm,
    strParser,
    RunnableLambda.from(async (input: string) => {
      if (input === "not_needed") {
        return { query: "", docs: [] };
      }

      const res = await searchSearxng(input, {
  language: "en",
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
        ...(result.img_src && { img_src: result.img_src }),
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

const webSearch = async (
  query: string,
  history: BaseMessage[],
  llm: BaseChatModel,
  embeddings: Embeddings
) => {
  const webSearchAnsweringChain =
    createWebSearchAnsweringChain(llm, embeddings);

  return await webSearchAnsweringChain.invoke({
    chat_history: history,
    query,
  });
};

const handleWebSearch = async (
  message: string,
  history: BaseMessage[],
  llm: BaseChatModel,
  embeddings: Embeddings
) => {
  return await webSearch(
    message,
    history,
    llm,
    embeddings
  );
};

export default handleWebSearch;