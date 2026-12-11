import express from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // JSON middleware with increased payload limit for image uploads/photos
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // AI OCR & Clinical Data Extraction Endpoint with Resilience & Multi-Model Fallback
  app.post("/api/extract-transfer", async (req, res) => {
    try {
      const { imageBase64, mimeType = "image/jpeg" } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: "Nenhuma imagem foi fornecida." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Chave GEMINI_API_KEY não configurada no servidor." });
      }

      // Remove data URL scheme prefix if present
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Priority list of models to overcome peak demand / 503 / 429 instability
      const candidateModels = [
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-3.7-flash"
      ];

      const extractionPrompt = `Você é um médico regulador e auditor especialista do SUS.
Analise a imagem da guia médica, encaminhamento, ficha do CROSS/SUS, laudo, prontuário ou pedido de transferência.
Mesmo que a foto seja de papel impresso, manuscrito com caligrafia médica ou tela de sistema de regulação, extraia e estruture com máxima precisão.

Regras Estritas de Normalização:
1. ambulanceType: Deve ser EXCLUSIVAMENTE 'BASICA' ou 'USA'. NUNCA use outro termo.
   - 'USA': Paciente intubado/IOT, ventilação mecânica, drogas vasoativas (DVA), instabilidade hemodinâmica, necessidade de UTI móvel ou suporte avançado.
   - 'BASICA': Paciente estável, sem necessidade de médico a bordo na ambulância, suporte básico de vida, transporte eletivo ou ambulatorial.
2. recordType: Deve ser EXCLUSIVAMENTE 'Transferência' (urgência, internação, vaga em hospital terciário) ou 'Contrarreferência' (retorno, alta, reencaminhamento à unidade de origem).
3. patientName: Nome completo do paciente.
4. patientAge: Idade ou faixa etária (ex: '45 anos', '6 meses').
5. residentMunicipality: Município de residência do paciente.
6. diagnosis: Diagnóstico principal, CID ou hipótese.
7. specialty: Especialidade médica de destino (ex: Cardiologia, UTI Adulto, Ortopedia, Cirurgia Geral, Pediatria).
8. origin: Hospital, UPA ou Unidade de Saúde de Origem.
9. destination: Hospital ou Unidade de Saúde de Destino.
10. emergencyContact: Nome e/ou telefone do familiar ou acompanhante.
11. allergies: Alergias conhecidas (ex: 'Dipirona', 'Penicilina' ou 'Nega alergias').
12. chronicDiseases: Comorbidades crônicas (ex: 'HAS, DM2').
13. routineMedications: Medicações em uso regular ou infusões contínuas.
14. medicalNotes: Resumo sucinto do quadro clínico, conduta prévia e justificativa.
15. Sinais Vitais (SSVV):
    - temperature: Temperatura axilar (ex: '36.5', '38.2')
    - heartRate: Frequência cardíaca FC (ex: '84', '110')
    - respiratoryRate: Frequência respiratória FR (ex: '18', '24')
    - bloodPressure: Pressão arterial PA (ex: '120/80', '140/90')
    - bloodGlucose: Glicemia capilar HGT (ex: '115', '240')
    - weight: Peso (ex: '75', '68 kg')
    - height: Altura (ex: '175', '1.75')
    - oxygenSaturation: Saturação de O2 SatO2 (ex: '98', '92%')
16. detectedTextSummary: Resumo curto de 1 frase do documento lido.
17. confidenceScore: Nível de confiança na leitura de 0 a 100.`;

      let lastError: any = null;
      let rawResponseText: string | null = null;

      // Try models with retry logic for demand spikes
      for (const modelName of candidateModels) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            console.log(`[Gemini OCR] Tentando modelo ${modelName} (tentativa ${attempt})...`);
            const response = await ai.models.generateContent({
              model: modelName,
              contents: {
                parts: [
                  {
                    inlineData: {
                      data: cleanBase64,
                      mimeType: mimeType || "image/jpeg",
                    }
                  },
                  {
                    text: extractionPrompt
                  }
                ]
              },
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    patientName: { type: Type.STRING, description: "Nome completo do paciente" },
                    patientAge: { type: Type.STRING, description: "Idade do paciente" },
                    residentMunicipality: { type: Type.STRING, description: "Município onde o paciente reside" },
                    diagnosis: { type: Type.STRING, description: "Diagnóstico ou hipótese diagnóstica" },
                    specialty: { type: Type.STRING, description: "Especialidade médica de destino" },
                    recordType: { type: Type.STRING, enum: ["Transferência", "Contrarreferência"], description: "Tipo de registro" },
                    ambulanceType: { type: Type.STRING, enum: ["BASICA", "USA"], description: "Exclusivamente BASICA ou USA" },
                    origin: { type: Type.STRING, description: "Hospital ou Unidade de Origem" },
                    destination: { type: Type.STRING, description: "Hospital ou Unidade de Destino" },
                    emergencyContact: { type: Type.STRING, description: "Contato de emergência ou familiar" },
                    medicalNotes: { type: Type.STRING, description: "Resumo clínico e observações médicas" },
                    allergies: { type: Type.STRING, description: "Alergias relatadas" },
                    chronicDiseases: { type: Type.STRING, description: "Comorbidades e doenças crônicas" },
                    routineMedications: { type: Type.STRING, description: "Medicações de uso contínuo ou infusões" },
                    temperature: { type: Type.STRING, description: "Temperatura em °C" },
                    heartRate: { type: Type.STRING, description: "Frequência cardíaca em bpm" },
                    respiratoryRate: { type: Type.STRING, description: "Frequência respiratória em irpm" },
                    bloodPressure: { type: Type.STRING, description: "Pressão arterial (ex: 120/80)" },
                    bloodGlucose: { type: Type.STRING, description: "Glicemia capilar em mg/dL" },
                    weight: { type: Type.STRING, description: "Peso em kg" },
                    height: { type: Type.STRING, description: "Altura em cm ou m" },
                    oxygenSaturation: { type: Type.STRING, description: "Saturação de O2 em %" },
                    detectedTextSummary: { type: Type.STRING, description: "Resumo da leitura do documento" },
                    confidenceScore: { type: Type.NUMBER, description: "Score de precisão de 0 a 100" }
                  },
                  required: ["patientName", "diagnosis", "ambulanceType", "recordType"]
                }
              }
            });

            if (response && response.text) {
              rawResponseText = response.text;
              break;
            }
          } catch (err: any) {
            lastError = err;
            const errMsg = err?.message || String(err);
            console.warn(`[Gemini OCR] Falha no modelo ${modelName} tentativa ${attempt}: ${errMsg}`);
            
            // If transient/overloaded/rate-limited, backoff slightly before next attempt
            if (errMsg.includes('503') || errMsg.includes('429') || errMsg.includes('overloaded') || errMsg.includes('quota') || errMsg.includes('demand')) {
              await new Promise(res => setTimeout(res, attempt * 600));
            }
          }
        }

        if (rawResponseText) {
          break;
        }
      }

      if (!rawResponseText) {
        throw lastError || new Error("Serviço de IA temporariamente indisponível devido a alta demanda. Por favor, tente novamente em alguns instantes.");
      }

      const parsed = JSON.parse(rawResponseText || "{}");

      // Strictly sanitize ambulanceType to 'BASICA' or 'USA' only
      const rawAmbulance = String(parsed.ambulanceType || '').toUpperCase().trim();
      if (rawAmbulance.includes('USA') || rawAmbulance.includes('AVAN') || rawAmbulance.includes('UTI') || rawAmbulance.includes('INTENSIV')) {
        parsed.ambulanceType = 'USA';
      } else {
        parsed.ambulanceType = 'BASICA';
      }

      // Strictly sanitize recordType
      const rawRecord = String(parsed.recordType || '').toLowerCase().trim();
      if (rawRecord.includes('contra') || rawRecord.includes('retorno') || rawRecord.includes('alta')) {
        parsed.recordType = 'Contrarreferência';
      } else {
        parsed.recordType = 'Transferência';
      }

      // Bundle vital signs if present
      const vitalSigns: Record<string, any> = {};
      if (parsed.temperature) vitalSigns.temperature = parsed.temperature;
      if (parsed.heartRate) vitalSigns.heartRate = parsed.heartRate;
      if (parsed.respiratoryRate) vitalSigns.respiratoryRate = parsed.respiratoryRate;
      if (parsed.bloodPressure) vitalSigns.bloodPressure = parsed.bloodPressure;
      if (parsed.bloodGlucose) vitalSigns.bloodGlucose = parsed.bloodGlucose;
      if (parsed.weight) vitalSigns.weight = parsed.weight;
      if (parsed.height) vitalSigns.height = parsed.height;
      if (parsed.oxygenSaturation) vitalSigns.oxygenSaturation = parsed.oxygenSaturation;

      if (Object.keys(vitalSigns).length > 0) {
        parsed.vitalSigns = vitalSigns;
      }

      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.error("Erro na extração Gemini OCR:", error);
      const isOverloaded = error?.message?.includes('503') || error?.message?.includes('overloaded') || error?.message?.includes('demand');
      const userFriendlyMsg = isOverloaded 
        ? "Os servidores de IA estão com pico de demanda temporário. Por favor, clique em 'Tentar novamente' em poucos segundos."
        : (error?.message || "Falha ao processar e extrair dados da imagem.");

      res.status(500).json({ 
        success: false, 
        error: userFriendlyMsg 
      });
    }
  });

  // AI Diagnostic-Based Nursing Care Generator Endpoint
  app.post("/api/generate-nursing-care", async (req, res) => {
    try {
      const { diagnosis, patientAge, ambulanceType, medicalNotes, vitalSigns } = req.body;
      if (!diagnosis) {
        return res.status(400).json({ error: "Diagnóstico é obrigatório." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Chave GEMINI_API_KEY não configurada no servidor." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const prompt = `Você é um enfermeiro regulador e especialista em transporte inter-hospitalar e atendimento pré-hospitalar do SUS / SAMU.
Com base no diagnóstico do paciente e dados clínicos fornecidos, elabore um plano de condutas e cuidados de enfermagem rigoroso, seguro e prático para o transporte do paciente (Ambulância: ${ambulanceType || 'BASICA'}).

Dados do Paciente:
- Diagnóstico: ${diagnosis}
- Idade: ${patientAge || 'Não informada'}
- Tipo de Ambulância: ${ambulanceType || 'BASICA'}
- Notas Médicas / Quadro: ${medicalNotes || 'Não informado'}
- SSVV Informados: ${JSON.stringify(vitalSigns || {})}

Retorne 4 a 6 condutas de enfermagem essenciais e direcionadas estritamente para essa condição clínica durante a transferência hospitalar.
Cada item deve conter título objetivo, descrição técnica com parâmetros e ações práticas, categoria e prioridade.`;

      const candidateModels = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.7-flash"];
      let rawText: string | null = null;

      for (const modelName of candidateModels) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  careItems: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        title: { type: Type.STRING, description: "Título da conduta de enfermagem" },
                        description: { type: Type.STRING, description: "Detalhamento e precauções clínicas" },
                        category: { 
                          type: Type.STRING, 
                          enum: ["Monitorização", "Acesso & Medicamentos", "Posicionamento & Vias Aéreas", "Precauções & Segurança", "Geral"]
                        },
                        priority: { type: Type.STRING, enum: ["Alta", "Média", "Baixa"] }
                      },
                      required: ["title", "category", "priority"]
                    }
                  },
                  nursingSummary: { type: Type.STRING, description: "Resumo sucinto dos cuidados prioritários" }
                },
                required: ["careItems"]
              }
            }
          });

          if (response && response.text) {
            rawText = response.text;
            break;
          }
        } catch (e: any) {
          console.warn(`[Nursing Care AI] Falha com ${modelName}:`, e.message);
        }
      }

      if (!rawText) {
        return res.status(503).json({ error: "Não foi possível gerar condutas no momento." });
      }

      const parsed = JSON.parse(rawText);
      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.error("Erro ao gerar condutas de enfermagem:", error);
      res.status(500).json({ success: false, error: error.message || "Erro no processamento da IA." });
    }
  });

  const isProduction =
    process.env.NODE_ENV === "production" ||
    Boolean(process.argv[1]?.endsWith("server.cjs"));

  // Vite middleware for development
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files from the 'dist' directory
    const cwdDist = path.join(process.cwd(), 'dist');
    const distPath = fs.existsSync(path.join(cwdDist, 'index.html'))
      ? cwdDist
      : __dirname;
    app.use(express.static(distPath));
    
    // Fallback all other routes to index.html for SPA support
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

