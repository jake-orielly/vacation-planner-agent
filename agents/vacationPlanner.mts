// Load environment variables
import dotenv from "dotenv";
dotenv.config();

import * as readline from "readline/promises";
import { stdin as input, stdout as output } from "process";

import { findDestinations } from "./broadSearchAgent.mjs";
import { rateWeather } from "./weatherAgent.mjs";
import { rateAccommodation } from "./accommodationAgent.mjs";
import { rateActivities } from "./activitiesAgent.mjs";
import { rateWildcard } from "./wildcardAgent.mjs";
import { calculateBudgets } from "./budgetAgent.mjs";
import { planTravel } from "./travelPlanningAgent.mjs";
import { synthesizeResults } from "./synthesisAgent.mjs";

// Get user criteria from command line
const userCriteria = process.argv.slice(2).join(" ");

if (!userCriteria) {
  console.log("Usage: npx tsx agents/vacationPlanner.mts <vacation criteria>");
  console.log('Example: npx tsx agents/vacationPlanner.mts "7-day beach vacation in May, budget $3000, love snorkeling and local food, traveling from New York"');
  process.exit(1);
}

console.log("🏖️  VACATION PLANNER - Multi-Agent System");
console.log("═".repeat(60));
console.log(`Criteria: ${userCriteria}`);
console.log("═".repeat(60));
console.log();

// Helper functions to extract info from criteria
function extractDepartureCity(criteria: string): string | null {
  const patterns = [
    /(?:from|leaving from|departing from|traveling from)\s+([A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)/i,
    /(?:^|\s)([A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)\s+to\s+/i
  ];

  for (const pattern of patterns) {
    const match = criteria.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }
  return null;
}

function extractTripDuration(criteria: string): number | null {
  const patterns = [
    /(\d+)[\s-]day/i,
    /(\d+)\s+days/i,
    /for\s+(\d+)\s+days/i
  ];

  for (const pattern of patterns) {
    const match = criteria.match(pattern);
    if (match) {
      return parseInt(match[1]);
    }
  }
  return null;
}

async function promptUser(question: string): Promise<string> {
  const rl = readline.createInterface({ input, output });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim();
}

async function planVacation() {
  try {
    // Check for departure location
    let departureCity = extractDepartureCity(userCriteria);
    if (!departureCity) {
      console.log("⚠️  Missing departure location.");
      departureCity = await promptUser("📍 Where will you be traveling from? (e.g., New York, NY): ");
      console.log(`   ✓ Departure city: ${departureCity}\n`);
    } else {
      console.log(`✓ Departure city: ${departureCity}\n`);
    }

    // Check for trip duration
    let tripDuration = extractTripDuration(userCriteria);
    if (!tripDuration) {
      console.log("⚠️  Missing trip duration.");
      const durationStr = await promptUser("📅 How many days will your trip be? (e.g., 7): ");
      tripDuration = parseInt(durationStr);
      console.log(`   ✓ Trip duration: ${tripDuration} days\n`);
    } else {
      console.log(`✓ Trip duration: ${tripDuration} days\n`);
    }

    console.log("═".repeat(60) + "\n");

    // Step 1: Find 10 candidate destinations
    console.log("📍 STEP 1: Finding candidate destinations...\n");
    const allDestinations = await findDestinations(userCriteria);
    console.log("═".repeat(60) + "\n");

    // Step 2: Run 4 specialist agents in parallel on all 10 destinations
    console.log("🔄 STEP 2: Running specialist agents in parallel...\n");

    const [weatherResult, accommodationResult, activitiesResult, wildcardResult] =
      await Promise.all([
        rateWeather(allDestinations, userCriteria),
        rateAccommodation(allDestinations, userCriteria),
        rateActivities(allDestinations, userCriteria),
        rateWildcard(allDestinations, userCriteria),
      ]);

    console.log("\n✅ All specialist agents completed!\n");

    // Combine ratings to determine final top 3 destinations
    console.log("🎯 Calculating overall scores and selecting top 3...\n");

    // Calculate average scores for each destination
    const destinationScores = new Map<string, { scores: number[], total: number }>();

    for (const dest of allDestinations) {
      const weatherRating = weatherResult.ratings.find(r => r.destination === dest)?.rating || 0;
      const accommodationRating = accommodationResult.ratings.find(r => r.destination === dest)?.rating || 0;
      const activitiesRating = activitiesResult.ratings.find(r => r.destination === dest)?.rating || 0;
      const wildcardRating = wildcardResult.ratings.find(r => r.destination === dest)?.rating || 0;

      const avgScore = (weatherRating + accommodationRating + activitiesRating + wildcardRating) / 4;
      destinationScores.set(dest, {
        scores: [weatherRating, accommodationRating, activitiesRating, wildcardRating],
        total: avgScore
      });
    }

    // Sort by total score and take top 3
    const sortedDestinations = Array.from(destinationScores.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 3);

    const top3Destinations = sortedDestinations.map(([dest]) => dest);

    console.log("🏆 Top 3 Destinations (by combined score):");
    sortedDestinations.forEach(([dest, data], idx) => {
      console.log(`   ${idx + 1}. ${dest} (Score: ${data.total.toFixed(1)}/10)`);
    });
    console.log();

    console.log("═".repeat(60) + "\n");

    // Step 3: Budget and Travel planning in parallel (top 3)
    console.log("💰 STEP 3: Budget & travel planning for top 3...\n");

    const [budgetData, travelData] = await Promise.all([
      calculateBudgets(
        top3Destinations,
        userCriteria,
        tripDuration,
        departureCity,
        accommodationResult,
        activitiesResult
      ),
      planTravel(top3Destinations, departureCity),
    ]);

    console.log("═".repeat(60) + "\n");

    // Step 4: Synthesize and display final results
    await synthesizeResults(
      weatherResult,
      accommodationResult,
      activitiesResult,
      wildcardResult,
      budgetData,
      travelData,
      userCriteria
    );

  } catch (error) {
    console.error("❌ Error during vacation planning:", error);
    process.exit(1);
  }
}

// Run the planner
planVacation();
