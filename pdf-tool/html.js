import { parseDocument } from "htmlparser2";
export function htmlToText(s) {
  function visit(n) {
    if (["script", "style", "head", "noscript"].includes(n.name)) return "";
    if (n.type === "text") return n.data.replace(/\s+/g, " ");
    return (
      (n.children || []).map(visit).join("") +
      (/^(p|h[1-6]|li|div|br|tr)$/.test(n.name) ? "\n" : " ")
    );
  }
  return visit(parseDocument(s)).trim();
}
