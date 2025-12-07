
import { GoogleGenAI, Type } from "@google/genai";
import { BrandProfile, BrandOffering, ImageInput } from "./types";

// Helper to get the AI client. 
const getAiClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export interface PosterAdvancedConfig {
    textPosition?: string;
    textStyle?: string;
    imageFilter?: string;
}

// Helper to clean and parse the response (Hoisted function to avoid ReferenceError)
function parseBrandResponse(response: any): BrandProfile {
    let text = response.text || "{}";
    // Robust cleaning: remove markdown code blocks (case insensitive) and trim
    text = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    
    let profile: BrandProfile;
    try {
      // Find the first '{' and last '}' to handle potential preamble text
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1) {
          text = text.substring(firstBrace, lastBrace + 1);
      }
      profile = JSON.parse(text);
    } catch (e) {
      console.warn("Failed to parse JSON, returning safe default", text);
      // Return a safe default profile instead of throwing, allowing the user to edit manually
      profile = {
          name: "Detected Brand (Manual Edit Required)",
          tagline: "Tagline not detected",
          description: "We extracted the following raw content but could not format it automatically: " + text.substring(0, 300) + "...",
          colors: ["#333333", "#ffffff"],
          vibe: "Professional",
          targetAudience: "General Audience",
          marketingCopy: [],
          offerings: [],
          visualStyleFromWebsite: "Clean and professional",
          inputMethod: 'url',
          searchContext: ""
      };
    }
  
    // Extract Search Grounding Data if available
    let searchContext = "";
    let sources: { title: string, uri: string }[] = [];

    if (response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
       // @ts-ignore
      searchContext = response.candidates[0].groundingMetadata.groundingChunks
        .map((c: any) => c.web?.uri ? `Source: ${c.web.title} (${c.web.uri})` : '')
        .filter(Boolean)
        .join('\n');

       // @ts-ignore
      sources = response.candidates[0].groundingMetadata.groundingChunks
        .map((c: any) => c.web ? { title: c.web.title, uri: c.web.uri } : null)
        .filter((s: any) => s !== null);
    }

    if (searchContext) {
        profile.searchContext = searchContext;
        profile.sources = sources;
    } else if (!profile.searchContext) {
        profile.searchContext = "";
    }
    
    return profile;
}

export const analyzeBrandFromUrl = async (url: string): Promise<BrandProfile> => {
  const ai = getAiClient();
  // Using Flash with googleSearch for fast, grounded analysis
  const model = 'gemini-2.5-flash'; 

  const prompt = `
    Analyze the website content at this URL: ${url}.
    Act as a professional brand strategist and web crawler.
    
    Extract the following strictly from the website content:
    1. Brand Name
    2. Tagline (if any)
    3. Detailed Brand Description (what they do, mission)
    4. Key Brand Colors (hex codes or names inferred from description/visuals)
    5. Overall "Vibe" (e.g., minimalist, playful, corporate, luxury)
    6. Target Audience
    7. ACTUAL marketing copy phrases found on the site (headlines, USPs). Capture specific wording used on the page.
    8. A list of specific "Offerings" (Products, Services, or distinct Pages found in navigation).
       For each offering, determine the "Visual Focus" (describe the actual images used on the page for this section).

    Output JSON format ONLY. Do not use Markdown code blocks.
    {
      "name": "string",
      "tagline": "string",
      "description": "string",
      "colors": ["string"],
      "vibe": "string",
      "targetAudience": "string",
      "marketingCopy": ["string", "string"],
      "visualStyleFromWebsite": "string (Detailed description of the photography/imagery style actually used on the website)",
      "offerings": [
        {
          "name": "string (e.g., 'About Us', 'Product X', 'Services')",
          "description": "string",
          "visualFocus": "string (Description of images found on this page)",
          "targetAudience": "string"
        }
      ]
    }
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        // responseMimeType removed to avoid conflict with tools
      }
    });
    const profile = parseBrandResponse(response);
    profile.inputMethod = 'url';
    return profile;
  } catch (e) {
    console.error("Analysis failed", e);
    // Fallback if search fails (e.g., rate limit) - Try basic generation without search
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Analyze this brand based on the URL string itself: ${url}. Infer reasonable values. ${prompt}`,
        config: { responseMimeType: "application/json" }
    });
    const profile = parseBrandResponse(response);
    profile.inputMethod = 'url';
    return profile;
  }
};

