import { unzipSync, zipSync, gzipSync, strFromU8, strToU8 } from "fflate";
const limit = 128 * 1024 * 1024;
function check(n) {
  if (n > limit) throw Error("Expanded contents exceed 128 MB.");
}
function safe(name) {
  if (
    !name ||
    name.startsWith("/") ||
    name.includes("\\") ||
    name.includes(":") ||
    name.includes("\0") ||
    name
      .split("/")
      .some((s) => ["..", "__proto__", "constructor", "prototype"].includes(s))
  )
    throw Error("Unsupported archive path.");
  return name;
}
export function unzip(bytes, match = () => true) {
  let total = 0;
  return unzipSync(bytes, {
    filter: (entry) => {
      if (entry.name.endsWith("/") || !match(entry.name)) return false;
      safe(entry.name);
      total += entry.originalSize;
      check(total);
      return true;
    },
  });
}
async function inflate(bytes) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    check(total);
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
function untar(bytes) {
  const files = Object.create(null);
  for (let i = 0; i + 512 <= bytes.length;) {
    const header = bytes.subarray(i, i + 512);
    if (header.every((v) => v === 0)) break;
    const read = (start, n) =>
      strFromU8(header.subarray(start, start + n)).split("\0")[0];
    const len = parseInt(read(124, 12), 8),
      type = read(156, 1),
      prefix = read(345, 155);
    const name = safe((prefix ? prefix + "/" : "") + read(0, 100));
    const sum = header.reduce(
      (acc, v, k) => acc + (k >= 148 && k < 156 ? 32 : v),
      0,
    );
    if (
      sum !== parseInt(read(148, 8), 8) ||
      !Number.isSafeInteger(len) ||
      len < 0 ||
      i + 512 + len > bytes.length
    )
      throw Error("Invalid TAR header.");
    i += 512;
    if (!type || type === "0") files[name] = bytes.subarray(i, i + len);
    else if (type !== "5")
      throw Error("Use a plain TAR archive without links or extended headers.");
    i += Math.ceil(len / 512) * 512;
  }
  return files;
}
function tar(files) {
  const parts = [];
  for (const [name, data] of Object.entries(files)) {
    const h = new Uint8Array(512);
    if (strToU8(name).length > 100)
      throw Error("Use TAR paths up to 100 bytes.");
    const put = (offset, text) => h.set(strToU8(text), offset);
    put(0, name);
    put(100, "0000644");
    put(108, "0000000");
    put(116, "0000000");
    put(124, data.length.toString(8).padStart(11, "0"));
    put(136, "00000000000");
    put(148, "        0");
    put(257, "ustar\0" + "00");
    put(
      148,
      h
        .reduce((a, b) => a + b, 0)
        .toString(8)
        .padStart(6, "0") + "\0 ",
    );
    parts.push(h, data, new Uint8Array((512 - (data.length % 512)) % 512));
  }
  parts.push(new Uint8Array(1024));
  return new Blob(parts);
}
export async function archive(file, from, to) {
  let data = new Uint8Array(await file.arrayBuffer());
  if (from === "tgz" || from === "gz") data = await inflate(data);
  const files =
    from === "gz"
      ? { [safe(file.name.slice(0, -3))]: data }
      : from === "zip"
        ? unzip(data)
        : untar(data);
  if (!Object.keys(files).length) throw Error("No files found.");
  if (to === "zip") return zipSync(files);
  const out = tar(files);
  return to === "tgz" ? gzipSync(new Uint8Array(await out.arrayBuffer())) : out;
}
