

export interface ReferenceImage {
  id: string;
  data: string; // Base64
  mimeType: string;
  isFaceLocked: boolean;
}

export type AspectRatio = '1:1' | '3:4' | '4:3' | '9:16' | '16:9';

export interface GenerationConfig {
  prompt: string;
  faceStyle: string;
  hairStyle: string;
  expression: string;
  aspectRatio: AspectRatio;
}

export interface GeneratedResult {
  imageUrl: string;
  prompt: string;
  timestamp: number;
  model: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export enum AppTab {
  GENERATE = 'generate',
  MAGIC = 'magic',
  ANALYZE = 'analyze',
  CHAT = 'chat',
  HISTORY = 'history'
}

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning';
}