export const analyzeBrandFromTopic = async (topic: string): Promise<BrandProfile> => {
    const ai = getAiClient();
    const model = 'gemini-2.5-flash'; // Flash is sufficient for creative expansion

    const prompt = `
      You are a creative brand director. Create a complete brand profile for a business described as: "${topic}".
      
      Invent specific details to make it feel real:
      1. A catchy Brand Name
      2. A memorable Tagline
      3. A rich Description
      4. A cohesive Color Palette
      5. A distinct Vibe
      6. A clear Target Audience
      7. Punchy marketing copy phrases.
      8. 3-4 Specific "Offerings" or products this business would likely sell.
  
      Output JSON format:
      {
        "name": "string",
        "tagline": "string",
        "description": "string",
        "colors": ["string"],
        "vibe": "string",
        "targetAudience": "string",
        "marketingCopy": ["string"],
        "visualStyleFromWebsite": "string (invent a photography style)",
        "offerings": [
          { "name": "string", "description": "string", "visualFocus": "string", "targetAudience": "string" }
        ]
      }
    `;
  
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
  
    const profile = parseBrandResponse(response);
    profile.inputMethod = 'topic';
    return profile;
};

export const analyzeImageForBrand = async (image: ImageInput): Promise<BrandProfile> => {
    const ai = getAiClient();
    // Use Pro Vision for deep visual analysis
    const model = 'gemini-3-pro-preview'; 

    const prompt = `
        Analyze this uploaded image. It is a reference for a brand's visual identity.
        Extract a Brand Profile based *solely* on the visual cues in this image.
        
        Infer:
        - A Vibe/Mood
        - Key Colors present
        - A descriptive Name (invent one if no text is visible)
        - What kind of products/services this visual implies.
        
        Output JSON matching the standard BrandProfile structure.
    `;

    try {
        const response = await ai.models.generateContent({
            model,
            contents: {
                parts: [
                    { inlineData: { mimeType: image.mimeType, data: image.data } },
                    { text: prompt }
                ]
            },
            config: { responseMimeType: "application/json" }
        });
        const profile = parseBrandResponse(response);
        profile.inputMethod = 'topic'; // Treated as topic/manual
        return profile;
    } catch (e) {
        // Fallback to Flash if Pro fails
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: {
                parts: [
                    { inlineData: { mimeType: image.mimeType, data: image.data } },
                    { text: prompt }
                ]
            },
            config: { responseMimeType: "application/json" }
        });
        const profile = parseBrandResponse(response);
        profile.inputMethod = 'topic';
        return profile;
    }
};

