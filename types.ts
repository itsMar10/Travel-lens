
export interface Restaurant {
  name: string;
  description: string;
  searchQuery: string;
}

export interface Hotel {
  name: string;
  description: string;
  searchQuery: string;
}

export interface Attraction {
  name: string;
  description: string;
}

export interface LandmarkRecap {
  name: string;
  location: string;
  past: string;
  present: string;
  future: string;
  funFact: string;
  narrationScript: string;
  referenceImageUrls: string[];
  googleImagesUrl: string;
  restaurants: Restaurant[];
  hotels: Hotel[];
  nearbyAttractions: Attraction[];
  miniItinerary: string;
  ticketSearchQuery: string;
}

export interface LandmarkInfo extends LandmarkRecap {
  sources: Array<{ title: string; uri: string }>;
  audioData?: string;
  imageUrl: string;
}

export enum AppState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  RESULT = 'RESULT',
  ERROR = 'ERROR'
}
