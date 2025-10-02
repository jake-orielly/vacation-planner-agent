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
  temperature: 0,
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

// Export invoke function - rates all 10 destinations, identifies top 6
export async function rateWeather(
  destinations: string[],
  criteria: string
): Promise<FilteredAgentResult> {
  console.log(`   🌤️  Weather Agent: Analyzing ${destinations.length} destinations...`);

  const prompt = `You are a weather and climate expert for vacation planning.

User criteria: "${criteria}"
Destinations to evaluate: ${JSON.stringify(destinations)}

For each destination, search the web for current weather information and rate it on a scale of 1-10 based on:
- Temperature and conditions during the travel period
- Seasonal weather patterns
- Likelihood of rain/storms
- Overall comfort for vacation activities

Return ONLY a JSON array with this exact format:
[
  {
    "destination": "Cancun, Mexico",
    "rating": 9,
    "explanation": "Perfect beach weather in May, 85°F average, minimal rainfall"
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

    // Sort by rating and identify top 6 (but return all ratings)
    const sortedRatings = ratings.sort((a: any, b: any) => b.rating - a.rating);
    const top6 = sortedRatings.slice(0, 6);
    const filteredDestinations = top6.map((r: any) => r.destination);

    console.log(`      ✓ Completed (Top pick: ${filteredDestinations[0]})`);

    return {
      filteredDestinations,
      ratings: sortedRatings  // Return all ratings, not just top 6
    };
  }

  throw new Error("Failed to parse weather ratings from response");
}
