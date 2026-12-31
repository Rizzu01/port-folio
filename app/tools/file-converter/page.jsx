import Converter from "./converter";
import "./converter.css";
export const metadata = {
  title: "Universal File Converter",
  description:
    "Convert images, video, audio, fonts, archives and documents in your browser. Batch exports with individual output settings.",
  alternates: { canonical: "/tools/file-converter" },
};
export default function Page() {
  return <Converter />;
}
