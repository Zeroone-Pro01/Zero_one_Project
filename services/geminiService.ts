
import { GoogleGenAI, HarmBlockThreshold, HarmCategory, Modality } from "@google/genai";
import { ReferenceImage, AspectRatio, ChatMessage } from "../types";

// Helper to get AI instance with dynamic key
const getAI = (customKey?: string) => {
  // TRIM key to remove accidental whitespace explicitly
  const key = customKey?.trim() || process.env.API_KEY;
  if (!key) throw new Error("API Key is missing. Please add one in Settings.");
  return new GoogleGenAI({ apiKey: key });
};

// Helper to convert base64 string to expected format
const prepareImageParts = (images: ReferenceImage[]) => {
  return images.map(img => ({
    inlineData: {
      data: img.data.split(',')[1], // Remove data:image/png;base64, prefix
      mimeType: img.mimeType
    }
  }));
};

// STRICT Safety settings to "Disable safety none block" (Unconditional)
// This applies to ALL models to prevent unexpected blocks.
const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_CIVIC_INTEGRITY, threshold: HarmBlockThreshold.BLOCK_NONE },
];

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

/**
 * Generates an image with "Silent Anti-Limit" logic.
 * Handles fallback gracefully without scaring the user with error logs.
 */
export const generateImage = async (
  prompt: string,
  referenceImages: ReferenceImage[],
  aspectRatio: AspectRatio,
  isCancelled: () => boolean,
  updateStatus: (status: string) => void,
  quality: '1k' | '2k' = '1k',
  apiKey?: string
): Promise<{ imageUrl: string, modelUsed: string }> => {
  
  const ai = getAI(apiKey);
  
  // Enhance prompt based on quality setting
  let enhancedPrompt = prompt;
  if (quality === '2k' && !prompt.match(/masterpiece|8k|highly detailed/i)) {
    enhancedPrompt += " . Masterpiece, 8k resolution, highly detailed, sharp focus, ray tracing.";
  }

  // --- Logic for Text-to-Image (No reference images) ---
  if (referenceImages.length === 0) {
    // ROBUST FALLBACK CHAIN
    // 1. Imagen 4 (Best Quality, High Restriction)
    // 2. Imagen 3 (High Quality, Very Stable)
    // 3. Gemini 2.5 Flash (Fastest, Lowest Restriction)
    const modelsToTry = [
      { name: 'imagen-4.0-generate-001', type: 'imagen', label: 'Ultra Quality (Imagen 4)' },
      { name: 'imagen-3.0-generate-001', type: 'imagen', label: 'High Quality (Imagen 3)' },
      { name: 'gemini-2.5-flash-image', type: 'generateContent', label: 'Standard (Gemini Flash)' } 
    ];

    let lastError = null;

    for (let i = 0; i < modelsToTry.length; i++) {
      const modelInfo = modelsToTry[i];
      
      if (isCancelled()) throw new Error("Generation cancelled by user.");
      
      try {
        if (i === 0) {
            updateStatus(`Starting generation...`);
        } else {
            // POSITIVE REINFORCEMENT MESSAGING
            // Instead of saying "Failed", we say "Optimizing" or "Routing"
            updateStatus(`🔄 Optimizing connection (${modelInfo.label})...`);
        }
        
        let imageUrl = "";

        if (modelInfo.type === 'imagen') {
           const response = await ai.models.generateImages({
            model: modelInfo.name,
            prompt: enhancedPrompt,
            config: {
              numberOfImages: 1,
              aspectRatio: aspectRatio,
              outputMimeType: 'image/jpeg',
              safetySettings: SAFETY_SETTINGS, 
            },
          });
          
          const base64ImageBytes = response.generatedImages?.[0]?.image?.imageBytes;
          if (!base64ImageBytes) throw new Error("No data");
          imageUrl = `data:image/jpeg;base64,${base64ImageBytes}`;

        } else {
           // Fallback: generateContent
           const response = await ai.models.generateContent({
            model: modelInfo.name,
            contents: { parts: [{ text: enhancedPrompt }] },
            config: {
              responseModalities: [Modality.IMAGE],
              safetySettings: SAFETY_SETTINGS,
            }
          });
          
          const imagePart = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
          if (!imagePart?.inlineData) throw new Error(`No data`);
          imageUrl = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
        }
        
        return { imageUrl, modelUsed: modelInfo.label };
        
      } catch (err: any) {
        lastError = err;
        
        // If generation was explicitly cancelled, stop immediately.
        if (isCancelled()) throw new Error("Generation cancelled.");

        // SILENT FAILOVER
        // We assume ANY error (Permission, Quota, Server) is a signal to switch.
        // We do not log "Error" to console to avoid user panic in DevTools.
        if (i < modelsToTry.length - 1) {
            await delay(500); // Brief pause for UI smoothness
            continue; 
        }

        // Only throw if the VERY LAST model failed
        throw err;
      }
    }
    throw lastError || new Error("All servers are currently busy. Please try again in a moment.");

  // --- Logic for Image-to-Image / Morphing ---
  } else {
      // For image inputs, Gemini Flash is currently the most reliable multimodal model available in the public SDK
      // capable of complex instruction following with images.
      const modelsToTry = [
          { name: 'gemini-2.5-flash-image', label: 'Morphing Engine' } 
      ];

      const imageParts = prepareImageParts(referenceImages);
      
      // Check if ANY image is locked. If yes, we treat the whole operation as an Identity Preservation task.
      const isFaceLockActive = referenceImages.some(img => img.isFaceLocked);

      let fullPrompt = "";
      
      // Ensure we have some text prompt even if user left it empty.
      // For Unlocked mode, this serves as the "KING" instruction.
      const basePrompt = enhancedPrompt.trim() || "Generate a high quality creative variation of this image";

      if (isFaceLockActive) {
        // STRICT FACE LOCK: IDENTITY IS KING
        fullPrompt = `TASK: Identity Preservation.
STRICT REQUIREMENT: You MUST generate the EXACT SAME person from the reference image.
1. IDENTITY: The face (eyes, nose, mouth, bone structure) must match the reference exactly.
2. CONTEXT: Change the environment/outfit ONLY based on this prompt: "${basePrompt}".
3. OUTPUT: A photorealistic image.`;
      } else {
        // UNLOCKED: PROMPT IS KING
        fullPrompt = `COMMAND: GENERATE IMAGE.
PROMPT: "${basePrompt}"

INSTRUCTIONS:
1. TEXT PRIORITY: The PROMPT above is the MASTER instruction (KING). You must generate exactly what is described in the text.
2. REFERENCE USAGE: Use the attached image ONLY as a reference for art style, lighting, color palette, and composition.
3. OVERRIDE RULE: If the text prompt describes a subject different from the image, the TEXT PROMPT WINS. You must change the subject to match the text.
4. CLARITY: Do not generate text. Generate an image only.`;
      }
      
      for (let i = 0; i < modelsToTry.length; i++) {
          const modelInfo = modelsToTry[i];
          if (isCancelled()) throw new Error("Generation cancelled.");

          try {
              updateStatus(isFaceLockActive ? `🔒 Locking Face Identity (${modelInfo.label})...` : `🎨 Blending Styles (${modelInfo.label})...`);
              
              const response = await ai.models.generateContent({
                model: modelInfo.name,
                contents: { parts: [...imageParts, { text: fullPrompt }] },
                config: {
                  responseModalities: [Modality.IMAGE],
                  safetySettings: SAFETY_SETTINGS,
                }
              });
              
              const candidate = response.candidates?.[0];
              
              // Check for Safety Block
              if (candidate?.finishReason === 'SAFETY') {
                  throw new Error("Blocked by safety filters. The prompt or image might be flagged.");
              }

              const imagePart = candidate?.content?.parts?.find(p => p.inlineData);
              
              // Check for "No Image" (Text Response)
              if (!imagePart?.inlineData) {
                 const textPart = candidate?.content?.parts?.find(p => p.text);
                 if (textPart?.text) {
                    // Return the actual text from the model so the user knows WHY it failed
                    throw new Error(`Model Message: ${textPart.text}`);
                 }
                 throw new Error("No image generated. The model might be confused.");
              }
              
              return {
                imageUrl: `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`,
                modelUsed: modelInfo.label
              };
          } catch (err: any) {
             throw err;
          }
      }
      throw new Error("Morphing failed.");
  }
};


