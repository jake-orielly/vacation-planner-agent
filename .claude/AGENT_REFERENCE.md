# LangGraph Multi-Agent Vacation Planner - Developer Reference

## Architecture Overview

This implementation uses LangGraph's StateGraph to build a multi-agent system for vacation planning. The system coordinates 7 specialized agents that work together to recommend vacation destinations based on user criteria with detailed budget and travel planning.

### System Flow

1. **Broad Search Agent**: Finds 10 candidate destinations matching user criteria
2. **Parallel Specialist Agents**: All 4 agents rate all 10 destinations simultaneously
   - Weather Agent: Analyzes climate and weather conditions
   - Accommodation Agent: Evaluates lodging options and value
   - Activities Agent: Assesses available activities matching user interests
   - Wildcard Agent: Evaluates unique/miscellaneous factors
   - Each agent returns ratings for all 10 destinations and identifies their top picks
3. **Combined Scoring**: Calculate overall scores by averaging all 4 agent ratings, select top 3
4. **Budget & Travel Planning** (run in parallel on top 3):
   - Budget Agent: Calculates comprehensive trip budgets with realistic pricing
   - Travel Planning Agent: Researches transportation options from departure city
5. **Synthesis Agent**: Generates beautifully formatted final recommendations

## File Structure

```
langgraph-agent/
├── agents/
│   ├── types.mts                # Shared TypeScript type definitions
│   ├── vacationPlanner.mts      # Main orchestrator
│   ├── broadSearchAgent.mts     # Destination discovery (10 results)
│   ├── weatherAgent.mts         # Weather analysis (filters to 6)
│   ├── accommodationAgent.mts   # Lodging evaluation (filters to 5)
│   ├── activitiesAgent.mts      # Activity matching (filters to 4)
│   ├── wildcardAgent.mts        # Wildcard factors (filters to 3)
│   ├── budgetAgent.mts          # Budget calculation (top 3)
│   ├── travelPlanningAgent.mts  # Transportation research (top 3)
│   └── synthesisAgent.mts       # Final report generation
├── agent.mts                    # Simple ReAct agent example
├── package.json                 # Node.js dependencies
└── .env                         # API keys configuration
```

## Dependencies

```json
{
  "@langchain/core": "^0.3.78",
  "@langchain/langgraph": "^0.4.9",
  "@langchain/openai": "^0.6.14",
  "@langchain/community": "^0.3.57",
  "dotenv": "^16.4.7"
}
```

## Running the System

```bash
# Full vacation planner with all agents
npx tsx agents/vacationPlanner.mts "7-day beach vacation in May, budget $3000, love snorkeling and local food, traveling from New York"

# Simple ReAct agent example
npx tsx agent.mts "what is the current weather in San Francisco"
```

**Note**: The system will prompt for missing required information (departure city, trip duration) if not included in the criteria.

## Environment Configuration

Create a `.env` file with:
```
OPENAI_API_KEY=sk-...
TAVILY_API_KEY=tvly-...
```

**Required Keys**:
- `OPENAI_API_KEY`: OpenAI API authentication
- `TAVILY_API_KEY`: Tavily search API authentication

## Shared Type Definitions (`types.mts`)

All agents use centralized TypeScript interfaces for type safety:

```typescript
// Core rating interface used by all filtering agents
export interface DestinationRating {
  destination: string;
  rating: number;
  explanation: string;
}

// Return type for filtering agents (weather, accommodation, activities, wildcard)
export interface FilteredAgentResult {
  filteredDestinations: string[];
  ratings: DestinationRating[];
}

// Budget agent return type
export interface BudgetBreakdown { ... }

// Travel agent return type
export interface TransportOptions { ... }
```

This centralized approach ensures consistency and makes the codebase easier to maintain.

## Agent Components

### 1. Broad Search Agent (`broadSearchAgent.mts`)

**Purpose**: Discovers 10 candidate destinations matching user criteria

**Key Features**:
- Uses `TavilySearchResults` with `maxResults: 5` for web search
- Model: `gpt-4o-mini` with `temperature: 0.7` (creative exploration)
- Returns structured JSON array of destinations

**Graph Structure**:
```typescript
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addEdge("__start__", "agent")
  .addNode("tools", toolNode)
  .addEdge("tools", "agent")
  .addConditionalEdges("agent", shouldContinue);
```

**Pattern**: ReAct-style loop with conditional tool calling
- Agent decides whether to use search tool or return results
- `shouldContinue` checks for `tool_calls` to determine next step

### 2. Weather Agent (`weatherAgent.mts`)

**Purpose**: Evaluates weather conditions for all 10 destinations

