import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { geminiFailureReason, withGeminiRetry } from "./src/utils/geminiRetry";
import { passwordGate } from "./src/utils/passwordGate";
import {
  evaluateFormulation,
  parseFormulation,
  prepareDatabase,
  REGULATION_DB,
  servingsPerDayFromText,
} from "./src/compliance";
import { buildStatementMarkdown, reportToStatementRows } from "./src/compliance/statement";
import { checkSoi } from "./src/compliance/soiCheck";
import {
  blocksFromDocx,
  blocksFromText,
  declaredSoiFromBlocks,
  sanitizeDeclaredSoi,
  type DeclaredSoi,
} from "./src/compliance/soiDocument";
import dotenv from "dotenv";

dotenv.config();

const app = express();
// Cloud Run sets PORT (8080 by default); 3000 locally.
const PORT = Number(process.env.PORT) || 3000;

// Behind Render's or Cloud Run's load balancer: take the client address from X-Forwarded-For (one hop).
app.set("trust proxy", 1);
if (process.env.REQUIRE_PASSWORD === "1" && !process.env.APP_PASSWORD) {
  console.error("REQUIRE_PASSWORD is set but APP_PASSWORD is empty: refusing to start without a password.");
  process.exit(1);
}
app.get("/healthz", (_req, res) => res.send("ok"));
app.use(passwordGate(process.env.APP_PASSWORD));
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
      // A busy model can hang; give up on one attempt after 2 minutes and retry (see geminiRetry.ts).
      timeout: 120_000,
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

    const { result: response } = await withGeminiRetry((model) => ai.models.generateContent({
      model,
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
    }));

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
        productStandard: String(productDetails.productStandard ?? ""),
        specification: String(productDetails.specification ?? ""),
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

// API 3: Check a manufacturer's SOI
//
// Reads the document (Word .docx directly; pasted table text directly; PDF or image transcribed by
// Gemini, which only copies what is written), then the deterministic engine compares every declared
// citation, INS number, limit and %RDA with the regulation. Send `declared` (from an earlier
// response, after editing) to re-check without reading the document again.
const SOI_TRANSCRIBE_PROMPT = `Transcribe this FSSAI "Statement of Ingredients and Additives" exactly as written. Do not correct, complete or interpret anything: copy each value character for character, including mistakes and old regulation numbers. Leave a field empty when the document has nothing for it.

product: the product details at the top (name, food category number, category name or type of food, target group, physiological condition, format, serving size, servings per day).
ingredients: every row of the ingredient / nutrient table.
additives: every row of the additive table.
For each row: name (with any botanical or chemical source in brackets), quantity per serving, citation (the FSSR / schedule / standard number column), insNo, limit (permissible limit or RDA value column), rdaPercent (% RDA column).
notes: anything you could not read.`;

const declaredRowSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    quantity: { type: Type.STRING },
    citation: { type: Type.STRING },
    insNo: { type: Type.STRING },
    limit: { type: Type.STRING },
    rdaPercent: { type: Type.STRING },
  },
  required: ["name"],
};

async function transcribeSoi(base64: string, mimeType: string): Promise<DeclaredSoi> {
  const ai = getGenAIClient();
  if (!ai) {
    throw Object.assign(new Error("Reading PDFs and scans needs GEMINI_API_KEY on the server. Upload the Word (.docx) file, or paste the tables, instead."), { status: 400 });
  }
  let response;
  try {
    const done = await withGeminiRetry((model) => ai.models.generateContent({
    model,
    contents: { parts: [{ inlineData: { data: base64, mimeType } }, { text: SOI_TRANSCRIBE_PROMPT }] },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          product: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING },
              categoryNo: { type: Type.STRING },
              categoryName: { type: Type.STRING },
              targetGroup: { type: Type.STRING },
              physiologicalCondition: { type: Type.STRING },
              productFormat: { type: Type.STRING },
              servingSize: { type: Type.STRING },
              servingsPerDay: { type: Type.STRING },
            },
          },
          ingredients: { type: Type.ARRAY, items: declaredRowSchema },
          additives: { type: Type.ARRAY, items: declaredRowSchema },
          notes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["product", "ingredients", "additives"],
      },
    },
  }));
    response = done.result;
    console.log(`SOI transcribed with ${done.model}`);
  } catch (e: any) {
    console.error("Gemini transcription failed:", String(e?.message ?? "").slice(0, 500));
    throw Object.assign(new Error(`Could not read the PDF or image: ${geminiFailureReason(e)}. Upload the Word (.docx) file, or paste the tables, instead.`), { status: 502 });
  }
  const soi = sanitizeDeclaredSoi(JSON.parse(response.text || "{}"));
  soi.notes.unshift("Transcribed from a PDF or image by an AI model. Compare the rows with the document before relying on the result.");
  return soi;
}

app.post("/api/check-soi", async (req, res) => {
  try {
    const { fileBase64, fileName, mimeType, text, declared, regulationDb } = req.body ?? {};

    let db = REGULATION_DB;
    if (regulationDb !== undefined && regulationDb !== null) {
      if (!Array.isArray(regulationDb.entries) || regulationDb.entries.length === 0) {
        return res.status(400).json({ error: "The uploaded regulation database is empty or invalid." });
      }
      db = prepareDatabase(regulationDb);
    }

    let soi: DeclaredSoi;
    let source: "docx" | "text" | "ai" | "edited";
    const name = String(fileName ?? "").toLowerCase();
    const mime = String(mimeType ?? "").toLowerCase();
    if (declared) {
      soi = sanitizeDeclaredSoi(declared);
      source = "edited";
    } else if (typeof fileBase64 === "string" && fileBase64) {
      const base64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
      if (name.endsWith(".docx") || mime.includes("wordprocessingml")) {
        soi = declaredSoiFromBlocks(blocksFromDocx(new Uint8Array(Buffer.from(base64, "base64"))));
        source = "docx";
      } else if (name.endsWith(".doc") || mime === "application/msword") {
        return res.status(400).json({ error: "Old Word .doc files cannot be read. Open the file in Word and save it as .docx, then upload that." });
      } else if (mime === "application/pdf" || name.endsWith(".pdf") || mime.startsWith("image/")) {
        soi = await transcribeSoi(base64, mime || (name.endsWith(".pdf") ? "application/pdf" : "image/png"));
        source = "ai";
      } else {
        return res.status(400).json({ error: "Upload a Word (.docx), PDF or image file, or paste the tables as text." });
      }
    } else if (typeof text === "string" && text.trim()) {
      soi = declaredSoiFromBlocks(blocksFromText(text));
      source = "text";
    } else {
      return res.status(400).json({ error: "Send a file (fileBase64 and fileName), pasted text, or a declared SOI." });
    }

    if (!soi.ingredients.length && !soi.additives.length) {
      return res.status(422).json({ error: soi.notes[0] ?? "No ingredient or additive rows were found.", data: { declared: soi } });
    }
    const { engineReport, ...report } = checkSoi(soi, db);
    return res.json({ success: true, data: { source, declared: soi, report, unitWeight: engineReport.additiveRules.unitWeight, additiveBasis: engineReport.additiveRules.basis } });
  } catch (error: any) {
    console.error("Error in /api/check-soi:", error);
    return res.status(error.status || 500).json({ error: error.message || "Failed to check the Statement of Ingredients" });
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
