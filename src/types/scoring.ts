export interface Score {
  expert_id: string;
  anonymous_id: string;
  total_score: number;
  criterion_scores: Record<string, number>;
  raw_scores: number[];
}

export enum ReviewCriteria {
  LOGIC_COHERENCE = 'logic_coherence',
  EVIDENCE_SUPPORT = 'evidence_support',
  CONSENSUS_CONTRIBUTION = 'consensus_contribution',
  ORIGINALITY = 'originality',
  CLARITY = 'clarity',
  REASONING_DEPTH = 'reasoning_depth',
  ACCURACY = 'accuracy',
  RELEVANCE = 'relevance',
}

export interface Ranking {
  rank: number;
  expert_id: string;
  anonymous_id: string;
  score: number;
  comments: string[];
}
