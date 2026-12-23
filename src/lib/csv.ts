const cell = (v: string) => {
  // Quote every cell, and defuse values a spreadsheet would run as a formula.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** A CSV download. The byte order mark makes Excel read it as UTF-8. */
export function csvResponse(rows: string[][], fileName: string) {
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
