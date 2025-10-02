# LangGraph Agent - Setup and Testing Guide

## Prerequisites

Before you begin, ensure you have:

1. **Node.js 18 or newer** installed
   - Check version: `node --version`
   - Download from: https://nodejs.org/

2. **Tavily API Key**
   - Sign up at: https://tavily.com/
   - Get your API key from the dashboard

3. **OpenAI API Key**
   - Sign up at: https://platform.openai.com/
   - Create API key in your account settings

## Installation Steps

### Step 1: Navigate to the Project Directory

```bash
cd langgraph-agent
```

### Step 2: Verify Dependencies

The required packages should already be installed. If not, run:

```bash
npm install
```

This installs:
- `@langchain/core` - Core LangChain functionality
- `@langchain/langgraph` - Graph-based agent framework
- `@langchain/openai` - OpenAI integration
- `@langchain/community` - Community tools (Tavily search)

### Step 3: Configure API Keys

Open the `agent.mts` file and replace the placeholder API keys with your actual keys:

```typescript
// Replace these with your actual API keys
process.env.OPENAI_API_KEY = "sk-your-actual-openai-key-here";
process.env.TAVILY_API_KEY = "tvly-your-actual-tavily-key-here";
```

**Security Tip**: For production use, store API keys in environment variables or a `.env` file instead of hardcoding them.

## Running the Agent

### Basic Execution

Run the agent with:

```bash
npx tsx agent.mts
```

**What happens:**
1. The agent receives the question: "what is the current weather in sf"
2. It uses the Tavily search tool to find current weather information
3. It processes the search results
4. It returns a natural language answer

**Expected Output:**
You should see a response about the current weather in San Francisco, similar to:
```
Based on the search results, the current weather in San Francisco is...
```

## Testing the Functionality

### Test 1: Basic Weather Query (Default)

The agent is already configured to test weather queries. Just run:

```bash
npx tsx agent.mts
```

### Test 2: Custom Questions

To test with different questions, modify the `HumanMessage` in `agent.mts`:

```typescript
// Change this line:
{ messages: [new HumanMessage("what is the current weather in sf")] },

// To something like:
{ messages: [new HumanMessage("what are the latest news about AI?")] },
```

Then run again:
```bash
npx tsx agent.mts
```

### Test 3: Conversation Memory

The agent uses a `thread_id` to maintain conversation context. To test memory:

1. Modify `agent.mts` to include multiple interactions:

```typescript
// First question
const response1 = await agent.invoke(
  { messages: [new HumanMessage("what is the capital of France?")] },
  { configurable: { thread_id: "42" } }
);
console.log("Response 1:", response1.messages[response1.messages.length - 1].content);

// Follow-up question (agent remembers context)
const response2 = await agent.invoke(
  { messages: [new HumanMessage("what is the population there?")] },
  { configurable: { thread_id: "42" } }
);
console.log("Response 2:", response2.messages[response2.messages.length - 1].content);
```

2. Run the modified agent:
```bash
npx tsx agent.mts
```

The agent should understand "there" refers to Paris from the previous question.

### Test 4: Different Conversation Threads

Test thread isolation by using different `thread_id` values:

```typescript
// Thread 1
await agent.invoke(
  { messages: [new HumanMessage("My name is Alice")] },
  { configurable: { thread_id: "thread-1" } }
);

// Thread 2 (different conversation)
await agent.invoke(
  { messages: [new HumanMessage("What is my name?")] },
  { configurable: { thread_id: "thread-2" } }
);
// Agent won't know the name because it's a different thread

// Back to Thread 1
await agent.invoke(
  { messages: [new HumanMessage("What is my name?")] },
  { configurable: { thread_id: "thread-1" } }
);
// Agent will remember "Alice" from thread-1
```

## Click Testing / Interactive Mode

For interactive testing, create a new file `interactive.mts`:

```typescript
import * as readline from 'readline';
import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { ChatOpenAI } from "@langchain/openai";
import { MemorySaver } from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";
import { createReactAgent } from "@langchain/langgraph/prebuilt";

process.env.OPENAI_API_KEY = "sk-your-key-here";
process.env.TAVILY_API_KEY = "tvly-your-key-here";

const agentTools = [new TavilySearchResults({ maxResults: 3 })];
const agentModel = new ChatOpenAI({ temperature: 0 });
const agentCheckpointer = new MemorySaver();
const agent = createReactAgent({
  llm: agentModel,
  tools: agentTools,
  checkpointSaver: agentCheckpointer,
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const threadId = Date.now().toString();

async function chat() {
  rl.question('You: ', async (input) => {
    if (input.toLowerCase() === 'exit' || input.toLowerCase() === 'quit') {
      console.log('Goodbye!');
      rl.close();
      return;
    }

    const response = await agent.invoke(
      { messages: [new HumanMessage(input)] },
      { configurable: { thread_id: threadId } }
    );

    console.log('Agent:', response.messages[response.messages.length - 1].content);
    console.log('---');
    chat();
  });
}

console.log('LangGraph Agent - Interactive Mode');
console.log('Type "exit" or "quit" to end the conversation\n');
chat();
```

Run interactive mode:
```bash
npx tsx interactive.mts
```

Now you can have a conversation with the agent. Try:
- "What's the weather in Tokyo?"
- "How about New York?"
- "What time is it there?"

## Troubleshooting

### Error: "OPENAI_API_KEY is not set"
- Ensure you've replaced the placeholder with your actual API key
- Check that the key starts with `sk-`

### Error: "TAVILY_API_KEY is not set"
- Ensure you've replaced the placeholder with your actual API key
- Check that the key starts with `tvly-`

### Error: "Cannot find module 'tsx'"
- The `npx` command automatically downloads `tsx` when needed
- If issues persist, install globally: `npm install -g tsx`

### Error: Rate limit exceeded
- You've hit API usage limits
- Check your OpenAI/Tavily account dashboard
- Consider adding delays between requests

### No search results returned
- Verify Tavily API key is valid
- Check internet connection
- The Tavily service might be temporarily unavailable

## Next Steps

1. **Explore Tool Customization**: Add your own tools to extend agent capabilities
2. **Integrate into Applications**: Use the agent in web apps, CLIs, or APIs
3. **Experiment with Models**: Try different OpenAI models or other LLM providers
4. **Implement Persistent Storage**: Replace `MemorySaver` with database-backed storage
5. **Add Error Handling**: Implement robust error handling for production use

## Example Use Cases

- **Research Assistant**: Answer questions using current web data
- **News Aggregator**: Fetch and summarize latest news on topics
- **Travel Planner**: Get current information about destinations
- **Tech Support**: Find solutions to technical problems
- **Market Research**: Gather current market data and trends

## Resources

- LangGraph Documentation: https://langchain-ai.github.io/langgraphjs/
- LangChain JS Docs: https://js.langchain.com/
- OpenAI API Docs: https://platform.openai.com/docs
- Tavily API Docs: https://docs.tavily.com/
