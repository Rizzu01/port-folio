export async function table(file, from, to) {
  let rows;
  if (from === "xlsx") {
    const Excel = (await import("exceljs/dist/exceljs.min.js")).default;
    const book = new Excel.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const sheet = book.worksheets[0];
    if (!sheet || sheet.rowCount * sheet.columnCount > 1000000)
      throw Error("Use a smaller worksheet (up to one million cells).");
    rows = [];
    sheet.eachRow({ includeEmpty: true }, (row) =>
      rows.push(
        Array.from(
          { length: sheet.columnCount },
          (_, i) => row.getCell(i + 1).text,
        ),
      ),
    );
  } else if (from === "json") {
    const objects = JSON.parse(await file.text());
    if (
      !Array.isArray(objects) ||
      !objects.length ||
      !objects.every((v) => v && typeof v === "object")
    )
      throw Error("Use a JSON array of records or rows.");
    const keys = [...new Set(objects.flatMap(Object.keys))];
    rows = objects.every(Array.isArray)
      ? objects
      : [
          keys,
          ...objects.map((r) =>
            keys.map((k) => (Object.hasOwn(r, k) ? r[k] : "")),
          ),
        ];
    rows = rows.map((row) =>
      row.map((v) => (typeof v === "object" ? JSON.stringify(v) : v)),
    );
  } else {
    const Papa = (await import("papaparse")).default;
    const parsed = Papa.parse(await file.text(), {
      delimiter: from === "tsv" ? "\t" : ",",
      skipEmptyLines: true,
    });
    if (parsed.errors.length) throw Error(parsed.errors[0].message);
    rows = parsed.data;
  }
  if (!rows.length) throw Error("No rows found.");
  if (to === "xlsx") {
    const Excel = (await import("exceljs/dist/exceljs.min.js")).default;
    const book = new Excel.Workbook(),
      sheet = book.addWorksheet("Data");
    sheet.addRows(rows);
    sheet.columns.forEach((c) => (c.width = 22));
    sheet.getRow(1).font = { bold: true };
    return book.xlsx.writeBuffer();
  }
  if (to === "json") {
    const [headers, ...values] = rows;
    const records =
      headers.every(Boolean) &&
      new Set(headers.map(String)).size === headers.length &&
      values.every((r) => r.length === headers.length);
    return JSON.stringify(
      records && values.length
        ? values.map((r) =>
            Object.fromEntries(headers.map((key, i) => [key, r[i]])),
          )
        : rows,
      null,
      2,
    );
  }
  if (to === "pdf") return rows.map((r) => r.join("   |   ")).join("\n");
  const Papa = (await import("papaparse")).default;
  return Papa.unparse(rows, {
    delimiter: to === "tsv" ? "\t" : ",",
    escapeFormulae: /^[=+@\t\r]|^-(?!\d)/,
  });
}
