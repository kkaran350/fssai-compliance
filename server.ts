import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import {
  evaluateFormulation,
  parseFormulation,
  prepareDatabase,
  REGULATION_DB,
  servingsPerDayFromText,
} from "./src/compliance";
import { buildStatementMarkdown, reportToStatementRows } from "./src/compliance/statement";
import dotenv from "dotenv";

dotenv.config();

const app = express();
// Cloud Run sets PORT (8080 by default); 3000 locally.
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "25mb" }));

// Helper to initialize Gemini Client safely
function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// API 1: Parse Letterhead (Image or Text)
app.post("/api/parse-letterhead", async (req, res) => {
  try {
    const { letterheadText, letterheadImageBase64, mimeType } = req.body;
    const ai = getGenAIClient();

    if (!ai) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is missing on server.",
      });
    }

    const prompt = `You are an expert FSSAI regulatory compliance data extractor. 
Extract the company details from this letterhead input (text or image) to format a formal FSSAI Statement of Ingredients document header.

Return a JSON object matching this schema:
{
  "companyName": "Exact official name of the company or manufacturer",
  "address": "Complete registered office / manufacturing plant address",
  "phone": "Contact telephone or mobile numbers",
  "email": "Official corporate or regulatory email address",
  "website": "Company website URL if available",
  "fssaiLicenseNo": "FSSAI license number (14 digits) if present",
  "gstin": "GSTIN number if present",
  "cin": "CIN number if present",
  "logoDescription": "Brief text description of the company logo or crest"
}
If any field is not found in the letterhead, fill it with a reasonable default or empty string. Do not hallucinate license numbers.`;

    const contents: any[] = [];
    if (letterheadImageBase64) {
      const cleanBase64 = letterheadImageBase64.replace(/^data:image\/\w+;base64,/, "");
      contents.push({
        inlineData: {
          data: cleanBase64,
          mimeType: mimeType || "image/png",
        },
      });
    }
    if (letterheadText) {
      contents.push({ text: `Letterhead Text:\n${letterheadText}` });
    }
    contents.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: { parts: contents },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            companyName: { type: Type.STRING },
            address: { type: Type.STRING },
            phone: { type: Type.STRING },
            email: { type: Type.STRING },
            website: { type: Type.STRING },
            fssaiLicenseNo: { type: Type.STRING },
            gstin: { type: Type.STRING },
            cin: { type: Type.STRING },
            logoDescription: { type: Type.STRING },
          },
          required: ["companyName", "address"],
        },
      },
    });

    const parsedJson = JSON.parse(response.text || "{}");
    return res.json({ success: true, data: parsedJson });
  } catch (error: any) {
    console.error("Error in /api/parse-letterhead:", error);
    return res.status(500).json({ error: error.message || "Failed to parse letterhead" });
  }
});

// API 2: Validate & Generate Statement of Ingredients (SOI)
//
// Every regulatory decision here is made by the deterministic engine in src/compliance from the
// FSSAI regulation workbook. No AI model is involved, so results are repeatable and each row
// cites the workbook entry it came from. Works without GEMINI_API_KEY.
app.post("/api/validate-soi", (req, res) => {
  try {
    const { companyInfo, productDetails, rawIngredientsText, regulationDb } = req.body ?? {};
    if (!productDetails || typeof rawIngredientsText !== "string" || !rawIngredientsText.trim()) {
      return res.status(400).json({ error: "productDetails and rawIngredientsText are required." });
    }

    let db = REGULATION_DB;
    if (regulationDb !== undefined && regulationDb !== null) {
      if (!Array.isArray(regulationDb.entries) || regulationDb.entries.length === 0) {
        return res.status(400).json({ error: "The uploaded regulation database is empty or invalid." });
      }
      db = prepareDatabase(regulationDb);
    }

    const servingsPerDay =
      Number(productDetails.servingsPerDay) > 0
        ? Number(productDetails.servingsPerDay)
        : servingsPerDayFromText(String(productDetails.servingSize ?? "")) ?? 1;

    const items = parseFormulation(rawIngredientsText);
    const report = evaluateFormulation(
      items,
      {
        productName: String(productDetails.productName ?? ""),
        categoryNo: String(productDetails.categoryNo ?? ""),
        targetGroup: String(productDetails.targetGroup ?? ""),
        productFormat: String(productDetails.productFormat ?? ""),
        servingSize: String(productDetails.servingSize ?? ""),
        servingsPerDay,
      },
      db,
    );

    const { ingredients, additives, warnings } = reportToStatementRows(report);
    const product = { ...productDetails, servingsPerDay };

    return res.json({
      success: true,
      data: {
        company: companyInfo,
        product,
        ingredients,
        additives,
        generatedMarkdown: buildStatementMarkdown(companyInfo, product, ingredients, additives),
        generatedDate: new Date().toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }),
        complianceScore: report.summary.score,
        warnings,
        compliance: report,
      },
    });
  } catch (error: any) {
    console.error("Error in /api/validate-soi:", error);
    return res.status(500).json({ error: error.message || "Failed to validate Statement of Ingredients" });
  }
});

// Vite Middleware setup for server execution
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
