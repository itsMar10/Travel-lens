
import { GoogleGenAI, Type, Modality } from "@google/genai";

const getAI = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it to your .env.local file.');
  }
  return new GoogleGenAI({ apiKey });
};

/**
 * Enhanced Location analysis function using gemini-3-flash-preview.
 * Leverages formal Google Search grounding to identify landmarks via visual cues.
 */
export async function analyzeImage(
  base64Image: string,
  locationHint?: { lat: number; lng: number } | null,
  options?: { timeTravelEnabled?: boolean; language?: 'en' | 'es' }
) {
  console.log('Time Travel:', options?.timeTravelEnabled, 'Language:', options?.language);
  const ai = getAI();

  const locationContext = locationHint
    ? `User coordinates: Lat ${locationHint.lat}, Lng ${locationHint.lng}.`
    : `Coordinates missing. Use visual cues only.`;

  const timeTravelPrefix = options?.timeTravelEnabled
    ? `**TIME TRAVEL MODE ACTIVE**
Focus on this location's PAST. What did this spot look like 50-100 years ago?
Make the 'past' field 4-5 sentences with specific dates and historical events.

`
    : '';

  const languageSuffix = `\n\nLANGUAGE: Output ALL text in ${options?.language === 'es' ? 'Spanish' : 'English'}.`;

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [
        {
          parts: [
            { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
            {
              text: `${timeTravelPrefix}Act as a 'Local Insider' and Sherlock-style detective.

              ${locationContext}

              INSTRUCTIONS:
              1. Use the Google Search tool to find the exact location of the landmark shown.
              2. Scan for visible text signs, especially secondary ones (e.g., if you see "Terumo" and a sign starting with "M" like "Metagenics", search for them together).
              3. Trust the Search Result over your internal training data. Reject hallucinations if the biome doesn't match the search result.
              4. **SAFE SOURCE SOURCING FOR TIME TRAVEL**:
                 - When finding 'referenceImageUrls' for the past, you MUST strictly prioritize Public Domain sources.
                 - Use the Google Search tool to find images specifically on site:wikimedia.org, site:loc.gov (Library of Congress), or site:flickr.com (Commons).
                 - Only return direct URLs that end in .jpg, .jpeg, or .png. Do NOT return HTML page links or redirectors.
              5. Once verified, return a witty 'Insider Recap' with hidden history and local secrets.

              Return a JSON object with:
              - 'name': Official name of the landmark.
              - 'location': City, State, and neighborhood.
              - 'past': 2 sentences on scandalous or surprising history.
              - 'present': 2 sentences on the current vibe.
              - 'future': 1 sentence on the rumor mill.
              - 'funFact': A quirky hidden secret.
              - 'narrationScript': A 30s witty local insider tour script.
              - 'referenceImageUrls': Array of 2-3 historical Public Domain DIRECT image URLs (ending in .jpg, .jpeg, or .png).
              - 'googleImagesUrl': Google Images search link for this specific place.
              - 'restaurants': Array of 3 top-rated nearby restaurants {name, description, searchQuery}.
              - 'hotels': Array of 2 nearby hotels {name, description, searchQuery}.
              - 'nearbyAttractions': Array of 2 hidden gems {name, description}.
              - 'miniItinerary': A 2-3 sentence 'Perfect Afternoon' plan.
              - 'ticketSearchQuery': Search term for tickets/visits.

              Personality: Witty, slightly cynical, local insider.${languageSuffix}`
            }
          ]
        }
      ],
      config: {
        // tools: [{ googleSearch: {} }], // TEMPORARILY DISABLED
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            location: { type: Type.STRING },
            past: { type: Type.STRING },
            present: { type: Type.STRING },
            future: { type: Type.STRING },
            funFact: { type: Type.STRING },
            narrationScript: { type: Type.STRING },
            referenceImageUrls: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            googleImagesUrl: { type: Type.STRING },
            restaurants: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  searchQuery: { type: Type.STRING }
                },
                required: ['name', 'description', 'searchQuery']
              }
            },
            hotels: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  searchQuery: { type: Type.STRING }
                },
                required: ['name', 'description', 'searchQuery']
              }
            },
            nearbyAttractions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING }
                },
                required: ['name', 'description']
              }
            },
            miniItinerary: { type: Type.STRING },
            ticketSearchQuery: { type: Type.STRING }
          },
          required: [
            'name', 'location', 'past', 'present', 'future', 'funFact',
            'narrationScript', 'referenceImageUrls', 'googleImagesUrl',
            'restaurants', 'hotels', 'nearbyAttractions', 'miniItinerary', 'ticketSearchQuery'
          ]
        }
      }
    });
  } catch (err) {
    if (err instanceof TypeError && err.message.includes('fetch')) {
      throw new Error('Network error: Unable to reach Gemini API. Check your internet connection.');
    }
    throw err;
  }

  const text = response.text;
  if (!text) {
    throw new Error('Empty response from Gemini API. Please try again.');
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Invalid response format from Gemini API. Please try again.');
  }

  const sources: { title: string; uri: string }[] = [];
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (chunks) {
    for (const chunk of chunks) {
      const web = chunk.web;
      if (web?.uri && web?.title) {
        sources.push({ title: web.title, uri: web.uri });
      }
    }
  }

  return { ...data, sources };
}

