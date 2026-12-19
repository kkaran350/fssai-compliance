import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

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
app.post("/api/validate-soi", async (req, res) => {
  try {
    const {
      companyInfo,
      productDetails,
      rawIngredientsText,
      customDatabaseEntries,
    } = req.body;

    const ai = getGenAIClient();
    if (!ai) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is missing on the server.",
      });
    }

    const systemInstruction = `You are an elite FSSAI Regulatory Compliance Auditor specializing in the Food Safety and Standards (Health Supplements, Nutraceuticals, Food for Special Dietary Use, Food for Special Medical Purpose, and Prebiotic and Probiotic Food) Regulations.

Your job is to cross-reference the user's raw list of Ingredients and Additives against the FSSAI Nutraceutical Regulations database ("NUtra Regulation Data base.xlsx").

CRITICAL COMPLIANCE RULES FOR FSSAI STATEMENT OF INGREDIENTS (SOI):
1. Distinguish active INGREDIENTS from FOOD ADDITIVES:
   - Ingredients: Active nutrients, minerals, vitamins, amino acids, botanical extracts, herbs, enzymes, probiotics, prebiotics, collagen, etc.
   - Additives: Excipients, binders, disintegrants, lubricants, anti-caking agents, sweeteners, preservatives, colorants, capsule shell material, acidity regulators, solvents/vehicles (e.g. Microcrystalline Cellulose, Silicon Dioxide, Magnesium Stearate, HPMC, Citric Acid, Sucralose, Sodium Benzoate, Purified Water).

2. SCHEDULE IDENTIFICATION UNDER NUTRACEUTICAL REGULATIONS:
   - Schedule I: Essential Nutrients (Vitamins & Minerals).
   - Schedule II: Essential Amino Acids & Nutrients (L-Arginine, L-Carnitine, CoQ10, Taurine, Glutamine, Glucosamine, etc.).
   - Schedule III: Plants & Botanical Ingredients (Ashwagandha, Curcumin, Green Tea extract, Brahmi, Ginkgo Biloba, Milk Thistle, etc.).
   - Schedule IV: Nutraceuticals (Astaxanthin, Lycopene, Lutein, Alpha Lipoic Acid, Collagen Peptides, etc.).
   - Schedule V: Probiotics & Prebiotics (Lactobacillus, Bifidobacterium, FOS, Inulin, etc.).
   - Schedule VI: Enzymes (Amylase, Protease, Lipase, Bromelain, Papain, etc.).
   - Schedule VF / Food Additive Schedule: Food Additives permitted for Health Supplements & Nutraceuticals.

3. QUANTITY & % RDA DECLARATION FOR MICRONUTRIENTS:
   - For all Vitamins and Minerals (Schedule I), you MUST calculate and declare the percentage of RDA based on ICMR-NIN 2020 / FSSAI limits for adults. Example: "15 mg (100% RDA)", "1.8 mg (100% RDA)", "600 IU / 15 mcg (100% RDA)", "500 mg Elemental Calcium (50% RDA)".
   - For non-micronutrient ingredients (amino acids, botanicals, enzymes), declare the quantity per serving (e.g., "250 mg", "1 x 10^9 CFU").

4. PURITY CRITERIA:
   - State the accepted purity criteria adopted (e.g., "As per Indian Pharmacopoeia (IP)", "BP / USP", "Food Grade (Minimum 98% purity)", "Standardized to 95% Curcuminoids", "Standardized to 5% Withanolides", "FCC Grade").
   - If not found in standard specifications, flag as "[Requires Manual Verification]".

5. ADDITIVES:
   - Must specify Schedule under Nutraceutical Regulations (e.g., "Schedule VF" or "Food Additives Schedule").
   - Must provide exact INS No. (International Numbering System, e.g., "INS 460(i)" for MCC, "INS 551" for Silicon Dioxide, "INS 470(iii)" for Magnesium Stearate, "INS 330" for Citric Acid, "INS 955" for Sucralose, "INS 464" for HPMC).
   - Must state Permitted levels/Limit per day (e.g., "GMP" or "Good Manufacturing Practice", "Max 1000 mg/kg").
   - If INS No. or Permitted level is uncertain or absent, mark strictly as "[Requires Manual Verification]".

6. UNVERIFIED OR NON-STANDARD ITEMS:
   - If any ingredient/additive cannot be definitively mapped to the database or if the quantity exceeds safe limits, set 'isVerified' to false and output "[Requires Manual Verification]" in the corresponding cell, along with an explanation in manualVerificationReason.`;

    const userPrompt = `Generate the Statement of Ingredients (SOI) for the following product:

COMPANY LETTERHEAD INFORMATION:
Company Name: ${companyInfo?.companyName || "[Insert Company Name]"}
Address: ${companyInfo?.address || "[Insert Address]"}
Phone: ${companyInfo?.phone || "[Insert Phone]"}
Email: ${companyInfo?.email || "[Insert Email]"}
Website: ${companyInfo?.website || ""}
FSSAI License No: ${companyInfo?.fssaiLicenseNo || ""}
GSTIN: ${companyInfo?.gstin || ""}
Logo/Header: ${companyInfo?.logoDescription || ""}

PRODUCT DETAILS:
Food Product Name: ${productDetails.productName}
Food Category No.: ${productDetails.categoryNo}
Target Group: ${productDetails.targetGroup}
Target Physiological Condition: ${productDetails.targetPhysiologicalCondition}
Product Format: ${productDetails.productFormat}
Recommended Serving Size: ${productDetails.servingSize}

RAW INGREDIENTS & ADDITIVES LIST:
${rawIngredientsText}

${
  customDatabaseEntries && customDatabaseEntries.length > 0
    ? `CUSTOM UPLOADED NUTRACEUTICAL DATABASE ENTRIES: ${JSON.stringify(
        customDatabaseEntries.slice(0, 50)
      )}`
    : ""
}
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ingredients: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  ingredientName: { type: Type.STRING },
                  schedule: { type: Type.STRING },
                  quantityUsed: { type: Type.STRING },
                  percentageRda: { type: Type.STRING },
                  purityCriteria: { type: Type.STRING },
                  isVerified: { type: Type.BOOLEAN },
                  notes: { type: Type.STRING },
                  manualVerificationReason: { type: Type.STRING },
                },
                required: [
                  "id",
                  "ingredientName",
                  "schedule",
                  "quantityUsed",
                  "purityCriteria",
                  "isVerified",
                ],
              },
            },
            additives: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  additiveName: { type: Type.STRING },
                  schedule: { type: Type.STRING },
                  insNo: { type: Type.STRING },
                  permittedLevel: { type: Type.STRING },
                  isVerified: { type: Type.BOOLEAN },
                  notes: { type: Type.STRING },
                  manualVerificationReason: { type: Type.STRING },
                },
                required: [
                  "id",
                  "additiveName",
                  "schedule",
                  "insNo",
                  "permittedLevel",
                  "isVerified",
                ],
              },
            },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            complianceScore: { type: Type.NUMBER },
          },
          required: ["ingredients", "additives"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    const ingredientsList = parsed.ingredients || [];
    const additivesList = parsed.additives || [];

    // Format the Company Letterhead header text block
    let letterheadHeaderFormatted = `**${companyInfo?.companyName || "[Insert Company Name]"}**\n${companyInfo?.address || "[Insert Address]"}`;
    const contactParts: string[] = [];
    if (companyInfo?.phone) contactParts.push(`Phone: ${companyInfo.phone}`);
    if (companyInfo?.email) contactParts.push(`Email: ${companyInfo.email}`);
    if (companyInfo?.website) contactParts.push(`Website: ${companyInfo.website}`);
    if (companyInfo?.fssaiLicenseNo) contactParts.push(`FSSAI Lic. No.: ${companyInfo.fssaiLicenseNo}`);
    if (contactParts.length > 0) {
      letterheadHeaderFormatted += `\n${contactParts.join(" | ")}`;
    }

    // Construct exact Markdown statement output as strictly instructed in Step 3 prompt!
    let markdown = `${letterheadHeaderFormatted}

