import { extractJsonText } from './audio';
import { runText } from './registry';
import type { ImageInput, ProviderTask } from './types';

/**
 * واجهة متوافقة مع استدعاءات `ai.models.generateContent` الحالية في ai.ts،
 * لكنها تمرّر الطلب إلى المزود المختار للمهمة (مع البدائل) بدل Gemini فقط.
 */
export interface BridgeArgs {
  model?: string;
  contents: unknown;
  config?: {
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: unknown;
    temperature?: number;
    maxOutputTokens?: number;
  };
}

export function flattenContents(contents: unknown): { prompt: string; images: ImageInput[] } {
  const texts: string[] = [];
  const images: ImageInput[] = [];
  const visit = (node: unknown): void => {
    if (node == null) return;
    if (typeof node === 'string') {
      texts.push(node);
    } else if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (typeof node === 'object') {
      const o = node as any;
      if (typeof o.text === 'string') texts.push(o.text);
      if (o.inlineData?.data && typeof o.inlineData.mimeType === 'string') {
        images.push({ mimeType: o.inlineData.mimeType, base64: String(o.inlineData.data) });
      }
      if (o.parts) visit(o.parts);
    }
  };
  visit(contents);
  return { prompt: texts.join('\n'), images };
}

export function createRoutedClient(task: ProviderTask) {
  return {
    models: {
      async generateContent(args: BridgeArgs): Promise<{ text: string }> {
        const { prompt, images } = flattenContents(args.contents);
        const wantsJson = args.config?.responseMimeType === 'application/json' || Boolean(args.config?.responseSchema);
        const result = await runText(task, {
          system: args.config?.systemInstruction,
          prompt,
          images,
          jsonSchema: wantsJson ? args.config?.responseSchema ?? { type: 'OBJECT' } : undefined,
          temperature: args.config?.temperature,
          maxTokens: args.config?.maxOutputTokens,
        });
        return { text: wantsJson ? extractJsonText(result.text) : result.text };
      },
    },
  };
}
