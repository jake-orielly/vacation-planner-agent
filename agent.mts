// Load environment variables from .env file
import dotenv from "dotenv";
dotenv.config();

import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { ChatOpenAI } from "@langchain/openai";
import { MemorySaver } from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";
import { createReactAgent } from "@langchain/langgraph/prebuilt";

// Define tools and model
const agentTools = [new TavilySearchResults({ maxResults: 3 })];
const agentModel = new ChatOpenAI({ temperature: 0 });

// Initialize memory
const agentCheckpointer = new MemorySaver();
const agent = createReactAgent({
  llm: agentModel,
  tools: agentTools,
  checkpointSaver: agentCheckpointer,
});

// Get user question from command line arguments
const userQuestion = process.argv.slice(2).join(" ");

if (!userQuestion) {
  console.log("Usage: npx tsx agent.mts <your question>");
  console.log('Example: npx tsx agent.mts "what is the current weather in sf"');
  process.exit(1);
}

console.log(`Question: ${userQuestion}\n`);

// Use the agent
const agentFinalState = await agent.invoke(
  { messages: [new HumanMessage(userQuestion)] },
  { configurable: { thread_id: "42" } }
);

console.log("Answer:", agentFinalState.messages[agentFinalState.messages.length - 1].content);
