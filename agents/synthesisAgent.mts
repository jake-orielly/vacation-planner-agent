// Load environment variables
import dotenv from "dotenv";
dotenv.config();

import { StateGraph, MessagesAnnotation } from "@langchain/langgraph";
import { ChatOpenAI } from "@langchain/openai";
import type { BudgetBreakdown, TransportOptions, FilteredAgentResult } from "./types.mjs";

// Initialize model (no tools needed for synthesis)
const model = new ChatOpenAI({
  model: "gpt-4o-mini",
  temperature: 0.3,
});

// Model calling function
async function callModel(state: typeof MessagesAnnotation.State) {
  const response = await model.invoke(state.messages);
  return { messages: [response] };
}

// Build the graph (simpler - no tools)
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addEdge("__start__", "agent")
  .addEdge("agent", "__end__");

const app = workflow.compile();

// Export invoke function - now outputs rich formatted text
export async function synthesizeResults(
  weatherData: FilteredAgentResult,
  accommodationData: FilteredAgentResult,
  activitiesData: FilteredAgentResult,
  wildcardData: FilteredAgentResult,
  budgetData: BudgetBreakdown[],
  travelData: TransportOptions[],
  criteria: string
): Promise<void> {
  console.log("🎯 Synthesis Agent: Creating final recommendations...\n");

  const destinations = budgetData.map(b => b.destination);

  const prompt = `You are a travel decision expert. Create a comprehensive, beautifully formatted final report.

User criteria: "${criteria}"

TOP 3 DESTINATIONS (already filtered and ranked):
${JSON.stringify(destinations)}

RATINGS DATA:
Weather: ${JSON.stringify(weatherData.ratings.filter(r => destinations.includes(r.destination)))}
Accommodation: ${JSON.stringify(accommodationData.ratings.filter(r => destinations.includes(r.destination)))}
Activities: ${JSON.stringify(activitiesData.ratings.filter(r => destinations.includes(r.destination)))}
Wildcard: ${JSON.stringify(wildcardData.ratings.filter(r => destinations.includes(r.destination)))}

BUDGET DATA:
${JSON.stringify(budgetData, null, 2)}

TRAVEL DATA:
${JSON.stringify(travelData, null, 2)}

Create a beautifully formatted report following this EXACT structure:

═══════════════════════════════════════════════════════════
🏖️  TOP 3 VACATION DESTINATIONS FOR YOU
═══════════════════════════════════════════════════════════

🏆 #1: [DESTINATION NAME] - Overall Score: X.X/10

📊 RATINGS:
   🌤️  Weather: X/10 - [explanation]
   🏨 Accommodation: X/10 - [explanation]
   🏄 Activities: X/10 - [explanation]
   ✨ Special Features: X/10 - [explanation]

💰 BUDGET BREAKDOWN (${budgetData[0].tripDuration}-day trip):
   ✈️  Flights: $X,XXX - $X,XXX
   🏨 Accommodation: $X,XXX - $X,XXX ($XXX/night for ${budgetData[0].tripDuration} nights)
   🍽️  Meals: $XXX - $XXX ($XX/day)
   🎯 Activities: $XXX - $XXX
   💵 Miscellaneous: $XXX - $XXX

   💰 TOTAL: $X,XXX - $X,XXX
   [✓ Fits your budget / ✗ Exceeds your $X,XXX budget by $XXX]

✈️  GETTING THERE from [Departure City]:
   🛫 Best Option: [Direct flight/Train/etc]
   ⏱️  Duration: [time]
   🎫 Airlines: [airlines]
   💡 Details: [specific recommendation and reasoning]

📝 WHY THIS IS #1: [2-3 sentence compelling summary synthesizing all factors]

───────────────────────────────────────────────────────────

[Repeat same format for #2 and #3]

═══════════════════════════════════════════════════════════

Use the actual data provided. Make it engaging and helpful. Calculate overall scores as average of 4 rating categories.`;

  const finalState = await app.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const lastMessage = finalState.messages[finalState.messages.length - 1];
  const content = lastMessage.content as string;

  // Print the formatted output directly
  console.log(content);
  console.log("\n✅ Vacation planning complete!\n");
}