export const generatePosterImage = async (
  brand: BrandProfile, 
  style: string, 
  instruction?: string,
  refImage?: ImageInput,
  logo?: ImageInput,
  size: '1K' | '2K' | '4K' = '1K',
  logoPosition: string = 'Auto',
  offering?: BrandOffering,
  fastMode: boolean = false,
  customSlogan?: string,
  palette: string = 'Brand Colors',
  typography: string = 'Modern Sans',
  negativePrompt?: string,
  advancedConfig?: PosterAdvancedConfig,
  secondaryLogo?: ImageInput,
  ownerImage?: ImageInput,
  consultantImages?: ImageInput[],
  aspectRatio: '1:1' | '16:9' | '9:16' = '1:1',
  culturalContext?: string
): Promise<{ url: string, prompt: string }> => {
  const ai = getAiClient();
  
  // Model Selection: Use Flash Image for fast mode (variations) or Pro Image for high quality
  const model = fastMode ? 'gemini-2.5-flash-image' : 'gemini-3-pro-image-preview';
  
  // Context Building from Website Analysis
  const websiteVisuals = brand.visualStyleFromWebsite 
    ? `WEBSITE VISUAL IDENTITY: The brand currently uses ${brand.visualStyleFromWebsite}. Use this as a foundation.` 
    : '';

  const offeringContext = offering 
    ? `FOCUS PRODUCT/SERVICE: ${offering.name}. ${offering.description}. VISUAL FOCUS FROM PAGE: ${offering.visualFocus}.`
    : `FOCUS: General Brand Awareness.`;

  const sloganDirective = customSlogan 
    ? `TEXT OVERLAY: You MUST include the text "${customSlogan}" clearly in the image.` 
    : `TEXT OVERLAY: Include the tagline "${brand.tagline}" or a relevant short headline derived from their marketing copy.`;

  const cultureDirective = culturalContext
    ? `CULTURAL CONTEXT: Infuse the visual style with elements relevant to ${culturalContext}. Use local landmarks, clothing styles, or cultural motifs typical of this region.`
    : '';

  // Advanced Configuration Directives
  let advancedDirectives = "";
  if (advancedConfig) {
      if (advancedConfig.textPosition) advancedDirectives += ` TEXT POSITIONING: Place the text in the ${advancedConfig.textPosition} of the layout.`;
      if (advancedConfig.textStyle) advancedDirectives += ` TEXT STYLE: Render text with a ${advancedConfig.textStyle} effect/style.`;
      if (advancedConfig.imageFilter) advancedDirectives += ` IMAGE FILTER: Apply a ${advancedConfig.imageFilter} filter/look to the photography.`;
  }

  // Constructing the Prompt
  let prompt = `
    Create a high-quality, professional advertising poster for a brand named "${brand.name}".
    
    BRAND CONTEXT: ${brand.description}. Vibe: ${brand.vibe}.
    ${websiteVisuals}
    ${offeringContext}
    
    CREATIVE DIRECTION:
    - BLEND: Combine the existing website's visual style with new, innovative creative ideas. Do not just copy the website; evolve it.
    - STYLE: ${style}
    - PALETTE: ${palette} (Ensure these colors are dominant)
    - TYPOGRAPHY: ${typography}
    - INDIAN CONTEXT: Ensure visuals, models, and setting are culturally relevant to an Indian audience if applicable.
    ${cultureDirective}
    
    ${sloganDirective}
    ${advancedDirectives}
    
    INSTRUCTIONS: ${instruction || "Create a stunning, commercially viable composition that feels fresh but on-brand."}
    
    REQUIREMENTS:
    - Professional lighting and composition.
    - Clear visual hierarchy.
    - High resolution detail.
  `;

  if (negativePrompt) {
      prompt += `\nNEGATIVE PROMPT (Do NOT include): ${negativePrompt}`;
  }
  
  const parts: any[] = [];
  
  // Handle Images
  if (logo) {
      parts.push({ inlineData: { mimeType: logo.mimeType, data: logo.data } });
      prompt += `\nLOGO INTEGRATION: A primary brand logo image has been provided. You MUST include this logo in the final image. Position it in the ${logoPosition}. Ensure it is distinct, legible, and overlaid professionally on the background without clashing with other elements.`;
  }

  if (secondaryLogo) {
      parts.push({ inlineData: { mimeType: secondaryLogo.mimeType, data: secondaryLogo.data } });
      prompt += `\nSECONDARY LOGO INTEGRATION: A secondary logo has also been provided. Include this logo as well, perhaps smaller or in an opposing corner to the primary logo, balancing the composition.`;
  }

  if (ownerImage) {
      parts.push({ inlineData: { mimeType: ownerImage.mimeType, data: ownerImage.data } });
      prompt += `\nOWNER/LEADER PORTRAIT: Include the provided headshot of the owner/doctor/leader. Frame them professionally as the face of the brand.`;
  }

  if (consultantImages && consultantImages.length > 0) {
      consultantImages.forEach((img, index) => {
          parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
      });
      prompt += `\nTEAM/CONSULTANTS: ${consultantImages.length} additional team member headshots are provided. Include them in a clear 'Meet the Team' or 'Our Specialists' section within the poster layout. Arrange them evenly.`;
  }
  
  if (refImage) {
      parts.push({ inlineData: { mimeType: refImage.mimeType, data: refImage.data } });
      prompt += `\nREFERENCE IMAGE: Use the provided reference image as the main subject or visual inspiration, adapting it to the requested style.`;
  }

  // Push the full prompt text last to ensure all append operations are included
  parts.push({ text: prompt });
  
  try {
      // NOTE: aspectRatio is the only config widely supported across these models in the SDK for now
      const response = await ai.models.generateContent({
        model: model,
        contents: { parts: parts },
        config: {
           imageConfig: { aspectRatio: aspectRatio } 
        }
      });

      // Extract Image
      let imageUrl = '';
      if (response.candidates?.[0]?.content?.parts) {
          for (const part of response.candidates[0].content.parts) {
              if (part.inlineData) {
                  imageUrl = `data:image/png;base64,${part.inlineData.data}`;
                  break;
              }
          }
      }

      if (!imageUrl) throw new Error("No image data in response");
      return { url: imageUrl, prompt: prompt };

  } catch (e: any) {
      console.warn("Poster generation failed with primary model", e.message);
      
      // FALLBACK LOGIC
      const isFastMode = model === 'gemini-2.5-flash-image';
      
      if (!isFastMode) {
          console.log("Falling back to gemini-2.5-flash-image...");
          try {
              const fallbackResponse = await ai.models.generateContent({
                model: 'gemini-2.5-flash-image',
                contents: { parts: parts }
                // Note: Removed imageConfig to ensure compatibility with flash image if needed
              });
              let imageUrl = '';
              if (fallbackResponse.candidates?.[0]?.content?.parts) {
                for (const part of fallbackResponse.candidates[0].content.parts) {
                    if (part.inlineData) {
                        imageUrl = `data:image/png;base64,${part.inlineData.data}`;
                        break;
                    }
                }
            }
            if (!imageUrl) throw new Error("No image data in fallback response");
            return { url: imageUrl, prompt: prompt };
          } catch (fallbackError) {
              console.error("Fallback poster generation also failed", fallbackError);
              throw new Error("Poster generation failed");
          }
      }
      
      throw e;
  }
};

