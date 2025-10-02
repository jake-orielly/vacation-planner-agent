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

// Export invoke function - rates all 10 destinations, identifies top 4
export async function rateActivities(
  destinations: string[],
  criteria: string
): Promise<FilteredAgentResult> {
  console.log(`   🏄 Activities Agent: Analyzing ${destinations.length} destinations...`);

  const prompt = `You are an activities and attractions expert for vacation planning.

User criteria: "${criteria}"
Destinations to evaluate: ${JSON.stringify(destinations)}

For each destination, search the web for activities and attractions, then rate it on a scale of 1-10 based on:
- Availability of activities mentioned in user criteria (e.g., snorkeling, hiking, museums)
- Variety and quality of tours and excursions
- Unique experiences and attractions
- Family-friendly or adult-oriented options as appropriate
- Value and accessibility of activities

Return ONLY a JSON array with this exact format:
[
  {
    "destination": "Cancun, Mexico",
    "rating": 9,
    "explanation": "World-class snorkeling at Great Maya Reef, cenote diving, Mayan ruins, water sports"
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

    // Sort by rating and identify top 4 (but return all ratings)
    const sortedRatings = ratings.sort((a: any, b: any) => b.rating - a.rating);
    const top4 = sortedRatings.slice(0, 4);
    const filteredDestinations = top4.map((r: any) => r.destination);

    console.log(`      ✓ Completed (Top pick: ${filteredDestinations[0]})`);

    return {
      filteredDestinations,
      ratings: sortedRatings  // Return all ratings
    };
  }

  throw new Error("Failed to parse activities ratings from response");
}
