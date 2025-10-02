// Shared type definitions for all agents

export interface DestinationRating {
  destination: string;
  rating: number;
  explanation: string;
}

export interface FilteredAgentResult {
  filteredDestinations: string[];
  ratings: DestinationRating[];
}

export interface BudgetBreakdown {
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

export interface TransportOptions {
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

export interface AgentResults {
  weather: FilteredAgentResult;
  accommodation: FilteredAgentResult;
  activities: FilteredAgentResult;
  wildcard: FilteredAgentResult;
  budget: BudgetBreakdown[];
  travel: TransportOptions[];
}
