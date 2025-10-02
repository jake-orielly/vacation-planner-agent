// Load environment variables
import dotenv from "dotenv";
dotenv.config();

import { StateGraph, MessagesAnnotation } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage } from "@langchain/core/messages";
import type { BudgetBreakdown, FilteredAgentResult } from "./types.mjs";

// Initialize tools and model
const tools = [new TavilySearchResults({ maxResults: 5 })];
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

// Extract budget from criteria if present
function extractBudget(criteria: string): number | null {
  const budgetMatch = criteria.match(/\$\s*(\d+(?:,\d{3})*)/);
  if (budgetMatch) {
    return parseInt(budgetMatch[1].replace(/,/g, ""));
  }
  return null;
}

// Export invoke function - receives top 3 destinations
export async function calculateBudgets(
  destinations: string[],
  criteria: string,
  tripDuration: number,
  departureCity: string,
  accommodationData: FilteredAgentResult,
  activitiesData: FilteredAgentResult
): Promise<BudgetBreakdown[]> {
  console.log(`💰 Budget Agent: Calculating detailed budgets for ${destinations.length} destinations...`);
  console.log(`   Trip duration: ${tripDuration} days, Departure: ${departureCity}`);

  const userBudget = extractBudget(criteria);
  const budgetNote = userBudget ? `User's budget is $${userBudget}` : "No specific budget mentioned";

  const prompt = `You are a travel budget expert. Calculate comprehensive, REALISTIC budget estimates for each destination.

User criteria: "${criteria}"
${budgetNote}
Trip duration: ${tripDuration} days
Departure city: ${departureCity}
Destinations to evaluate: ${JSON.stringify(destinations)}

Accommodation context: ${JSON.stringify(accommodationData.ratings.filter(r => destinations.includes(r.destination)))}
Activities context: ${JSON.stringify(activitiesData.ratings.filter(r => destinations.includes(r.destination)))}

For EACH destination, search the web for CURRENT, REAL pricing data and calculate:

1. FLIGHTS/TRAVEL: Search for actual round-trip flight prices from ${departureCity}. Look for current price ranges.
2. ACCOMMODATION: Use the accommodation context AND search for current nightly rates. Calculate: rate × ${tripDuration} nights
3. MEALS: Search for typical meal costs (breakfast, lunch, dinner). Calculate: daily cost × ${tripDuration} days
4. ACTIVITIES: Use the activities context AND search for typical activity costs. Estimate total for the trip.
5. MISCELLANEOUS: Add 10-15% buffer for extras, tips, transport, etc.

Return ONLY a JSON array with this EXACT format (use REAL numbers from your searches):
[
  {
    "destination": "Cancun, Mexico",
    "tripDuration": ${tripDuration},
    "budgetBreakdown": {
      "flights": {
        "min": 450,
        "max": 750,
        "details": "Direct flights from ${departureCity} via American Airlines and JetBlue, typical range based on current search"
      },
      "accommodation": {
        "min": 700,
        "max": 1400,
        "perNight": 100,
        "details": "Mid-range all-inclusive resorts $100-200/night, ${tripDuration} nights"
      },
      "meals": {
        "min": 210,
        "max": 350,
        "perDay": 30,
        "details": "Street food to mid-range restaurants, $30-50/day, ${tripDuration} days"
      },
      "activities": {
        "min": 200,
        "max": 400,
        "details": "Snorkeling tour $60, ruins visit $50, water sports $100-200"
      },
      "miscellaneous": {
        "min": 175,
        "max": 290
      },
      "totalRange": {
        "min": 1735,
        "max": 3190
      }
    },
    "fitsUserBudget": true,
    "explanation": "With a minimum of $1,735 and maximum of $3,190, this trip fits comfortably within your $3,000 budget at the mid-range level."
  }
]

CRITICAL: Search the web for REAL, CURRENT prices. Do NOT make up numbers. Include all ${destinations.length} destinations.`;

  const finalState = await app.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const lastMessage = finalState.messages[finalState.messages.length - 1];
  const content = lastMessage.content as string;

  // Extract JSON array from response
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    const budgets = JSON.parse(jsonMatch[0]);
    console.log(`✅ Calculated budgets for ${budgets.length} destinations`);

    budgets.forEach((budget: BudgetBreakdown) => {
      const fits = budget.fitsUserBudget ? "✓" : "✗";
      console.log(`   ${fits} ${budget.destination}: $${budget.budgetBreakdown.totalRange.min}-$${budget.budgetBreakdown.totalRange.max}`);
    });
    console.log();

    return budgets;
  }

  throw new Error("Failed to parse budget calculations from response");
}
