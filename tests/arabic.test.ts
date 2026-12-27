import { describe, expect, it } from 'vitest';
import { mendArabic, own } from '@/lib/arabic';
import { parseCapture } from '@/lib/capture';
import { matches, plain } from '@/lib/text';

const mend = (text: string): string => mendArabic(text).text;

describe('Arabic pasted from a PDF', () => {
  it('writes joined shapes as letters', () => {
    expect(mend('ا\uFCCCدرسة')).toBe('المدرسة');
    expect(mend('كب\uFC91')).toBe('كبير');
    expect(mend('\uFEDB\uFE98\uFE8E\uFE8F')).toBe('كتاب');
    // A sign over nothing: no space and no stroke may appear in the word.
    expect(mend('مد\uFE7Cة')).toBe('مدّة');
    expect(mend('مد\uFE7Dة')).toBe('مدّة');
  });

  it('turns brackets back, on one line or over two', () => {
    expect(mend('كتاب )نسخة ثانية( جديد')).toBe('كتاب (نسخة ثانية) جديد');
    expect(mend('كتاب )نسخة\nثانية( جديد')).toBe('كتاب (نسخة\nثانية) جديد');
    expect(mend('سليم (أ)\nمقلوب )ب(')).toBe('سليم (أ)\nمقلوب (ب)');
    expect(mend('»مقدمة«')).toBe('«مقدمة»');
  });

  it('leaves healthy texts exactly as they are', () => {
    const texts = [
      '- كتاب الرياضيات (الجزء 2).\n- كرّاس 96 صفحة، قلم.',
      '1) كتاب\n2) قلم (أزرق)',
      'أ) كتاب ب) قلم',
      'مُدَرِّسَةٌ جـــديدة ﷲ ﷺ',
      'Rendez-vous )bizarre( à 14h - ',
      'Payer كراء (décembre) : 300 DT',
      '',
    ];
    for (const text of texts) expect(mendArabic(text)).toEqual({ text, isShuffled: false });
  });

  it('says when the words are probably out of order', () => {
    expect(mendArabic('كتاب )نسخة( جديد').isShuffled).toBe(true);
    expect(mendArabic('. قلم أزرق').isShuffled).toBe(true);
    expect(mendArabic('الرياضيات كتاب  - .').isShuffled).toBe(true);
    expect(mendArabic('ا\uFCCCدرسة').isShuffled).toBe(false);
  });
});

describe('Arabic in the app', () => {
  it('is kept apart from the sentence around it', () => {
    expect(own('كراء')).toBe('\u2068كراء\u2069');
    expect(own('Loyer')).toBe('Loyer');
  });

  it('is found with or without its small signs', () => {
    expect(matches('مدرسه', 'المَدْرَسَة الجديدة')).toBe(true);
    expect(matches('اوراق', 'تصحيح أوراق الاختبار')).toBe(true);
    expect(matches('مستشفي', 'المستشفى')).toBe(true);
    expect(matches('قلم', 'كتاب')).toBe(false);
    expect(plain('Élève')).toBe('eleve');
  });

  it('is kept by quick capture, tags included', () => {
    const { title, tags, priority } = parseCapture('شراء كتاب (الجزء 2) !1 #مهمّ', []);
    expect({ title, tags, priority }).toEqual({ title: 'شراء كتاب (الجزء 2)', tags: ['مهمّ'], priority: 1 });
  });
});
