// S9-REV-01: inyección CSV en lib/csv.ts.
import { BOM, csvCell, csvMoney, toCsv } from "../csv";

describe("csvCell — neutraliza fórmulas en celdas de texto (S9-REV-01)", () => {
  it.each([
    ["=1+1", "'=1+1"],
    ["+52 55", "'+52 55"],
    ["-Torres", "'-Torres"],
    ["@x", "'@x"],
    ["\tTab", "'\tTab"],
  ])("%j → %j", (input, expected) => {
    expect(csvCell(input)).toBe(expected);
  });

  it("aplica el apóstrofo antes del escape RFC 4180", () => {
    expect(csvCell('=HYPERLINK("http://x","clic")')).toBe('"\'=HYPERLINK(""http://x"",""clic"")"');
    expect(csvCell("\rCR")).toBe('"\'\rCR"');
  });

  it("no toca montos, porcentajes ni números (aunque sean negativos)", () => {
    expect(csvCell(csvMoney(-3.5))).toBe("-3.50");
    expect(csvCell("-12.3")).toBe("-12.3");
    expect(csvCell(-7)).toBe("-7");
    expect(csvCell(0)).toBe("0");
  });

  it("deja igual el texto normal", () => {
    expect(csvCell("Torres del Sol")).toBe("Torres del Sol");
    expect(csvCell("Uno, dos")).toBe('"Uno, dos"');
    expect(csvCell(null)).toBe("");
  });

  it("toCsv: nombre de condominio malicioso y monto negativo", () => {
    const csv = toCsv(["Condominio", "Balance"], [["=Torres", csvMoney(-3.5)], ["@SUM(A1)", csvMoney(10)]]);
    expect(csv).toBe(BOM + "Condominio,Balance\r\n'=Torres,-3.50\r\n'@SUM(A1),10.00\r\n");
  });
});