export const generateFlyerImage = async (
  brand: BrandProfile, 
  style: string, 
  instruction?: string, 
  refImage?: ImageInput, 
  logo?: ImageInput, 
  logoPosition: string = 'Auto', 
  offering?: BrandOffering, 
  secondaryLogo?: ImageInput, 
  fastMode: boolean = false, 
  ownerImage?: ImageInput, 
  consultantImages?: ImageInput[],
  aspectRatio: '3:4' | '9:16' | '1:1' = '3:4',
  culturalContext?: string
): Promise<{ url: string, prompt: string }> => {
  const ai = getAiClient();
  const model = fastMode ? 'gemini-2.5-flash-image' : 'gemini-3-pro-image-preview';
  
  const offeringContext = offering 
    ? `FOCUS PRODUCT: ${offering.name}. ${offering.description}.`
    : `General Brand Promotion`;

  const cultureDirective = culturalContext
    ? `CULTURAL CONTEXT: ${culturalContext}. Integrate local aesthetics.`
    : '';

  let prompt = `
    Create a professional PROMOTIONAL FLYER design for "${brand.name}".
    
    FORMAT: Vertical (${aspectRatio} aspect ratio). 
    CONTEXT: ${brand.description}. Vibe: ${brand.vibe}.
    ${offeringContext}
    
    DESIGN DIRECTION:
    - LAYOUT: A structured flyer layout suitable for printing or digital distribution.
    - VISUALS: Engaging top visual or background.
    - STYLE: ${style}
    - TYPOGRAPHY: Include placeholder text blocks for details, but ensure the HEADLINE is legible.
    ${cultureDirective}
    
    INSTRUCTIONS: ${instruction || "Design an eye-catching event or product flyer."}
  `;
  
  const parts: any[] = [];
  
  if (logo) {
      parts.push({ inlineData: { mimeType: logo.mimeType, data: logo.data } });
      prompt += `\nLOGO INTEGRATION: A primary brand logo image has been provided. You MUST include this logo in the final image. Position it in the ${logoPosition}. Ensure it is distinct, legible, and overlaid professionally on the background without clashing with other elements.`;
  }

  if (secondaryLogo) {
      parts.push({ inlineData: { mimeType: secondaryLogo.mimeType, data: secondaryLogo.data } });
      prompt += `\nSECONDARY LOGO INTEGRATION: A secondary logo has also been provided. Include this logo as well, cleanly integrated into the design, possibly in a footer or opposing corner.`;
  }

  if (ownerImage) {
      parts.push({ inlineData: { mimeType: ownerImage.mimeType, data: ownerImage.data } });
      prompt += `\nSPEAKER/HOST/OWNER: Include the provided portrait photo prominent in the design, perhaps in a circle or featured frame.`;
  }

  if (consultantImages && consultantImages.length > 0) {
      consultantImages.forEach((img) => {
          parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
      });
      prompt += `\nGUEST SPEAKERS/TEAM: ${consultantImages.length} additional photos provided. Include them in the design layout, smaller than the owner image.`;
  }
  
  if (refImage) {
      parts.push({ inlineData: { mimeType: refImage.mimeType, data: refImage.data } });
      prompt += `\nREFERENCE: Use the style or subject of the reference image.`;
  }

  parts.push({ text: prompt });
  
  try {
      const response = await ai.models.generateContent({
        model: model,
        contents: { parts: parts },
        config: {
           imageConfig: { aspectRatio: aspectRatio } 
        }
      });

      let imageUrl = '';
      if (response.candidates?.[0]?.content?.parts) {
          for (const part of response.candidates[0].content.parts) {
              if (part.inlineData) {
                  imageUrl = `data:image/png;base64,${part.inlineData.data}`;
                  break;
              }
          }
      }

      if (!imageUrl) throw new Error("No image data in response");
      return { url: imageUrl, prompt: prompt };

  } catch (e: any) {
      console.warn("Flyer generation failed, falling back to flash", e.message);
      
      const isFastMode = model === 'gemini-2.5-flash-image';
      
      if (!isFastMode) {
          try {
              // Fallback to Flash Image if Pro fails
              const fallbackResponse = await ai.models.generateContent({
                model: 'gemini-2.5-flash-image',
                contents: { parts: parts },
                 config: {
                   imageConfig: { aspectRatio: aspectRatio } 
                }
              });
              let imageUrl = '';
              if (fallbackResponse.candidates?.[0]?.content?.parts) {
                for (const part of fallbackResponse.candidates[0].content.parts) {
                    if (part.inlineData) {
                        imageUrl = `data:image/png;base64,${part.inlineData.data}`;
                        break;
                    }
                }
            }
            if (!imageUrl) throw new Error("No image data in fallback response");
            return { url: imageUrl, prompt: prompt };
          } catch (fallbackError) {
              throw new Error("Flyer generation failed");
          }
      }
      throw e;
  }
};

