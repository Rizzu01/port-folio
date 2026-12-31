export const groups = {
  Images: "jpg png webp gif avif heic heif bmp svg tif tiff ico",
  Video: "mp4 mov mkv webm avi m4v mpg mpeg 3gp flv ts",
  Audio: "mp3 wav m4a aac flac ogg opus aiff wma",
  Documents: "pdf docx txt html md odt",
  Spreadsheets: "xlsx csv tsv json",
  Presentations: "pptx odp",
  "E-books": "epub",
  Fonts: "ttf otf woff woff2 eot",
  Archives: "zip tar tgz gz",
};
const aliases = {
  jpeg: "jpg",
  htm: "html",
  aif: "aiff",
  oga: "ogg",
  jfif: "jpg",
  markdown: "md",
};
export const inputs = Object.values(groups).join(" ").split(" ");
export function extension(name) {
  if (/\.tar\.gz$/i.test(name)) return "tgz";
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  return aliases[ext] || ext;
}
export function group(id) {
  return Object.keys(groups).find((g) => groups[g].split(" ").includes(id));
}
const audio = "mp3 wav m4a aac flac ogg opus";
export function targets(id) {
  const choices = {
    Images: "png jpg webp gif pdf bmp ico",
    Audio: audio,
    Video: "mp4 webm mov mkv gif " + audio,
    Documents: "pdf docx txt html",
    Spreadsheets: "csv xlsx tsv json pdf",
    Presentations: "txt docx html pdf",
    "E-books": "txt docx html pdf",
    Fonts: "ttf woff woff2 eot",
    Archives: "zip tar tgz",
  };
  return (
    id === "pdf"
      ? "docx jpg png txt xlsx csv pptx"
      : id === "gz"
        ? "zip tar tgz"
        : choices[group(id)] || ""
  )
    .split(" ")
    .filter((t) => t && t !== id);
}
