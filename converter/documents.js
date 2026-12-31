import { unzip } from "./archives";
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function extract(file, from) {
  if (from === "docx") {
    const mammoth = (await import("mammoth/mammoth.browser.js")).default;
    return (
      await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    ).value;
  }
  if (from === "html") {
    const { htmlToText } = await import("../pdf-tool/html");
    return htmlToText(await file.text());
  }
  if (["epub", "pptx", "odp", "odt"].includes(from)) {
    const pick =
      from === "epub"
        ? /\.x?html?$/i
        : from === "pptx"
          ? /^ppt\/slides\/slide\d+\.xml$/
          : /^content.xml$/;
    const files = unzip(new Uint8Array(await file.arrayBuffer()), (name) =>
      pick.test(name),
    );
    const parts = [];
    for (const name of Object.keys(files).sort((a, b) =>
      a.localeCompare(b, "en", { numeric: true }),
    )) {
      const xml = new TextDecoder().decode(files[name]);
      if (from === "epub") {
        const { htmlToText } = await import("../pdf-tool/html");
        parts.push(htmlToText(xml));
      } else {
        const doc = new DOMParser().parseFromString(xml, "application/xml");
        parts.push(
          Array.from(
            doc.getElementsByTagNameNS("*", "p"),
            (n) => n.textContent,
          ).join("\n"),
        );
      }
    }
    return parts.join("\n\n");
  }
  return file.text();
}
export async function documentOutput(text, to, report) {
  if (!text.trim()) throw Error("No readable text was found.");
  if (to === "txt") return text;
  const html =
    '<!doctype html><meta charset="utf-8"><body>' +
    text
      .split(/\r?\n/)
      .map((s) => "<p>" + escape(s) + "</p>")
      .join("") +
    "</body>";
  if (to === "html") return html;
  if (to === "pdf") {
    const { PDFDocument, StandardFonts } = await import("pdf-lib");
    const doc = await PDFDocument.create(),
      font = await doc.embedFont(StandardFonts.Helvetica);
    const supported = new Set(font.getCharacterSet());
    const plain = text.replace(/\r/g, "").replace(/\t/g, "    ");
    if (
      [...plain].every((ch) => ch === "\n" || supported.has(ch.codePointAt(0)))
    ) {
      let p = doc.addPage([595, 842]),
        y = 786;
      function line(s) {
        if (y < 50) {
          p = doc.addPage([595, 842]);
          y = 786;
        }
        p.drawText(s, { font, x: 44, y, size: 11 });
        y -= 16;
      }
      for (const paragraph of plain.split("\n")) {
        let current = "",
          width = 0;
        for (const token of paragraph.split(/(\s+)/)) {
          const tw = font.widthOfTextAtSize(token, 11);
          if (current && width + tw > 506) {
            line(current);
            current = "";
            width = 0;
          }
          for (const ch of token) {
            const cw = font.widthOfTextAtSize(ch, 11);
            if (width + cw > 506) {
              line(current);
              current = "";
              width = 0;
            }
            current += ch;
            width += cw;
          }
        }
        line(current);
      }
      return doc.save();
    }
    const pdf = await import("/pdf-runtime/engine.js");
    return (await pdf.run("html", [new Blob([html])], {}, report)).data;
  }
  const { Document, Packer, Paragraph } = await import("docx");
  return Packer.toBlob(
    new Document({
      sections: [
        { children: text.split(/\r?\n/).map((line) => new Paragraph(line)) },
      ],
    }),
  );
}