**Key Features**:
- Uses `TavilySearchResults` with `maxResults: 3`
- Model: `gpt-4o-mini` with `temperature: 0` (factual analysis)
- Rates all destinations 1-10 based on climate suitability
- Returns `FilteredAgentResult` with ratings for all 10 + top 6 picks

**Output Interface**:
```typescript
interface FilteredAgentResult {
  filteredDestinations: string[];  // Top 6 destinations
  ratings: DestinationRating[];     // All ratings with explanations
}

interface DestinationRating {
  destination: string;
  rating: number;
  explanation: string;
}
```

### 3. Accommodation Agent (`accommodationAgent.mts`)

**Purpose**: Evaluates lodging options for all 10 destinations

**Key Features**:
- Same structure as Weather Agent
- Focuses on hotel quality, pricing, and availability
- Returns ratings for all 10 + top 5 picks

### 4. Activities Agent (`activitiesAgent.mts`)

**Purpose**: Assesses available activities for all 10 destinations

**Key Features**:
- Same structure as Weather Agent
- Evaluates activity availability and quality matching user interests
- Returns ratings for all 10 + top 4 picks

### 5. Wildcard Agent (`wildcardAgent.mts`)

**Purpose**: Evaluates unique factors for all 10 destinations

**Key Features**:
- Same structure as Weather Agent
- Considers food scene, culture, safety, accessibility, etc.
- Returns ratings for all 10 + top 3 picks

### 6. Budget Agent (`budgetAgent.mts`)

**Purpose**: Calculates comprehensive, realistic budgets for top 3 destinations

**Key Features**:
- Uses `TavilySearchResults` with `maxResults: 5` for current pricing
- Model: `gpt-4o-mini` with `temperature: 0` (accurate calculations)
- Extracts user budget from criteria if present
- Researches real flight, accommodation, meal, and activity costs
- Receives context from accommodation and activities agents

**Output Interface**:
```typescript
interface BudgetBreakdown {
  destination: string;
  tripDuration: number;
  budgetBreakdown: {
    flights: { min: number; max: number; details: string };
    accommodation: { min: number; max: number; perNight: number; details: string };
    meals: { min: number; max: number; perDay: number; details: string };
    activities: { min: number; max: number; details: string };
    miscellaneous: { min: number; max: number };
    totalRange: { min: number; max: number };
  };
  fitsUserBudget: boolean;
  explanation: string;
}
```

### 7. Travel Planning Agent (`travelPlanningAgent.mts`)

**Purpose**: Researches transportation options from departure city to top 3 destinations

**Key Features**:
- Uses `TavilySearchResults` with `maxResults: 5`
- Model: `gpt-4o-mini` with `temperature: 0`
- Researches flights (direct/connections), trains, and other transport
- Provides specific recommendations with reasoning

**Output Interface**:
```typescript
interface TransportOptions {
  destination: string;
  departureCity: string;
  transportOptions: {
    flights: {
      directAvailable: boolean;
      directDuration: string;
      layoverOptions: string;
      airlines: string[];
      recommendation: string;
    };
    trains: {
      available: boolean;
      routes: string;
      duration: string;
      operators: string[];
    } | null;
    other: string;
    bestOption: string;
    reasoning: string;
  };
}
```

### 8. Synthesis Agent (`synthesisAgent.mts`)

**Purpose**: Generates beautifully formatted final recommendations with all data

**Key Features**:
- No tools needed (pure synthesis and formatting)
- Model: `gpt-4o-mini` with `temperature: 0.3` (balanced, creative)
- Receives data from all agents: ratings, budgets, travel options
- Outputs rich formatted text report (not JSON)
- Calculates overall scores as average of 4 rating categories

**Graph Structure** (simplified - no tools):
```typescript
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addEdge("__start__", "agent")
  .addEdge("agent", "__end__");
```

**Output Format**:
- Beautifully formatted terminal output
- Top 3 destinations with rankings
- Comprehensive breakdown: ratings, budget, travel options
- Compelling "Why This Is #X" summaries for each destination

## Orchestration (`vacationPlanner.mts`)

The main planner coordinates all agents using a **parallel evaluation + scoring pattern**:

