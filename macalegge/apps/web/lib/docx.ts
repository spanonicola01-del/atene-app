// Conversioni per la stesura: .docx -> HTML (import), HTML -> .docx (download), HTML -> testo (pubblica).
// Il contenuto di una bozza è HTML con un insieme chiuso di elementi: tutto il resto viene scartato
// sia all'import sia a ogni salvataggio (nessuno script, nessun attributo, nessuno stile esterno).
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";
import { parse, NodeType, type HTMLElement, type Node } from "node-html-parser";

const BLOCK = new Set(["p", "h1", "h2", "h3", "ul", "ol", "li", "blockquote"]);
const INLINE = new Set(["strong", "em", "u", "s", "br", "code"]);
const RENAME: Record<string, string> = { b: "strong", i: "em", strike: "s", del: "s", h4: "h3", h5: "h3", h6: "h3" };
export const MAX_HTML = 2_000_000;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Tiene solo gli elementi ammessi, senza attributi; gli elementi non ammessi lasciano il loro testo. */
export function sanitizeHtml(html: string): string {
  const walk = (n: Node): string => {
    if (n.nodeType === NodeType.TEXT_NODE) return esc(n.text);
    if (n.nodeType !== NodeType.ELEMENT_NODE) return "";
    const el = n as HTMLElement;
    const raw = el.rawTagName?.toLowerCase() ?? "";
    if (raw === "script" || raw === "style" || raw === "template") return "";
    const tag = RENAME[raw] ?? raw;
    const inner = el.childNodes.map(walk).join("");
    if (tag === "br") return "<br>";
    if (BLOCK.has(tag) || INLINE.has(tag)) return `<${tag}>${inner}</${tag}>`;
    return inner;
  };
  const out = parse(html, { comment: false }).childNodes.map(walk).join("").trim();
  return out || "<p></p>";
}

export async function importDocx(bytes: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.convertToHtml({ buffer: bytes });
  return sanitizeHtml(value);
}

/** Testo semplice, un blocco per riga vuota: è quello che la chat legge dopo "Pubblica". */
export function htmlToText(html: string): string {
  const root = parse(html);
  const blocks: string[] = [];
  const walk = (n: Node, prefix = "") => {
    if (n.nodeType !== NodeType.ELEMENT_NODE) return;
    const el = n as HTMLElement;
    const tag = el.rawTagName?.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      el.childNodes.forEach((li, i) => walk(li, tag === "ol" ? `${i + 1}. ` : "• "));
      return;
    }
    if (tag && BLOCK.has(tag) && tag !== "blockquote") {
      const t = el.structuredText.trim();
      if (t) blocks.push(prefix + t);
      return;
    }
    el.childNodes.forEach((c) => walk(c, prefix));
  };
  root.childNodes.forEach((c) => walk(c));
  return blocks.join("\n\n");
}

function runs(el: HTMLElement, style: { bold?: boolean; italics?: boolean; underline?: boolean; strike?: boolean } = {}): TextRun[] {
  const out: TextRun[] = [];
  for (const n of el.childNodes) {
    if (n.nodeType === NodeType.TEXT_NODE) {
      const text = n.text.replace(/&nbsp;/g, " ");
      if (text) out.push(new TextRun({ text, bold: style.bold, italics: style.italics, strike: style.strike, underline: style.underline ? {} : undefined }));
      continue;
    }
    if (n.nodeType !== NodeType.ELEMENT_NODE) continue;
    const c = n as HTMLElement;
    const tag = c.rawTagName?.toLowerCase();
    if (tag === "br") { out.push(new TextRun({ break: 1 })); continue; }
    out.push(...runs(c, {
      bold: style.bold || tag === "strong",
      italics: style.italics || tag === "em",
      underline: style.underline || tag === "u",
      strike: style.strike || tag === "s",
    }));
  }
  return out;
}

export async function exportDocx(html: string, title: string): Promise<Buffer> {
  const children: Paragraph[] = [];
  let listId = 0;
  const heading = { h1: HeadingLevel.HEADING_1, h2: HeadingLevel.HEADING_2, h3: HeadingLevel.HEADING_3 } as const;
  const block = (el: HTMLElement, level = 0) => {
    const tag = el.rawTagName?.toLowerCase();
    if (!tag) return;
    if (tag === "ul" || tag === "ol") {
      const ref = tag === "ol" ? `num-${listId++}` : undefined;
      for (const li of el.childNodes) {
        if (li.nodeType !== NodeType.ELEMENT_NODE) continue;
        const item = li as HTMLElement;
        const nested = item.childNodes.filter((x) => x.nodeType === NodeType.ELEMENT_NODE && ["ul", "ol"].includes((x as HTMLElement).rawTagName?.toLowerCase())) as HTMLElement[];
        const own = parse(item.childNodes.filter((x) => !nested.includes(x as HTMLElement)).map((x) => x.toString()).join(""));
        children.push(new Paragraph({
          children: runs(own),
          ...(ref ? { numbering: { reference: ref, level } } : { bullet: { level } }),
        }));
        nested.forEach((n) => block(n, level + 1));
      }
      if (ref) numbering.push(ref);
      return;
    }
    if (tag === "blockquote") { el.childNodes.forEach((c) => c.nodeType === NodeType.ELEMENT_NODE && quote(c as HTMLElement)); return; }
    if (tag in heading) { children.push(new Paragraph({ heading: heading[tag as keyof typeof heading], children: runs(el) })); return; }
    if (tag === "p") children.push(new Paragraph({ children: runs(el) }));
  };
  const quote = (el: HTMLElement) => children.push(new Paragraph({ children: runs(el), indent: { left: 720 } }));
  const numbering: string[] = [];
  parse(sanitizeHtml(html)).childNodes.forEach((n) => n.nodeType === NodeType.ELEMENT_NODE && block(n as HTMLElement));

  const doc = new Document({
    title,
    creator: "Macalegge",
    numbering: {
      config: numbering.map((reference) => ({
        reference,
        levels: [0, 1, 2, 3].map((level) => ({
          level, format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN, LevelFormat.DECIMAL][level],
          text: ["%1.", "%2)", "%3)", "%4."][level], alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
        })),
      })),
    },
    sections: [{ children: children.length ? children : [new Paragraph("")] }],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
