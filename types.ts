
export interface BrandOffering {
  name: string;
  description: string;
  visualFocus: string; 
  targetAudience: string;
}

export interface ImageInput {
  mimeType: string;
  data: string;
}

export interface BrandProfile {
  name: string;
  tagline: string;
  description: string;
  colors: string[];
  vibe: string;
  targetAudience: string;
  searchContext: string;
  sources?: { title: string; uri: string }[];
  offerings: BrandOffering[];
  visualStyleFromWebsite?: string;
  marketingCopy?: string[];
  inputMethod?: 'url' | 'topic';
}

export interface GeneratedAsset {
  type: 'image' | 'video' | 'text';
  url?: string;
  content?: string;
  promptUsed: string; // Note: Cleared on logout for privacy
  status: 'pending' | 'generating' | 'completed' | 'failed';
}

export interface PromoPackage {
  poster: GeneratedAsset;
  flyer: GeneratedAsset;
  video: GeneratedAsset;
  flyerCopy: GeneratedAsset;
}

export interface CopyVariation {
  headline: string;
  body: string;
  cta: string;
}

export interface PosterVariation {
  url: string;
  slogan?: string;
}

export interface Variations {
  poster: PosterVariation[];
  flyer: PosterVariation[];
  copy: CopyVariation[];
  video: string[];
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  brandProfile: BrandProfile;
  selectedOffering?: BrandOffering;
  assets: PromoPackage;
  variations?: Variations;
}

export type Theme = 'light' | 'dark';

export type AppState = 'idle' | 'analyzing' | 'selecting_strategy' | 'generating' | 'complete' | 'error';