/**
 * Search for a landmark by name without an image.
 * Uses the same JSON schema as analyzeImage but sets referenceImageUrls to empty array.
 */
export async function searchLandmark(
  landmarkName: string,
  options?: { timeTravelEnabled?: boolean; language?: 'en' | 'es' }
) {
  const ai = getAI();

  const timeTravelPrefix = options?.timeTravelEnabled
    ? `**TIME TRAVEL MODE ACTIVE**
Focus on this location's PAST. What did this spot look like 50-100 years ago?
Make the 'past' field 4-5 sentences with specific dates and historical events.

`
    : '';

  const languageSuffix = `\n\nLANGUAGE: Output ALL text in ${options?.language === 'es' ? 'Spanish' : 'English'}.`;

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [
        {
          parts: [
            {
              text: `${timeTravelPrefix}Act as a 'Local Insider' and Sherlock-style detective.

              The user wants to learn about: "${landmarkName}"

              INSTRUCTIONS:
              1. Identify the landmark and provide detailed information about it.
              2. Trust your knowledge but be accurate. Reject hallucinations.
              3. Return a witty 'Insider Recap' with hidden history and local secrets.

              Return a JSON object with:
              - 'name': Official name of the landmark.
              - 'location': City, State, and neighborhood.
              - 'past': 2 sentences on scandalous or surprising history.
              - 'present': 2 sentences on the current vibe.
              - 'future': 1 sentence on the rumor mill.
              - 'funFact': A quirky hidden secret.
              - 'narrationScript': A 30s witty local insider tour script.
              - 'referenceImageUrls': Always return an empty array [].
              - 'googleImagesUrl': Google Images search link for this specific place.
              - 'restaurants': Array of 3 top-rated nearby restaurants {name, description, searchQuery}.
              - 'hotels': Array of 2 nearby hotels {name, description, searchQuery}.
              - 'nearbyAttractions': Array of 2 hidden gems {name, description}.
              - 'miniItinerary': A 2-3 sentence 'Perfect Afternoon' plan.
              - 'ticketSearchQuery': Search term for tickets/visits.

              Personality: Witty, slightly cynical, local insider.${languageSuffix}`
            }
          ]
        }
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            location: { type: Type.STRING },
            past: { type: Type.STRING },
            present: { type: Type.STRING },
            future: { type: Type.STRING },
            funFact: { type: Type.STRING },
            narrationScript: { type: Type.STRING },
            referenceImageUrls: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            googleImagesUrl: { type: Type.STRING },
            restaurants: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  searchQuery: { type: Type.STRING }
                },
                required: ['name', 'description', 'searchQuery']
              }
            },
            hotels: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  searchQuery: { type: Type.STRING }
                },
                required: ['name', 'description', 'searchQuery']
              }
            },
            nearbyAttractions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING }
                },
                required: ['name', 'description']
              }
            },
            miniItinerary: { type: Type.STRING },
            ticketSearchQuery: { type: Type.STRING }
          },
          required: [
            'name', 'location', 'past', 'present', 'future', 'funFact',
            'narrationScript', 'referenceImageUrls', 'googleImagesUrl',
            'restaurants', 'hotels', 'nearbyAttractions', 'miniItinerary', 'ticketSearchQuery'
          ]
        }
      }
    });
  } catch (err) {
    if (err instanceof TypeError && err.message.includes('fetch')) {
      throw new Error('Network error: Unable to reach Gemini API. Check your internet connection.');
    }
    throw err;
  }

  const text = response.text;
  if (!text) {
    throw new Error('Empty response from Gemini API. Please try again.');
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Invalid response format from Gemini API. Please try again.');
  }

  return { ...data, sources: [] };
}

/**
 * Generates audio narration.
 */
export async function generateNarration(script: string): Promise<string | undefined> {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: script }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
}

export function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  if (!data.buffer || data.byteLength === 0) {
    throw new Error('Audio data is empty or missing.');
  }
  if (data.byteLength % 2 !== 0) {
    throw new Error('Audio data has invalid byte length for 16-bit samples.');
  }

  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
