// Load environment variables
import dotenv from "dotenv";
dotenv.config();

import { StateGraph, MessagesAnnotation } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage } from "@langchain/core/messages";

// Initialize tools and model
const tools = [new TavilySearchResults({ maxResults: 5 })];
const toolNode = new ToolNode(tools);

const model = new ChatOpenAI({
  model: "gpt-4o-mini",
  temperature: 0.7,
}).bindTools(tools);

// Conditional routing function
function shouldContinue({ messages }: typeof MessagesAnnotation.State) {
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls?.length) {
    return "tools";
  }
  return "__end__";
}

// Model calling function
async function callModel(state: typeof MessagesAnnotation.State) {
  const response = await model.invoke(state.messages);
  return { messages: [response] };
}

// Build the graph
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addEdge("__start__", "agent")
  .addNode("tools", toolNode)
  .addEdge("tools", "agent")
  .addConditionalEdges("agent", shouldContinue);

const app = workflow.compile();

// Export invoke function - returns 10 destinations
export async function findDestinations(criteria: string): Promise<string[]> {
  console.log("🔍 Broad Search Agent: Finding vacation destinations...");

  const prompt = `You are a travel expert. Based on these vacation criteria: "${criteria}"

Find exactly 10 diverse vacation destinations that match these requirements.
Search the web for current information about destinations that fit the criteria.

Return ONLY a JSON array of exactly 10 destination names (city, country format).
Example: ["Cancun, Mexico", "Phuket, Thailand", "Bali, Indonesia"]

Do not include any explanation, just the JSON array.`;

  const finalState = await app.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const lastMessage = finalState.messages[finalState.messages.length - 1];
  const content = lastMessage.content as string;

  // Extract JSON array from response
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    const destinations = JSON.parse(jsonMatch[0]);
    console.log(`✅ Found ${destinations.length} destinations:`, destinations.join(", "));
    console.log(`➡️  Passing all ${destinations.length} destinations to Weather Agent\n`);
    return destinations;
  }

  throw new Error("Failed to parse destinations from response");
}
