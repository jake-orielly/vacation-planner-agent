// Load environment variables
import dotenv from "dotenv";
dotenv.config();

import { StateGraph, MessagesAnnotation } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage } from "@langchain/core/messages";
import type { TransportOptions } from "./types.mjs";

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

// Export invoke function - receives top 3 destinations
export async function planTravel(
  destinations: string[],
  departureCity: string
): Promise<TransportOptions[]> {
  console.log(`✈️  Travel Planning Agent: Researching transport options from ${departureCity}...`);

  const prompt = `You are a travel logistics expert. Research comprehensive transportation options for each destination.

Departure city: ${departureCity}
Destinations: ${JSON.stringify(destinations)}

For EACH destination, search the web for CURRENT, REAL transportation information:

1. FLIGHTS:
   - Are there direct flights available? From which airlines?
   - If no direct flights, what are typical layover options?
   - Average flight duration (direct and with layovers)
   - Major airlines that service this route
   - Typical booking window recommendations

2. TRAINS (if applicable):
   - Is the destination reachable by train from ${departureCity} or nearby?
   - If yes: routes, duration, operators, scenic value
   - If no: state null

3. OTHER TRANSPORT:
   - Ferries, buses, rental car needs
   - Any unique transport considerations

4. RECOMMENDATION:
   - What's the best transport option considering cost, time, and convenience?
   - Clear reasoning for the recommendation

Return ONLY a JSON array with this EXACT format:
[
  {
    "destination": "Cancun, Mexico",
    "departureCity": "${departureCity}",
    "transportOptions": {
      "flights": {
        "directAvailable": true,
        "directDuration": "4 hours 30 minutes",
        "layoverOptions": "Also available via Houston or Dallas, adds 2-4 hours",
        "airlines": ["American Airlines", "JetBlue", "United"],
        "recommendation": "Direct flight is best option - frequent service, reasonable duration"
      },
      "trains": null,
      "other": "Airport shuttle to hotel zone $30-40, taxis available",
      "bestOption": "Direct flight",
      "reasoning": "Direct flights are frequent, competitively priced, and save significant time compared to connections. No viable train option for this route."
    }
  }
]

Include all ${destinations.length} destinations. Search for REAL, CURRENT information.`;

  const finalState = await app.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const lastMessage = finalState.messages[finalState.messages.length - 1];
  const content = lastMessage.content as string;

  // Extract JSON array from response
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    const travelPlans = JSON.parse(jsonMatch[0]);
    console.log(`✅ Researched travel options for ${travelPlans.length} destinations`);

    travelPlans.forEach((plan: TransportOptions) => {
      const flightType = plan.transportOptions.flights.directAvailable ? "Direct" : "Connection";
      console.log(`   ✈️  ${plan.destination}: ${flightType} flights available (${plan.transportOptions.bestOption})`);
    });
    console.log();

    return travelPlans;
  }

  throw new Error("Failed to parse travel plans from response");
}
