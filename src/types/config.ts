export interface ModelConfig {
  id: string;
  provider: string;
  api_key: string;
  enabled: boolean;
}

export interface BattleSettings {
  max_rounds: number;
  peer_review: boolean;
}

export interface AppConfig {
  version: string;
  active_models: string[];
  models: ModelConfig[];
  battle_settings: BattleSettings;
}