export const animatePoster = async (imageBase64: string): Promise<string> => {
    const ai = getAiClient();
    const model = 'veo-3.1-fast-generate-preview';
    
    // Extract raw base64 data if it contains the prefix
    const base64Data = imageBase64.includes('base64,') ? imageBase64.split('base64,')[1] : imageBase64;
    
    const prompt = "Cinematic motion poster. Subtle zoom, lighting effects, parallax movement. High resolution, fluid animation. Keep text legible.";
    
    try {
        let operation = await ai.models.generateVideos({
            model,
            prompt,
            image: { imageBytes: base64Data, mimeType: 'image/png' },
            config: { aspectRatio: '9:16', numberOfVideos: 1 }
        });
        
        const startTime = Date.now();
        while (!operation.done) {
            if (Date.now() - startTime > 120000) throw new Error("Animation timed out");
            await new Promise(resolve => setTimeout(resolve, 5000));
            operation = await ai.operations.getVideosOperation({ operation: operation });
        }
        
        const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
        if (!videoUri) throw new Error("Failed to generate animation");
        return videoUri;
        
    } catch (e) {
        console.error("Animation failed", e);
        throw e;
    }
};

export const generatePromotionalVideo = async (
  brand: BrandProfile, 
  refImage?: ImageInput, 
  aspectRatio: '16:9' | '9:16' = '16:9',
  offering?: BrandOffering
): Promise<{ uri?: string, script?: string, prompt: string }> => {
    const ai = getAiClient();
    // VEO MODEL - Requires Paid Key usually
    const model = 'veo-3.1-fast-generate-preview'; 

    const websiteContext = brand.marketingCopy ? `Incorporate specific brand phrases: "${brand.marketingCopy.slice(0, 3).join('", "')}"` : '';
    const context = offering 
        ? `Focus on showcasing: ${offering.name}. ${offering.description}.`
        : `Focus on the brand identity of ${brand.name}.`;

    const prompt = `
        Cinematic commercial for ${brand.name}.
        ${context}
        ${websiteContext}
        Vibe: ${brand.vibe}.
        Visuals: High-end, professional advertising style. 
        Lighting: Studio quality.
        Movement: Smooth, dynamic camera pans.
        Duration: 5-10 seconds.
    `;

    try {
        let operation;
        if (refImage) {
            operation = await ai.models.generateVideos({
                model,
                prompt,
                image: { imageBytes: refImage.data, mimeType: refImage.mimeType },
                config: { aspectRatio, numberOfVideos: 1 }
            });
        } else {
             operation = await ai.models.generateVideos({
                model,
                prompt,
                config: { aspectRatio, numberOfVideos: 1 }
            });
        }

        // Poll for completion
        const startTime = Date.now();
        while (!operation.done) {
            if (Date.now() - startTime > 120000) throw new Error("Video generation timed out");
            await new Promise(resolve => setTimeout(resolve, 5000));
            try {
                operation = await ai.operations.getVideosOperation({ operation: operation });
            } catch (e) {
                console.warn("Error polling video status", e);
            }
        }

        const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
        if (!videoUri) throw new Error("No video URI returned");

        return { uri: videoUri, prompt };

    } catch (e: any) {
        // If it's a 404/403 (model not available for this key) or any other error, fall back to script.
        // We log it as a warning but DO NOT re-throw, to ensure the UI can display the script fallback.
        console.warn("Veo video generation unavailable or failed (likely model access issue). Falling back to script.", e.message);
        
        try {
            const scriptData = await generateVideoScript(brand, offering);
            return { script: scriptData, prompt };
        } catch (scriptError) {
             // Absolute last resort
             return { script: "Video generation unavailable and script generation failed. Please try again.", prompt };
        }
    }
};

