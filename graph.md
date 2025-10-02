# Vacation Planner Multi-Agent System

## Full System Architecture

```mermaid
graph TB
    Start([User Criteria]) --> VacationPlanner[Vacation Planner Orchestrator]

    VacationPlanner -->|Step 1| BroadSearch[Broad Search Agent<br/>LangGraph: agent ↔ tools]

    BroadSearch -->|10 destinations| Weather[Weather Agent<br/>LangGraph: agent ↔ tools]

    Weather -->|Top 6 + ratings| Accommodation[Accommodation Agent<br/>LangGraph: agent ↔ tools]

    Accommodation -->|Top 5 + ratings| Activities[Activities Agent<br/>LangGraph: agent ↔ tools]

    Activities -->|Top 4 + ratings| Wildcard[Wildcard Agent<br/>LangGraph: agent ↔ tools]

    Wildcard -->|Top 3 + all ratings| ParallelStart{Step 6: Parallel Processing}

    ParallelStart -->|Top 3| Budget[Budget Agent<br/>LangGraph: agent ↔ tools]
    ParallelStart -->|Top 3| Travel[Travel Planning Agent<br/>LangGraph: agent ↔ tools]

    Budget --> ParallelEnd{Combine Budget & Travel}
    Travel --> ParallelEnd

    ParallelEnd --> Synthesis[Synthesis Agent<br/>LangGraph: agent only]

    Synthesis -->|Final formatted report| End([Top 3 Recommendations])

    classDef orchestrator fill:#e1f5ff,stroke:#01579b,stroke-width:3px,color:#000
    classDef search fill:#fff3e0,stroke:#e65100,stroke-width:2px,color:#000
    classDef specialist fill:#f3e5f5,stroke:#4a148c,stroke-width:2px,color:#000
    classDef financial fill:#ffe0f5,stroke:#880e4f,stroke-width:2px,color:#000
    classDef synthesis fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px,color:#000
    classDef decision fill:#fff9c4,stroke:#f57f17,stroke-width:2px,color:#000

    class VacationPlanner orchestrator
    class BroadSearch search
    class Weather,Accommodation,Activities,Wildcard specialist
    class Budget,Travel financial
    class Synthesis synthesis
    class ParallelStart,ParallelEnd decision
```

## Individual Agent Structure

Each specialist agent (Weather, Accommodation, Activities, Wildcard) follows this pattern:

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
graph TD;
    __start__([START]):::first
    agent(Agent Node<br/>LLM Decision)
    tools(Tools Node<br/>TavilySearchResults)
    __end__([END]):::last

    __start__ --> agent
    tools --> agent
    agent -.->|Has tool calls?| tools
    agent -.->|Complete?| __end__

    classDef default fill:#f2f0ff,line-height:1.2
    classDef first fill-opacity:0
    classDef last fill:#bfb6fc
```

## Data Flow

1. **Broad Search Agent**: Takes user criteria → Returns 10 destinations
2. **Sequential Filtering Agents** (run one after another):
   - **Weather Agent**: 10 destinations → Top 6 + all ratings
   - **Accommodation Agent**: 6 destinations → Top 5 + all ratings
   - **Activities Agent**: 5 destinations → Top 4 + all ratings
   - **Wildcard Agent**: 4 destinations → Top 3 + all ratings
3. **Parallel Research Agents** (run simultaneously on top 3):
   - **Budget Agent**: Calculates detailed budget breakdowns with current prices
   - **Travel Planning Agent**: Researches transportation options from departure city
4. **Synthesis Agent**: Combines all data → Returns formatted report with top 3 recommendations
