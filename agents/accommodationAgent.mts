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

// Export invoke function - rates all 10 destinations, identifies top 5
export async function rateAccommodation(
  destinations: string[],
  criteria: string
): Promise<FilteredAgentResult> {
  console.log(`   🏨 Accommodation Agent: Analyzing ${destinations.length} destinations...`);

  const prompt = `You are a hotel and lodging expert for vacation planning.

User criteria: "${criteria}"
Destinations to evaluate: ${JSON.stringify(destinations)}

For each destination, search the web for accommodation information and rate it on a scale of 1-10 based on:
- Average hotel/resort prices and value
- Availability and variety of options (hotels, resorts, Airbnb, hostels)
- Quality and reviews of accommodations
- Fit with the user's budget
- Location and proximity to attractions

Return ONLY a JSON array with this exact format:
[
  {
    "destination": "Cancun, Mexico",
    "rating": 8,
    "explanation": "Wide range of all-inclusive resorts $100-200/night, excellent beachfront options"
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

    // Sort by rating and identify top 5 (but return all ratings)
    const sortedRatings = ratings.sort((a: any, b: any) => b.rating - a.rating);
    const top5 = sortedRatings.slice(0, 5);
    const filteredDestinations = top5.map((r: any) => r.destination);

    console.log(`      ✓ Completed (Top pick: ${filteredDestinations[0]})`);

    return {
      filteredDestinations,
      ratings: sortedRatings  // Return all ratings
    };
  }

  throw new Error("Failed to parse accommodation ratings from response");
}