```typescript
async function planVacation() {
  // Extract or prompt for required information
  let departureCity = extractDepartureCity(userCriteria) || await promptUser("...");
  let tripDuration = extractTripDuration(userCriteria) || await promptUser("...");

  // Step 1: Find 10 destinations
  const allDestinations = await findDestinations(userCriteria);

  // Step 2: Run 4 specialist agents in parallel on all 10 destinations
  const [weatherResult, accommodationResult, activitiesResult, wildcardResult] =
    await Promise.all([
      rateWeather(allDestinations, userCriteria),
      rateAccommodation(allDestinations, userCriteria),
      rateActivities(allDestinations, userCriteria),
      rateWildcard(allDestinations, userCriteria),
    ]);

  // Calculate average scores for each destination and select top 3
  const destinationScores = new Map();
  for (const dest of allDestinations) {
    const weatherRating = weatherResult.ratings.find(r => r.destination === dest)?.rating || 0;
    const accommodationRating = accommodationResult.ratings.find(r => r.destination === dest)?.rating || 0;
    const activitiesRating = activitiesResult.ratings.find(r => r.destination === dest)?.rating || 0;
    const wildcardRating = wildcardResult.ratings.find(r => r.destination === dest)?.rating || 0;

    const avgScore = (weatherRating + accommodationRating + activitiesRating + wildcardRating) / 4;
    destinationScores.set(dest, { total: avgScore });
  }

  const top3Destinations = Array.from(destinationScores.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 3)
    .map(([dest]) => dest);

  // Step 3: Budget & Travel planning in parallel (top 3)
  const [budgetData, travelData] = await Promise.all([
    calculateBudgets(top3Destinations, userCriteria, tripDuration, departureCity, ...),
    planTravel(top3Destinations, departureCity),
  ]);

  // Step 4: Synthesize and display
  await synthesizeResults(weatherResult, accommodationResult, activitiesResult, wildcardResult, budgetData, travelData, userCriteria);
}
```

**Key Design Decisions**:
- **Parallel specialist agents (Step 2)**: All 4 agents run simultaneously on all 10 destinations for maximum speed
- **Combined scoring**: Average all 4 ratings to objectively determine top 3 destinations
- **Parallel budget/travel (Step 3)**: Budget and travel agents run simultaneously on top 3
- **Interactive prompts**: System requests missing required info (departure city, trip duration)
- **Data passing**: Budget agent receives context from accommodation and activities agents

## Core LangGraph Patterns

### StateGraph Structure

All agents use the `StateGraph` pattern with `MessagesAnnotation`:

```typescript
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addEdge("__start__", "agent")
  .addNode("tools", toolNode)  // Optional: only if agent uses tools
  .addEdge("tools", "agent")    // Optional: only if agent uses tools
  .addConditionalEdges("agent", shouldContinue);  // Or .addEdge("agent", "__end__")

const app = workflow.compile();
```

**Key Components**:
- **Nodes**: Functions that process state
- **Edges**: Connections between nodes (unconditional)
- **Conditional Edges**: Dynamic routing based on state

### Model Invocation Pattern

```typescript
async function callModel(state: typeof MessagesAnnotation.State) {
  const response = await model.invoke(state.messages);
  return { messages: [response] };
}
```

The state is automatically merged by LangGraph - returning `{ messages: [response] }` appends to the message list.

### Conditional Routing

```typescript
function shouldContinue({ messages }: typeof MessagesAnnotation.State) {
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls?.length) {
    return "tools";  // Route to tool node
  }
  return "__end__";  // Finish
}
```

This enables ReAct-style tool use loops.

## Extension Points

### Adding a New Specialist Agent

1. Copy an existing specialist agent (e.g., `weatherAgent.mts`)
2. Modify the rating criteria in the prompt
3. Update the `FilteredAgentResult` return type in `types.mts` if needed
4. Add to the parallel execution in `vacationPlanner.mts`:

```typescript
import { rateNewCriteria } from "./newAgent.mjs";

// Add to the parallel Promise.all array
const [weatherResult, accommodationResult, activitiesResult, wildcardResult, newCriteriaResult] =
  await Promise.all([
    rateWeather(allDestinations, userCriteria),
    rateAccommodation(allDestinations, userCriteria),
    rateActivities(allDestinations, userCriteria),
    rateWildcard(allDestinations, userCriteria),
    rateNewCriteria(allDestinations, userCriteria),  // New agent added
  ]);

// Update scoring to include new agent's ratings
const avgScore = (weatherRating + accommodationRating + activitiesRating + wildcardRating + newCriteriaRating) / 5;

// Update synthesis to receive new agent's data
await synthesizeResults(..., newCriteriaResult, ...);
```

### Adding Custom Tools

```typescript
import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";

const customTool = new DynamicStructuredTool({
  name: "custom_tool_name",
  description: "Description for agent to understand when to use this tool",
  schema: z.object({
    param1: z.string().describe("Parameter description"),
  }),
  func: async ({ param1 }) => {
    // Tool implementation
    return "result";
  },
});

const tools = [new TavilySearchResults({ maxResults: 3 }), customTool];
```

