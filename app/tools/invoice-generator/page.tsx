import Editor from "./editor";
import "./invoice.css";

export const metadata = {
  title: "Invoice Generator",
  description:
    "Create a custom invoice with your logo, preview totals and download an A4 PDF.",
  alternates: { canonical: "/tools/invoice-generator" },
};

export default function InvoicePage() {
  return <Editor />;
}
