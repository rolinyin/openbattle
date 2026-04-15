import { BattleState, Message, ModelResponse } from './state.js';

export enum ActionType {
  START_ROUND = 'START_ROUND',
  ADD_MESSAGE = 'ADD_MESSAGE',
  SET_INTERVENTION = 'SET_INTERVENTION',
  TERMINATE = 'TERMINATE',
  ADD_MODEL_RESPONSE = 'ADD_MODEL_RESPONSE',
}

export type Action =
  | { type: ActionType.START_ROUND }
  | { type: ActionType.ADD_MESSAGE; payload: Message }
  | { type: ActionType.SET_INTERVENTION; payload: boolean }
  | { type: ActionType.TERMINATE }
  | { type: ActionType.ADD_MODEL_RESPONSE; payload: ModelResponse };

export interface StateWithHistory {
  current: BattleState;
  history: BattleState[];
}

const MAX_HISTORY_SIZE = 50;

export function createInitialState(maxRounds: number = 10, models: string[] = []): BattleState {
  return {
    current_round: 0,
    max_rounds: maxRounds,
    messages: [],
    models: models,
    user_intervention_needed: false,
  };
}

export function createInitialStateWithHistory(maxRounds: number = 10, models: string[] = []): StateWithHistory {
  const initialState = createInitialState(maxRounds, models);
  return {
    current: initialState,
    history: [],
  };
}

function addToHistory(history: BattleState[], state: BattleState): BattleState[] {
  const newHistory = [...history, state];
  if (newHistory.length > MAX_HISTORY_SIZE) {
    return newHistory.slice(-MAX_HISTORY_SIZE);
  }
  return newHistory;
}

export function reducer(state: BattleState, action: Action): BattleState {
  switch (action.type) {
    case ActionType.START_ROUND: {
      if (state.current_round >= state.max_rounds) {
        return state;
      }
      return {
        ...state,
        current_round: state.current_round + 1,
      };
    }

    case ActionType.ADD_MESSAGE: {
      return {
        ...state,
        messages: [...state.messages, action.payload],
      };
    }

    case ActionType.SET_INTERVENTION: {
      return {
        ...state,
        user_intervention_needed: action.payload,
      };
    }

    case ActionType.TERMINATE: {
      return {
        ...state,
        user_intervention_needed: false,
      };
    }

    case ActionType.ADD_MODEL_RESPONSE: {
      const message: Message = {
        role: 'assistant',
        content: action.payload.content,
        model_id: action.payload.model_id,
        timestamp: new Date().toISOString(),
      };
      return {
        ...state,
        messages: [...state.messages, message],
      };
    }

    default: {
      const exhaustiveCheck: never = action;
      return exhaustiveCheck;
    }
  }
}

export function reducerWithHistory(stateWithHistory: StateWithHistory, action: Action): StateWithHistory {
  const newState = reducer(stateWithHistory.current, action);
  
  if (newState === stateWithHistory.current) {
    return stateWithHistory;
  }
  
  return {
    current: newState,
    history: addToHistory(stateWithHistory.history, stateWithHistory.current),
  };
}

export function canStartRound(state: BattleState): boolean {
  return state.current_round < state.max_rounds && !state.user_intervention_needed;
}

export function isBattleComplete(state: BattleState): boolean {
  return state.current_round >= state.max_rounds;
}

export function undo(stateWithHistory: StateWithHistory): StateWithHistory {
  if (stateWithHistory.history.length === 0) {
    return stateWithHistory;
  }
  
  const previousState = stateWithHistory.history[stateWithHistory.history.length - 1];
  const newHistory = stateWithHistory.history.slice(0, -1);
  
  return {
    current: previousState,
    history: newHistory,
  };
}
