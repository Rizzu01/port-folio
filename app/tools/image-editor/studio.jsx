"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  Crop,
  Scaling,
  RotateCw,
  Minimize2,
  Maximize2,
  ScanFace,
  Stamp,
  FileImage,
  Images,
  Code2,
  Smile,
  Scissors,
} from "lucide-react";
import Workspace from "./workspace";
const groups = {
  Edit: [
    [
      "photo",
      "Photo editor",
      "Adjust light and color, draw and add text or a frame.",
      SlidersHorizontal,
    ],
    [
      "resize",
      "Resize image",
      "Set dimensions in pixels or scale by percentage.",
      Scaling,
      true,
    ],
    [
      "crop",
      "Crop image",
      "Select a region or choose a social media ratio.",
      Crop,
    ],
    ["rotate", "Rotate image", "Turn, flip or mirror photos.", RotateCw, true],
  ],
  Optimize: [
    [
      "compress",
      "Compress image",
      "Reduce file size with adjustable quality.",
      Minimize2,
      true,
    ],
    [
      "upscale",
      "Upscale image",
      "Enlarge 2× or 4× with adjustable sharpening.",
      Maximize2,
      true,
    ],
    [
      "remove",
      "Remove background",
      "Cut out portraits or remove a plain background.",
      Scissors,
    ],
  ],
  Convert: [
    [
      "jpg",
      "Convert to JPG",
      "Convert images to JPEG with a custom background.",
      FileImage,
      true,
    ],
    [
      "from-jpg",
      "Convert from JPG",
      "Export PNG, WebP or GIF files.",
      Images,
      true,
    ],
    [
      "html",
      "HTML to image",
      "Render local HTML and inline styles as a picture.",
      Code2,
    ],
  ],
  "Create & protect": [
    [
      "watermark",
      "Watermark image",
      "Place text or a transparent logo on photos.",
      Stamp,
      true,
    ],
    [
      "meme",
      "Meme generator",
      "Add top and bottom captions with an outline.",
      Smile,
    ],
    ["blur", "Blur face", "Detect faces or draw areas to blur.", ScanFace],
  ],
};
const tools = Object.entries(groups).flatMap(([category, items]) =>
  items.map(([id, name, desc, Icon, batch]) => ({
    id,
    name,
    desc,
    Icon,
    batch,
    category,
  })),
);
export default function Studio() {
  const [key, setKey] = useState(""),
    [search, query] = useState(""),
    [group, select] = useState("All tools");
  useEffect(() => {
    function navigate() {
      setKey(location.hash.slice(1));
      window.scrollTo(0, 0);
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const tool = tools.find((t) => t.id === key);
  const list = tools.filter(
    (t) =>
      (group === "All tools" || group === t.category) &&
      [t.name, t.desc, t.category]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="cr-tools-content pdfhub imgstudio">
      <a className="cr-tools-back" href={tool ? "#all" : "/tools"}>
        <ArrowLeft size={16} />
        {tool ? "All image tools" : "All tools"}
      </a>
      {tool ? (
        <Workspace key={tool.id} tool={tool} />
      ) : (
        <>
          <div className="pdfhero cr-tools-heading">
            <div>
              <h1>
                Image <em>editor.</em>
              </h1>
              <p>
                13 tools for photos and graphics. Your images stay on this
                device.
              </p>
            </div>
            <label className="pdfsearch">
              <Search size={19} />
              <input
                type="search"
                placeholder="Search image tools"
                aria-label="Search image tools"
                value={search}
                onChange={(e) => {
                  query(e.target.value);
                  select("All tools");
                }}
              />
            </label>
          </div>
          <nav aria-label="Image categories">
            {["All tools", ...Object.keys(groups)].map((g) => (
              <button
                key={g}
                aria-pressed={group === g}
                onClick={() => {
                  select(g);
                  query("");
                }}
              >
                {g}
              </button>
            ))}
          </nav>
          {!list.length && <p>No matches. Try “crop” or “resize”.</p>}
          {Object.keys(groups).map((g) => {
            const items = list.filter((t) => t.category === g);
            return (
              items.length > 0 && (
                <div key={g} className="pdfgroup">
                  <h2>{g}</h2>
                  <div className="pdfgrid">
                    {items.map(({ id, name, Icon, desc }) => (
                      <a key={id} href={"#" + id}>
                        <span>
                          <Icon size={26} strokeWidth={1.7} />
                        </span>
                        <ArrowUpRight size={18} />
                        <h3>{name}</h3>
                        <p>{desc}</p>
                      </a>
                    ))}
                  </div>
                </div>
              )
            );
          })}
        </>
      )}
    </section>
  );
}
