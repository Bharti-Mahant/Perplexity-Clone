import { BaseMessage } from "@langchain/core/messages";

const formatChatHistoryAsString = (history: BaseMessage[]): string => {
  return history
    .map((message) => {
      const role =
        message.getType() === "human"
          ? "User"
          : message.getType() === "ai"
          ? "Assistant"
          : "System";

      return `${role}: ${message.content}`;
    })
    .join("\n");
};

export default formatChatHistoryAsString;