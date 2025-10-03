export type Sender = 'user' | 'aura';

export interface Message {
  id: string;
  text: string;
  sender: Sender;
  imageUrl?: string; // Can be a base64 data URL
  audioUrl?: string; // Can be a Blob URL for audio playback
}

export interface Memory {
    id: string;
    content: string;
}