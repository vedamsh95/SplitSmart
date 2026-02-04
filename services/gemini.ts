import { GoogleGenAI, Type } from "@google/genai";
import { Person } from '../types';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Schema for the AI response
const expenseSchema = {
  type: Type.OBJECT,
  properties: {
    description: { type: Type.STRING, description: "What the expense was for" },
    amount: { type: Type.NUMBER, description: "Total amount of the expense" },
    payerName: { type: Type.STRING, description: "Name of the person who paid" },
    involvedNames: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING },
      description: "List of names of people involved in the split (including the payer if applicable)"
    },
    splitType: { 
      type: Type.STRING, 
      enum: ["EQUAL", "EXACT", "PERCENTAGE"],
      description: "Recommended split type based on context" 
    }
  },
  required: ["description", "amount", "involvedNames"],
};

export const parseExpenseNaturalLanguage = async (
  text: string, 
  existingPeople: Person[]
) => {
  
  const existingNames = existingPeople.map(p => p.name).join(", ");
  
  const prompt = `
    You are an intelligent bill splitter assistant. 
    Analyze the following user text to extract expense details.
    
    Current known people in the group: ${existingNames}.
    If the text mentions "I" or "me", assume it refers to "Me".
    If the text implies a new person, include their name in involvedNames.
    
    User Text: "${text}"
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: expenseSchema,
      }
    });

    const result = JSON.parse(response.text || "{}");
    return result;
  } catch (error) {
    console.error("Gemini Parse Error:", error);
    throw error;
  }
};

export const getSmartSplitAdvice = async (expenses: any[], people: Person[]) => {
  // Advanced feature to ask AI for advice on debt simplification or insights
  // Not implemented in MVP but placeholder for "Intelligent Memory"
};