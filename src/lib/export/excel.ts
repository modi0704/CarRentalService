import { crc32, deflateRawSync } from "node:zlib";
import { toManila } from "../date";

// Makes an Excel file. It is a zip with a few XML files in it, so no extra package is needed.
// Text is always written as text: a renter who types "=1+1" as a name can't start a formula.

export type Cell = string | number | Date | null | undefined;
export type Sheet = {
  name: string;
  columns: { title: string; width?: number; money?: boolean }[];
  rows: Cell[][];
};

const clean = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** 0 is A, 26 is AA. */
export const letters = (index: number): string =>
  (index >= 26 ? letters(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + (index % 26));

/** Excel counts the days since 1900, in Manila time here. Whole minutes, as we show them. */
const excelDate = (date: Date) => Date.parse(`${toManila(date)}Z`) / 86_400_000 + 25_569;

const styles = { normal: 0, head: 1, money: 2, date: 3 };

function cellXml(at: string, value: Cell, money?: boolean) {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date) return `<c r="${at}" s="${styles.date}"><v>${excelDate(value)}</v></c>`;
  if (typeof value === "number") return `<c r="${at}" s="${money ? styles.money : styles.normal}"><v>${value}</v></c>`;
  return `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${clean(value)}</t></is></c>`;
}

const start = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const links = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function sheetXml({ columns, rows }: Sheet) {
  const head = columns
    .map(({ title }, i) => `<c r="${letters(i)}1" s="${styles.head}" t="inlineStr"><is><t>${clean(title)}</t></is></c>`)
    .join("");
  const body = rows.map(
    (row, r) => `<row r="${r + 2}">${row.map((value, i) => cellXml(`${letters(i)}${r + 2}`, value, columns[i].money)).join("")}</row>`,
  );
  return (
    `${start}<worksheet ${main}>` +
    // the titles stay on top while scrolling
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${columns.map(({ width = 14 }, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData><row r="1">${head}</row>${body.join("")}</sheetData></worksheet>`
  );
}

const stylesXml =
  `${start}<styleSheet ${main}>` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="mmm d, yyyy h:mm AM/PM"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  "<borders count=\"1\"><border><left/><right/><top/><bottom/><diagonal/></border></borders>" +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export function excelFile(sheets: Sheet[]) {
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const each = (write: (sheet: Sheet, number: number) => string) => sheets.map((sheet, i) => write(sheet, i + 1)).join("");
  return zip([
    [
      "[Content_Types].xml",
      `${start}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${type}.worksheet+xml"/>`)}</Types>`,
    ],
    [
      "_rels/.rels",
      `${start}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${links}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${start}<workbook ${main} xmlns:r="${links}"><sheets>${each(({ name }, n) => `<sheet name="${clean(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${start}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${links}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${links}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", stylesXml],
    ...sheets.map((sheet, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)]),
  ]);
}

/** A plain zip file. */
function zip(files: [name: string, text: string][]) {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text);
    const packed = deflateRawSync(data);
    const title = Buffer.from(name);
    const info = Buffer.alloc(26); // the same in both places a zip names a file
    info.writeUInt16LE(20, 0);
    info.writeUInt16LE(0x0800, 2);
    info.writeUInt16LE(8, 4);
    info.writeUInt16LE(0x21, 8); // Jan 1, 1980: a zip needs some date
    info.writeUInt32LE(crc32(data), 10);
    info.writeUInt32LE(packed.length, 14);
    info.writeUInt32LE(data.length, 18);
    info.writeUInt16LE(title.length, 22);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), info, title, packed);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    list.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), info, place, title);
    at += 30 + title.length + packed.length;
  }
  const listed = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(listed.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, listed, end]);
}