// Helper for video fallback
const generateVideoScript = async (brand: BrandProfile, offering?: BrandOffering): Promise<string> => {
    const ai = getAiClient();
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Write a 15-second commercial script for ${brand.name}. offering: ${offering?.name || 'General'}. Vibe: ${brand.vibe}. Include visual cues and voiceover.`
        });
        return response.text || "Script generation failed.";
    } catch(e) {
        return "Script generation failed due to API error.";
    }
};

export const generateFlyerCopy = async (
    brand: BrandProfile, 
    instruction?: string, 
    offering?: BrandOffering,
    language: string = 'English'
): Promise<{ headline: string, body: string, cta: string }> => {
    const ai = getAiClient();
    const model = 'gemini-2.5-flash';

    const existingCopy = brand.marketingCopy?.length 
        ? `ANCHOR PHRASES FROM WEBSITE: "${brand.marketingCopy.join('", "')}". Integrate these authentically.`
        : '';

    const context = offering 
        ? `Promote this specific offering: ${offering.name}. ${offering.description}. Target Audience: ${offering.targetAudience}.`
        : `General brand promotion.`;

    const prompt = `
        Write promotional flyer copy for ${brand.name}.
        ${context}
        ${existingCopy}
        Brand Vibe: ${brand.vibe}.
        Language: ${language}.
        
        STRICT DIRECTION:
        - Blend the brand's existing voice (from anchor phrases) with FRESH, NEW persuasive angles.
        - Do not just repeat the website content; evolve it.
        - ${instruction || "Make it persuasive and catchy."}
        
        Output JSON:
        {
            "headline": "string (Short, punchy)",
            "body": "string (2-3 sentences, engaging)",
            "cta": "string (Call to action)"
        }
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json" }
    });

    try {
        let text = response.text || "{}";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch (e) {
        return { headline: brand.name, body: brand.description, cta: "Learn More" };
    }
};