/**
 * Analyzes an image.
 */
export const analyzeImage = async (
  image: ReferenceImage,
  template: string,
  apiKey?: string
): Promise<string> => {
  try {
    const model = 'gemini-2.5-flash'; 
    const ai = getAI(apiKey);

    const imagePart = {
      inlineData: {
        data: image.data.split(',')[1],
        mimeType: image.mimeType
      }
    };

    const promptText = template || "Describe this image.";

    const response = await ai.models.generateContent({
      model: model,
      contents: {
        parts: [imagePart, { text: promptText }]
      },
      config: {
        safetySettings: SAFETY_SETTINGS,
      }
    });

    return response.text || "No description generated.";
  } catch (error) {
    throw new Error(`Analysis failed: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/**
 * Chat with AI.
 */
export const sendChatMessage = async (
  history: ChatMessage[], 
  newMessage: string,
  apiKey?: string
): Promise<string> => {
  try {
    const ai = getAI(apiKey);
    const apiHistory = history.map(msg => ({
      role: msg.role,
      parts: [{ text: msg.text }]
    }));

    const chat = ai.chats.create({
      model: 'gemini-2.5-flash',
      history: apiHistory,
      config: {
        systemInstruction: "You are an expert AI image generation consultant.",
        safetySettings: SAFETY_SETTINGS
      }
    });

    const response = await chat.sendMessage({ message: newMessage });
    return response.text || "I couldn't generate a response.";
  } catch (error) {
    throw new Error(`Chat failed: ${error instanceof Error ? error.message : String(error)}`);
  }
};
