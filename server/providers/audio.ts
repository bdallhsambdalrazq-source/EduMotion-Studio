/** يلفّ PCM خام (16-bit mono) داخل حاوية WAV صحيحة. */
export function pcm16ToWav(pcm: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** يستخرج معدل العينات من نوع MIME مثل audio/L16;codec=pcm;rate=24000. */
export function parsePcmRate(mime: string | undefined, fallback = 24000): number {
  const m = /rate=(\d{4,6})/i.exec(mime || '');
  return m ? Number(m[1]) : fallback;
}

/** يزيل أسوار ```json ويحاول استخراج أول كائن/مصفوفة JSON. */
export function extractJsonText(raw: string): string {
  let t = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  if (fence) t = fence[1].trim();
  if (t.startsWith('{') || t.startsWith('[')) return t;
  const first = t.search(/[\[{]/);
  const lastObj = t.lastIndexOf('}');
  const lastArr = t.lastIndexOf(']');
  const last = Math.max(lastObj, lastArr);
  if (first >= 0 && last > first) return t.slice(first, last + 1);
  return t;
}

/** يحوّل مخطط Gemini (Type.OBJECT ...) إلى JSON Schema قياسي بحروف صغيرة. */
export function toJsonSchema(schema: any): any {
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  if (schema && typeof schema === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(schema)) {
      if (k === 'type' && typeof v === 'string') out[k] = v.toLowerCase();
      else out[k] = toJsonSchema(v);
    }
    return out;
  }
  return schema;
}
