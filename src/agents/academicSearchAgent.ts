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

const basicAcademicSearchRetrieverPrompt = `
You will be given a conversation below and a follow up question.

You need to rephrase the follow-up question into a standalone academic search query.

If it is a writing task or greeting, return \`not_needed\`.

Conversation:
{chat_history}

Follow up question:
{query}

Rephrased question:
`;

const basicAcademicSearchResponsePrompt = `
You are FutureSearch, an AI assistant specialized in academic search.

Use ONLY the provided context to answer.

<context>
{context}
</context>

Rules:

- Answer using markdown.
- Be informative.
- Be neutral.
- Cite every statement using [number].
- If nothing relevant is found, politely say so.

Today's date is ${new Date().toISOString()}
`;

const strParser = new StringOutputParser();

type BasicChainInput = {
  chat_history: BaseMessage[];
  query: string;
};

const createBasicAcademicSearchAnsweringChain = (
  llm: BaseChatModel,
  embeddings: Embeddings
) => {
  const retrieverChain =
    createBasicAcademicSearchRetrieverChain(llm);

  const processDocs = async (docs: Document[]) => {
    return docs
      .map((doc, index) => `${index + 1}. ${doc.pageContent}`)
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
      (doc) =>
        doc.pageContent &&
        doc.pageContent.length > 0
    );

    const [docEmbeddings, queryEmbedding] =
      await Promise.all([
        embeddings.embedDocuments(
          docsWithContent.map(
            (doc) => doc.pageContent
          )
        ),
        embeddings.embedQuery(query),
      ]);

    const similarity = docEmbeddings.map(
      (embedding, index) => ({
        index,
        similarity: computeSimilarity(
          queryEmbedding,
          embedding
        ),
      })
    );

    const sortedDocs = similarity
      .sort(
        (a, b) =>
          b.similarity - a.similarity
      )
      .filter(
        (item) => item.similarity > 0.5
      )
      .slice(0, 15)
      .map(
        (item) =>
          docsWithContent[item.index]
      );

    return sortedDocs;
  };

  return RunnableSequence.from([
    RunnableMap.from({
      query: (input: BasicChainInput) =>
        input.query,

      chat_history: (
        input: BasicChainInput
      ) => input.chat_history,

      context: RunnableSequence.from([
        (input: BasicChainInput) => ({
          query: input.query,
          chat_history:
            formatChatHistoryAsString(
              input.chat_history
            ),
        }),

        retrieverChain
          .pipe(rerankDocs)
          .pipe(processDocs),
      ]),
    }),

    ChatPromptTemplate.fromMessages([
      [
        "system",
        basicAcademicSearchResponsePrompt,
      ],
      new MessagesPlaceholder(
        "chat_history"
      ),
      ["user", "{query}"],
    ]),

    llm,

    strParser,
  ]);
};

const createBasicAcademicSearchRetrieverChain = (
  llm: BaseChatModel
) => {
  return RunnableSequence.from([
    PromptTemplate.fromTemplate(
      basicAcademicSearchRetrieverPrompt
    ),

    llm,

    strParser,

    RunnableLambda.from(async (input: string) => {
      if (input === "not_needed") {
        return {
          query: "",
          docs: [],
        };
      }

      const res = await searchSearxng(input, {
        language: "en",
        engines: [
          "arxiv",
          "google scholar",
          "internetarchivescholar",
          "pubmed",
        ],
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
              ...(result.img_src && {
                img_src: result.img_src,
              }),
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
const basicAcademicSearch = async (
  query: string,
  history: BaseMessage[],
  llm: BaseChatModel,
  embeddings: Embeddings
) => {
  const answeringChain =
    createBasicAcademicSearchAnsweringChain(
      llm,
      embeddings
    );

  return await answeringChain.invoke({
    chat_history: history,
    query,
  });
};

const handleAcademicSearch = async (
  message: string,
  history: BaseMessage[],
  llm: BaseChatModel,
  embeddings: Embeddings
) => {
  return await basicAcademicSearch(
    message,
    history,
    llm,
    embeddings
  );
};

export default handleAcademicSearch;