### Using Different LLM Providers

```typescript
// Anthropic
import { ChatAnthropic } from "@langchain/anthropic";
const model = new ChatAnthropic({ modelName: "claude-3-sonnet-20240229" });

// Google
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
const model = new ChatGoogleGenerativeAI({ modelName: "gemini-pro" });
```

## Design Patterns

### Parallel Evaluation Pattern

The system uses parallel execution for all specialist agents to maximize speed:

```typescript
// All 4 agents evaluate all 10 destinations simultaneously
const [weatherResult, accommodationResult, activitiesResult, wildcardResult] =
  await Promise.all([
    rateWeather(allDestinations, userCriteria),
    rateAccommodation(allDestinations, userCriteria),
    rateActivities(allDestinations, userCriteria),
    rateWildcard(allDestinations, userCriteria),
  ]);
```

**Benefits**:
- Maximum speed: All agents run concurrently instead of waiting sequentially
- Objective scoring: Top 3 selected by averaging all 4 ratings equally
- Complete data: All ratings available for all destinations in synthesis
- No bias: No agent has implicit priority over another

### Combined Scoring

After parallel evaluation, destinations are ranked by their average score across all 4 agents:

```typescript
const avgScore = (weatherRating + accommodationRating + activitiesRating + wildcardRating) / 4;
```

This ensures the top 3 destinations excel across all evaluation criteria.

### Parallel Execution (Budget & Travel)

```typescript
const [budgetData, travelData] = await Promise.all([
  calculateBudgets(destinations, ...),
  planTravel(destinations, departureCity),
]);
```

Budget and travel agents run independently in parallel since they don't depend on each other.

### JSON Output Parsing

Agents are prompted to return JSON, which is extracted via regex:

```typescript
const jsonMatch = content.match(/\[[\s\S]*\]/);
if (jsonMatch) {
  const data = JSON.parse(jsonMatch[0]);
  return data;
}
```

**Why this approach?**
- More reliable than function calling for structured output
- Works consistently across different model configurations
- Allows for natural language reasoning before JSON output

**Note**: The synthesis agent is an exception - it outputs formatted text for direct display, not JSON.

### Temperature Strategy

- **0.7**: Broad Search Agent (creative exploration for diverse destinations)
- **0.0**: Weather, Accommodation, Activities, Wildcard, Budget, Travel agents (factual, consistent analysis)
- **0.3**: Synthesis Agent (balanced reasoning with engaging writing)

## Performance Considerations

- **Parallel specialist agents** saves ~4x time compared to sequential execution
- **All agents evaluate all 10** ensures comprehensive analysis without premature filtering
- **Parallel budget/travel** saves additional time for final step
- **maxResults** tuned per agent: 5 for broad search/budget/travel, 3 for rating agents
- **Temperature 0** on most agents ensures consistent, factual analysis
- **JSON parsing** via regex is faster than streaming for structured output
- **Combined scoring** happens in-memory with no API calls

## Error Handling

```typescript
try {
  const destinations = await findDestinations(userCriteria);
} catch (error) {
  console.error("❌ Error during vacation planning:", error);
  process.exit(1);
}
```

## Security Notes

- Never commit API keys to version control (use `.env`)
- Validate user inputs before processing
- Consider rate limiting for production deployments
- Monitor API usage and costs

## Summary of Current Implementation

### What Makes This System Unique

1. **Parallel Evaluation Architecture**: All 4 specialist agents run simultaneously
   - Maximizes speed: ~4x faster than sequential processing
   - Objective scoring: No agent has implicit priority, top 3 selected by average score
   - Complete data: All ratings available for synthesis

2. **Comprehensive Budget Planning**:
   - Real-time price research for flights, accommodation, meals, activities
   - Budget range calculations with detailed breakdowns
   - User budget validation with clear fit/exceed indicators

3. **Practical Travel Logistics**:
   - Flight research (direct vs. connections, airlines, duration)
   - Alternative transport (trains, ferries) when applicable
   - Clear recommendations with reasoning

4. **Interactive UX**:
   - Prompts for missing critical info (departure city, trip duration)
   - Progress indicators at each step
   - Beautifully formatted final output with all details

5. **Type Safety**:
   - Centralized type definitions in `types.mts`
   - Full TypeScript support throughout
   - Clear interfaces between agents

### Key Files

- **Entry point**: `agents/vacationPlanner.mts`
- **Simple example**: `agent.mts` (basic ReAct agent)
- **Type definitions**: `agents/types.mts`
- **Agent count**: 7 specialized agents working in concert
