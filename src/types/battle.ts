export interface Message {
  role: string;
  content: string;
  model_id: string;
  timestamp: string;
}

export interface BattleState {
  current_round: number;
  max_rounds: number;
  messages: Message[];
  models: string[];
  user_intervention_needed: boolean;
  relay?: RelayState;
}

export interface Round {
  round_number: number;
  messages: Message[];
  timestamp: string;
}

export interface ModelResponse {
  model_id: string;
  content: string;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  latency: number;
}

export type RelayRole = 'draft' | 'improve' | 'review';

export interface RelayReviewScore {
  correctness: number;
  completeness: number;
  actionability: number;
  clarity: number;
  total: number;
  delta: number;
  summary: string;
  needs_improvement: boolean;
}

export interface RelayRoundRecord {
  round: number;
  actor_model_id: string;
  reviewer_model_id: string;
  role: RelayRole;
  answer: string;
  review: RelayReviewScore;
  raw_review: string;
  timestamp: string;
}

export interface RelayModelScore {
  model_id: string;
  contribution_score: number;
  review_score: number;
  total_score: number;
  contributions: number;
  reviews: number;
  notes: string[];
}

export interface RelayState {
  mode: 'relay';
  quality_threshold: number;
  stabilization_delta: number;
  max_relay_rounds: number;
  current_answer: string;
  final_answer: string;
  final_score: number;
  finalized: boolean;
  stop_reason?: string;
  rounds: RelayRoundRecord[];
  model_scores: RelayModelScore[];
}
