import type { Metadata } from "next";
import {
  ArrowUpRight,
  FileText,
  FilePenLine,
  Images,
  FileSymlink,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Tools",
  description:
    "CreativeRizz design tools. Convert files, create invoices and edit PDFs and images.",
  alternates: { canonical: "/tools" },
};

function VectorIcon() {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className="cr-vector-icon"
    >
      <g
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M18 36h84M26 36c0 20 15 38 34 38s34-18 34-38" opacity=".65" />
        <path
          d="M60 18 80 69 66 82H54L40 69 60 18Z"
          fill="var(--cr-tool-card)"
        />
        <path d="M60 18v39m-6 25-4 16h20l-4-16" />
        <circle cx="60" cy="62" r="5" fill="var(--cr-tool-card)" />
        <path d="M20 30h12v12H20zM88 30h12v12H88z" fill="var(--cr-tool-card)" />
        <circle cx="18" cy="36" r="2.5" fill="currentColor" stroke="none" />
        <circle cx="102" cy="36" r="2.5" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}
export default function ToolsPage() {
  return (
    <section className="cr-tools-content">
      <div className="cr-tools-heading">
        <h1>
          Creative <em>tools.</em>
        </h1>
      </div>
      <div className="cr-tools-grid">
        <a className="cr-tool-card" href="/tools/image-to-vector">
          <ArrowUpRight
            size={20}
            className="cr-tool-arrow"
            aria-hidden="true"
          />
          <VectorIcon />
          <h2>Image to Vector</h2>
        </a>
        <a className="cr-tool-card" href="/tools/invoice-generator">
          <ArrowUpRight
            size={20}
            className="cr-tool-arrow"
            aria-hidden="true"
          />
          <FileText
            className="cr-vector-icon"
            strokeWidth={0.7}
            aria-hidden="true"
          />
          <h2>Invoice Generator</h2>
        </a>
        <a className="cr-tool-card" href="/tools/pdf-editor">
          <ArrowUpRight
            size={20}
            className="cr-tool-arrow"
            aria-hidden="true"
          />
          <FilePenLine
            className="cr-vector-icon"
            strokeWidth={0.7}
            aria-hidden="true"
          />
          <h2>PDF Editor</h2>
        </a>
        <a className="cr-tool-card" href="/tools/image-editor">
          <ArrowUpRight
            size={20}
            className="cr-tool-arrow"
            aria-hidden="true"
          />
          <Images
            className="cr-vector-icon"
            strokeWidth={0.7}
            aria-hidden="true"
          />
          <h2>Image Editor</h2>
        </a>
        <a className="cr-tool-card" href="/tools/file-converter">
          <ArrowUpRight
            size={20}
            className="cr-tool-arrow"
            aria-hidden="true"
          />
          <FileSymlink
            className="cr-vector-icon"
            strokeWidth={0.7}
            aria-hidden="true"
          />
          <h2>Universal File Converter</h2>
        </a>
      </div>
    </section>
  );
}
