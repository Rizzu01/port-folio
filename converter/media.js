// Keep each job in its own worker so cancellation releases the WASM heap.
importScripts("./ffmpeg-core.js");
self.onmessage = async ({ data: { bytes, from, to, quality, bitrate } }) => {
  try {
    const ff = await createFFmpegCore({
      locateFile: () => new URL("./ffmpeg-core.wasm", location.href).href,
    });
    ff.setProgress(({ progress }) => {
      if (progress > 0 && progress <= 1) postMessage({ progress });
    });
    const input = "source." + from,
      output = "converted." + to;
    ff.FS.writeFile(input, new Uint8Array(bytes));
    const audio = {
      mp3: "libmp3lame",
      aac: "aac",
      m4a: "aac",
      ogg: "libvorbis",
      opus: "libopus",
      wav: "pcm_s16le",
      flac: "flac",
    };
    const rate = bitrate + "k";
    const args = [
      "-protocol_whitelist",
      "file,pipe",
      "-i",
      input,
      "-map_metadata",
      "-1",
      "-threads",
      "1",
    ];
    if (audio[to]) {
      args.push("-vn", "-map", "0:a:0", "-c:a", audio[to]);
      if (!["wav", "flac"].includes(to)) args.push("-b:a", rate, "-ac", "2");
    } else if (to === "gif") {
      args.push(
        "-an",
        "-vf",
        "fps=12,scale=min(720\\,iw):-1:flags=lanczos",
        "-loop",
        "0",
      );
    } else {
      args.push(
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        "pad=ceil(iw/2)*2:ceil(ih/2)*2",
        "-pix_fmt",
        "yuv420p",
      );
      if (to === "webm")
        args.push(
          "-c:v",
          "libvpx-vp9",
          "-deadline",
          "realtime",
          "-cpu-used",
          "6",
          "-crf",
          String(quality + 8),
          "-b:v",
          "0",
          "-c:a",
          "libopus",
        );
      else
        args.push(
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          String(quality),
          "-c:a",
          "aac",
        );
      args.push("-b:a", rate);
    }
    const result = await ff.exec(...args, output);
    if (result !== 0)
      throw Error(
        audio[to]
          ? "Could not decode audio. Check that the file has an audio track."
          : "Unable to decode this video or codec.",
      );
    const data = ff.FS.readFile(output);
    if (!data.length) throw Error("Empty output. Check the source file.");
    postMessage({ data }, [data.buffer]);
  } catch (e) {
    postMessage({ error: e.message || "Media conversion failed." });
  }
};
