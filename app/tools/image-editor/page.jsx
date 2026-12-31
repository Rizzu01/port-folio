import Studio from "./studio";
import "../pdf-editor/pdf.css";
import "./image.css";
export const metadata = {
  title: "Image Editor",
  description:
    "Crop, compress, resize and convert photos, create memes, remove backgrounds and watermark images locally.",
  alternates: { canonical: "/tools/image-editor" },
};
export default function ImagePage() {
  return <Studio />;
}