# Statement of Ingredients & Additives

**Name of the Food Product:** ${productDetails.productName || "[Insert Name]"}
**Food Category No.:** ${productDetails.categoryNo || "[Insert Category No.]"}
**Target Group:** ${productDetails.targetGroup || "[Insert Target Group]"}
**Target Physiological Condition:** ${productDetails.targetPhysiologicalCondition || "[Insert Condition]"}
**Product Format:** ${productDetails.productFormat || "[Insert Format]"}
**Recommended serving Size:** ${productDetails.servingSize || "[Insert Serving Size]"}

### Ingredients:

| S. No. | Ingredients | Schedule under Nutraceutical Regulations in which the ingredient is permitted for use | Quantity of ingredient used in the product (In case Micronutrients percentage of RDA to be declared) | Purity Criteria adopted |
| :--- | :--- | :--- | :--- | :--- |
`;

    if (ingredientsList.length === 0) {
      markdown += `| 1 | [No ingredients identified] | [Schedule] | [Quantity / % RDA] | [Purity Criteria] |\n`;
    } else {
      ingredientsList.forEach((ing: any, idx: number) => {
        markdown += `| ${idx + 1} | ${ing.ingredientName || "[Ingredient Name]"} | ${ing.schedule || "[Schedule]"} | ${ing.quantityUsed || "[Quantity / % RDA]"} | ${ing.purityCriteria || "[Purity Criteria]"} |\n`;
      });
    }

    markdown += `\n### Additives:\n\n| S. No. | Name of the Food Additives or Group | Schedule under Nutraceutical Regulations in which the ingredient is permitted for use | INS No. | Permitted levels/ Limit per day |\n| :--- | :--- | :--- | :--- | :--- |\n`;

    if (additivesList.length === 0) {
      markdown += `| 1 | [No additives identified] | [Schedule] | [INS No.] | [Permitted Level] |\n`;
    } else {
      additivesList.forEach((add: any, idx: number) => {
        markdown += `| ${idx + 1} | ${add.additiveName || "[Additive Name]"} | ${add.schedule || "[Schedule]"} | ${add.insNo || "[INS No.]"} | ${add.permittedLevel || "[Permitted Level]"} |\n`;
      });
    }

    return res.json({
      success: true,
      data: {
        company: companyInfo,
        product: productDetails,
        ingredients: ingredientsList,
        additives: additivesList,
        generatedMarkdown: markdown,
        generatedDate: new Date().toLocaleDateString("en-IN", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        complianceScore: parsed.complianceScore || 95,
        warnings: parsed.warnings || [],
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
