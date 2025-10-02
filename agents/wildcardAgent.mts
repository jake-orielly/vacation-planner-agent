// Load environment variables
import dotenv from "dotenv";
dotenv.config();

import { StateGraph, MessagesAnnotation } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage } from "@langchain/core/messages";
import type { FilteredAgentResult } from "./types.mjs";

// Initialize tools and model
const tools = [new TavilySearchResults({ maxResults: 3 })];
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

// Export invoke function - rates all 10 destinations, identifies top 3
export async function rateWildcard(
  destinations: string[],
  criteria: string
): Promise<FilteredAgentResult> {
  console.log(`   ✨ Wildcard Agent: Analyzing ${destinations.length} destinations...`);

  const prompt = `You are a creative travel expert looking for unique and unexpected factors.

User criteria: "${criteria}"
Destinations to evaluate: ${JSON.stringify(destinations)}

For each destination, search for UNIQUE and UNEXPECTED factors that might influence the decision, then rate on a scale of 1-10 based on:
- Cultural events, festivals, or special happenings during travel period
- Hidden gems and local secrets
- Food scene and unique culinary experiences
- Safety, visa requirements, and ease of travel
- Value for money and current deals
- "X-factor" - something special that makes this destination stand out

Return ONLY a JSON array with this exact format:
[
  {
    "destination": "Cancun, Mexico",
    "rating": 7,
    "explanation": "Visa-free for most, direct flights available, Spring Equinox at Chichen Itza nearby, amazing street tacos"
  }
]

Include all ${destinations.length} destinations. No additional text.`;

  const finalState = await app.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const lastMessage = finalState.messages[finalState.messages.length - 1];
  const content = lastMessage.content as string;

  // Extract JSON array from response
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    const ratings = JSON.parse(jsonMatch[0]);

    // Sort by rating and identify top 3 (but return all ratings)
    const sortedRatings = ratings.sort((a: any, b: any) => b.rating - a.rating);
    const top3 = sortedRatings.slice(0, 3);
    const filteredDestinations = top3.map((r: any) => r.destination);

    console.log(`      ✓ Completed (Top pick: ${filteredDestinations[0]})`);

    return {
      filteredDestinations,
      ratings: sortedRatings  // Return all ratings
    };
  }

  throw new Error("Failed to parse wildcard ratings from response");
}
