// ============================================================
// HOST
// ============================================================

export type HostRole = 'ENTERTAINER' | 'EXPERT';
export type HostId = 'HOST_A' | 'HOST_B';

export interface HostProfile {
  id: HostId;
  name: string;
  role: HostRole;
  speakingStyle: string;
  avatarId: string;
  voiceId: string;
}

// ============================================================
// CHAT & DOMANDE
// ============================================================

export type ChatPlatform = 'YOUTUBE' | 'MOCK';

export interface ChatMessage {
  id: string;
  platform: ChatPlatform;
  liveChatId: string;
  userId: string;
  username: string;
  text: string;
  timestamp: number;  // ms epoch
}

export interface QuestionCandidate {
  id: string;
  fromMessageId: string;
  username: string;
  text: string;
  relevanceScore: number;   // 0..1
  noveltyScore: number;     // 0..1
  utilityScore: number;     // 0..1
  combinedScore: number;    // media pesata
  createdAt: number;
  alreadyAnswered: boolean;
}

// ============================================================
// SHOW (state machine)
// ============================================================

export type ShowPhase = 'INTRO' | 'PITCH' | 'DEMO' | 'QNA' | 'OFFER' | 'CLOSE';

export type TransitionType = 'TIMER' | 'QUEUE_THRESHOLD' | 'MANUAL';

export interface TransitionRule {
  type: TransitionType;
  config: {
    durationSec?: number;
    minQueueSize?: number;
    minScore?: number;
  };
}

export interface PhaseConfig {
  phase: ShowPhase;
  defaultDurationSec: number;
  transitionRules: TransitionRule[];
  nextPhase: ShowPhase;
}

export interface ShowState {
  currentPhase: ShowPhase;
  phaseStartedAt: number;
  cycleCount: number;
  hosts: HostProfile[];
  phaseConfigs: PhaseConfig[];
}

// ============================================================
// SEGMENTI & UTTERANCE
// ============================================================

export interface Segment {
  id: string;
  type: 'SCRIPT';
  phase: ShowPhase;
  assignedTo: HostId | 'BOTH';
  payload: {
    questions?: QuestionCandidate[];
    offerState?: OfferState;
  };
}

export interface Utterance {
  hostId: HostId;
  text: string;
  estimatedDurationSec?: number;
}

export interface TurnPolicy {
  maxConsecutiveTurns: number;
  maxWordsPerUtterance: number;
  minUtterancesPerSegment: number;
  maxUtterancesPerSegment: number;
}

// ============================================================
// PRODOTTO & OFFERTA
// ============================================================

export interface ProductDiscount {
  code: string;
  percent: number;
  description: string;
}

export interface ProductMedia {
  type: 'image' | 'video';
  url: string;
  alt: string;
}

export interface ProductVariant {
  name: string;
  value: string;
}

export interface ProductInfo {
  name: string;
  tagline: string;
  description: string;
  features: string[];
  price: number;
  currency: string;
  priceModel: 'one-time' | 'subscription' | 'rental';
  priceLabel: string;
  discounts: ProductDiscount[];
  guarantees: string[];
  hardLimits: {
    minPrice: number;
    maxDiscountPercent: number;
    forbiddenClaims: string[];
  };
  keywords: string[];
  media: ProductMedia[];
  variants: ProductVariant[];
  ctaUrl: string;
  ctaText: string;
  companyName: string;
  companyUrl: string;
}

export interface OfferState {
  isActive: boolean;
  expiresAt: number | null;
  remainingSlots: number | null;
  ctaUrl: string;
  ctaText: string;
}

// ============================================================
// LLM CONTEXT
// ============================================================

export interface LlmContext {
  hosts: HostProfile[];
  product: ProductInfo;
  showState: ShowState;
  offerState: OfferState;
  turnPolicy: TurnPolicy;
  pastQuestions: QuestionCandidate[];
}
