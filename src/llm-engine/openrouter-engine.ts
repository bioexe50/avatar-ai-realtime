import { createChildLogger } from '../shared/logger.js';
import { getEnv, getEnvOptional } from '../shared/config.js';
import { buildSystemPrompt } from './prompts/system.js';
import { buildIntroPrompt } from './prompts/intro.js';
import { buildPitchPrompt } from './prompts/pitch.js';
import { buildDemoPrompt } from './prompts/demo.js';
import { buildQnaPrompt } from './prompts/qna.js';
import { buildOfferPrompt } from './prompts/offer.js';
import { buildClosePrompt } from './prompts/close.js';
import { validateUtterances } from './turn-validator.js';
import type { LlmEngine } from './types.js';
import type { Segment, Utterance, LlmContext } from '../shared/types.js';

const log = createChildLogger('openrouter-llm');

export function createOpenRouterLlmEngine(): LlmEngine {
  const apiKey = getEnv('LLM_API_KEY');
  const baseUrl = getEnv('LLM_BASE_URL', 'https://openrouter.ai/api/v1');
  const modelName = getEnv('LLM_MODEL_NAME', 'anthropic/claude-sonnet-4.5');
  const fallbackModel = getEnvOptional('LLM_FALLBACK_MODEL');
  const maxTokens = parseInt(getEnvOptional('LLM_MAX_TOKENS') || '1024', 10);
  const temperature = parseFloat(getEnvOptional('LLM_TEMPERATURE') || '0.8');

  log.info({ model: modelName, baseUrl, maxTokens, temperature }, 'OpenRouterLlmEngine creato');

  async function callApi(systemPrompt: string, userPrompt: string, model: string): Promise<string> {
    const url = `${baseUrl}/chat/completions`;

    const body = {
      model,
      max_tokens: maxTokens,
      temperature,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };

    log.debug({ model, promptLength: userPrompt.length }, 'Chiamata API OpenRouter');

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://avatar-ai-realtime.local',
        'X-Title': 'Avatar AI Realtime',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenRouter API error ${response.status}: ${errorText}`);
    }

    const data = await response.json() as {
      choices: Array<{ message: { content: string } }>;
      usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    };

    if (data.usage) {
      log.debug(
        { promptTokens: data.usage.prompt_tokens, completionTokens: data.usage.completion_tokens },
        'Token usage'
      );
    }

    return data.choices[0]?.message?.content || '';
  }

  function parseUtterances(raw: string): Utterance[] {
    // Pulisci il testo da eventuali backtick markdown
    let cleaned = raw.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```json?\n?/, '').replace(/\n?```$/, '');
    }

    try {
      const parsed = JSON.parse(cleaned);

      if (parsed.utterances && Array.isArray(parsed.utterances)) {
        return parsed.utterances.map((u: { hostId?: string; host?: string; text: string }) => ({
          hostId: (u.hostId || u.host || 'HOST_A') as 'HOST_A' | 'HOST_B',
          text: u.text || '',
        }));
      }

      if (Array.isArray(parsed)) {
        return parsed.map((u: { hostId?: string; host?: string; text: string }) => ({
          hostId: (u.hostId || u.host || 'HOST_A') as 'HOST_A' | 'HOST_B',
          text: u.text || '',
        }));
      }

      log.warn({ raw: cleaned.slice(0, 200) }, 'Formato JSON inatteso');
      return [];
    } catch (e) {
      log.error({ error: (e as Error).message, raw: cleaned.slice(0, 300) }, 'Errore parsing JSON');
      return [];
    }
  }

  function buildUserPrompt(segment: Segment, context: LlmContext): string {
    switch (segment.phase) {
      case 'INTRO':
        return buildIntroPrompt(context.hosts);
      case 'PITCH':
        return buildPitchPrompt(context.product);
      case 'DEMO':
        return buildDemoPrompt(context.product);
      case 'QNA':
        return buildQnaPrompt(segment.payload.questions || []);
      case 'OFFER':
        return buildOfferPrompt(context.product, context.offerState);
      case 'CLOSE':
        return buildClosePrompt();
      default:
        return `Genera un breve dialogo per la fase ${segment.phase}.`;
    }
  }

  return {
    async generateScript(segment: Segment, context: LlmContext): Promise<Utterance[]> {
      const systemPrompt = buildSystemPrompt(context.hosts, context.product, context.turnPolicy);
      const userPrompt = buildUserPrompt(segment, context);

      log.info({ phase: segment.phase, assignedTo: segment.assignedTo, model: modelName }, 'Generazione script');

      let raw: string;
      try {
        raw = await callApi(systemPrompt, userPrompt, modelName);
      } catch (error) {
        // Fallback al modello secondario
        if (fallbackModel) {
          log.warn({ error: (error as Error).message, fallback: fallbackModel }, 'Errore modello primario, provo fallback');
          try {
            raw = await callApi(systemPrompt, userPrompt, fallbackModel);
          } catch (fallbackError) {
            log.error({ error: (fallbackError as Error).message }, 'Anche il fallback ha fallito');
            return [];
          }
        } else {
          log.error({ error: (error as Error).message }, 'Errore generazione script');
          return [];
        }
      }

      const utterances = parseUtterances(raw);

      if (utterances.length === 0) {
        log.warn({ phase: segment.phase }, 'Nessuna utterance generata');
        return [];
      }

      // Valida e correggi
      const validated = validateUtterances(utterances, context.turnPolicy);

      log.info(
        {
          phase: segment.phase,
          utteranceCount: validated.length,
          totalDurationSec: validated.reduce((s, u) => s + (u.estimatedDurationSec || 0), 0),
        },
        `Script generato: ${validated.length} battute`
      );

      return validated;
    },
  };
}
