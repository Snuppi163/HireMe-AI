import { PDFDocument, PDFHexString, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { branding, profileDetails } from '@hireme/core';
import type { Profile } from '@hireme/core';
import ttf from './assets/resume.ttf';

export async function createResume(profile: Profile): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Резюме · ' + (profile.name ?? branding.title));
  pdf.setSubject(branding.title + ' · ' + branding.subtitle);
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(ttf, { subset: true });
  const supported = new Set(font.getCharacterSet());
  const width = 595;
  const height = 842;
  const margin = 45;
  let page = pdf.addPage([width, height]);
  let y = height - 52;
  const body = rgb(.15, .23, .31);
  const accent = rgb(.04, .38, .33);

  function nextPage() {
    page = pdf.addPage([width, height]);
    y = height - 52;
  }

  function line(text: string, size = 11, color = body, url?: string) {
    const clean = Array.from(text, char => supported.has(char.codePointAt(0)!) ? char : ' ').join('');
    const words = clean.trim().split(/\s+/u).flatMap(word => {
      if (font.widthOfTextAtSize(word, size) < width - margin * 2) return [word];
      const parts: string[] = [];
      let part = '';
      for (const char of word) {
        if (part && font.widthOfTextAtSize(part + char, size) >= width - margin * 2) {
          parts.push(part);
          part = '';
        }
        part += char;
      }
      return [...parts, part];
    });
    let buffer = '';
    function draw(value: string) {
      if (y < 48) nextPage();
      if (value) {
        page.drawText(value, { x: margin, y, size, font, color });
        if (url) {
          const uri = new URL(url).href;
          const hex = Array.from(new TextEncoder().encode(uri), byte => byte.toString(16).padStart(2, '0')).join('');
          const annotation = pdf.context.obj({
            Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0],
            Rect: [margin, y - 2, margin + font.widthOfTextAtSize(value, size), y + size],
            A: { Type: 'Action', S: 'URI', URI: PDFHexString.of(hex) },
          });
          page.node.addAnnot(pdf.context.register(annotation));
        }
      }
      y -= size * 1.42;
    }
    for (const word of words) {
      const combined = buffer ? buffer + ' ' + word : word;
      if (buffer && font.widthOfTextAtSize(combined, size) >= width - margin * 2) {
        draw(buffer);
        buffer = word;
      } else buffer = combined;
    }
    draw(buffer);
  }

  function heading(value: string) {
    if (y < 105) nextPage();
    y -= 13;
    line(value, 16, accent);
  }

  line(profile.name || branding.title, 26, accent);
  const details = profileDetails(profile);
  if (details) line(details);
  line(profile.headline, 14);
  y -= 8;
  profile.about.split(/\n\s*\n/).forEach(paragraph => line(paragraph));
  if (profile.workPreference) {
    y -= 4;
    line(profile.workPreference);
  }
  if (profile.skills.length) {
    heading('Компетенции');
    profile.skills.forEach(skill => line(skill.title + ' — ' + skill.description));
  }
  if (profile.experience.length) {
    heading('Практический опыт');
    profile.experience.forEach(item => line([item.title, item.period, item.description].filter(Boolean).join(' — ')));
  }
  if (profile.projects.length) {
    heading('Проекты');
    profile.projects.forEach(project => {
      line(project.title + ' — ' + project.subtitle);
      line(project.description);
      if (project.url) line(project.url, 10, accent, project.url);
      y -= 5;
    });
  }
  if (profile.links.length) {
    heading('Контакты и ссылки');
    profile.links.forEach(link => line(link.label + ' — ' + (link.text || link.url), 11, accent, link.url));
  }
  return pdf.save();
}