export const refineFlyerCopy = async (
    currentCopy: { headline: string, body: string, cta: string },
    instruction: string
): Promise<{ headline: string, body: string, cta: string }> => {
    const ai = getAiClient();
    const model = 'gemini-2.5-flash';

    const prompt = `
        You are an expert copy editor. I have existing promotional text:
        HEADLINE: "${currentCopy.headline}"
        BODY: "${currentCopy.body}"
        CTA: "${currentCopy.cta}"

        INSTRUCTION: ${instruction}

        Please rewrite or correct the text based strictly on the instruction above.
        Examples of instructions: "Fix spelling of Dr. Prerana", "Make it punchier", "Translate to Hindi".
        
        If the instruction asks to replace a specific name/word, ensure it is replaced in all occurrences where relevant.

        Output JSON:
        {
            "headline": "string",
            "body": "string",
            "cta": "string"
        }
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json" }
    });

    try {
        let text = response.text || "{}";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch (e) {
        return currentCopy; // Return original if fail
    }
};

export const generateCopyVariations = async (brand: BrandProfile, offering?: BrandOffering, language: string = 'English'): Promise<any[]> => {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Generate 5 distinct variations of promotional copy for ${brand.name} (${offering?.name || 'General'}). Language: ${language}. Return JSON array of objects with keys: headline, body, cta.`,
        config: { responseMimeType: "application/json" }
    });
    try {
        let text = response.text || "[]";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch (e) { return []; }
};

export const generatePosterConcepts = async (brand: BrandProfile, offering?: BrandOffering, language: string = 'English', count: number = 2): Promise<Array<{visual: string, slogan: string}>> => {
    const ai = getAiClient();
    // Using Flash for speed/reliability
    const model = 'gemini-2.5-flash'; 

    const prompt = `
        Generate ${count} distinct, creative visual concepts for a poster for ${brand.name}.
        Context: ${offering ? offering.name : 'Brand Awareness'}.
        Vibe: ${brand.vibe}.
        Language for Slogans: ${language}.
        
        For each concept provide:
        1. 'visual': A detailed image generation prompt description (lighting, subject, composition).
        2. 'slogan': A catchy, short caption to go with it.

        Output JSON Array of objects: [{ "visual": "...", "slogan": "..." }]
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json" }
    });
    
    try {
        let text = response.text || "[]";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch (e) { return []; }
};

export const generateFlyerConcepts = async (brand: BrandProfile, offering?: BrandOffering, language: string = 'English', count: number = 2): Promise<Array<{visual: string, slogan: string}>> => {
    const ai = getAiClient();
    const model = 'gemini-2.5-flash'; 

    const prompt = `
        Generate ${count} distinct, creative visual concepts for a vertical flyer for ${brand.name}.
        Context: ${offering ? offering.name : 'Brand Awareness'}.
        Vibe: ${brand.vibe}.
        Language for Slogans: ${language}.
        
        For each concept provide:
        1. 'visual': A detailed image generation prompt description focusing on vertical composition (3:4 aspect ratio).
        2. 'slogan': A catchy, short headline.

        Output JSON Array of objects: [{ "visual": "...", "slogan": "..." }]
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json" }
    });
    
    try {
        let text = response.text || "[]";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch (e) { return []; }
};

export const generateVideoConcepts = async (brand: BrandProfile, offering?: BrandOffering): Promise<string[]> => {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Generate 5 short video commercial concepts (1 sentence each) for ${brand.name}. Return JSON array of strings.`,
        config: { responseMimeType: "application/json" }
    });
    try {
        let text = response.text || "[]";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(text);
    } catch (e) { return ["Concept generation failed"]; }
};
