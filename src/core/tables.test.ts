import { describe, expect, test } from "vitest";
import { applyEdit } from "./commands.ts";
import { showCursor } from "./cursorNotation.ts";
import {
  addTableColumn,
  addTableRow,
  deleteTableColumn,
  deleteTableRow,
  formatTable,
  insertTable,
  tableNextCell,
  tablePreviousCell,
  type TableCommand,
} from "./tables.ts";

/** Tables are full of pipes, so `‸` marks the cursor here instead of `|`. */
function press(command: TableCommand, marked: string): string {
  const cursor = marked.indexOf("‸");
  const doc = marked.replace("‸", "");
  const edit = command(doc, { from: cursor, to: cursor });
  if (!edit) return "not in a table";
  return showCursor(applyEdit(doc, edit), edit.selection);
}

const table = `| a | b |
|---|---|
| 1 | 2 |`;

describe("insertTable", () => {
  test("inserts a header, delimiter, and body rows, selecting the first header", () => {
    expect(press(insertTable(3, 2), "Intro‸")).toMatchInlineSnapshot(`
      "Intro

      | {Column 1} | Column 2 |
      | -------- | -------- |
      |          |          |
      |          |          |"
    `);
  });

  test("goes after the current line, separated by blank lines", () => {
    expect(press(insertTable(2, 2), "be‸fore\nafter")).toMatchInlineSnapshot(`
      "before

      | {Column 1} | Column 2 |
      | -------- | -------- |
      |          |          |

      after"
    `);
  });

  test("goes after the table the cursor is in", () => {
    expect(press(insertTable(2, 1), table.replace("1", "1‸"))).toMatchInlineSnapshot(`
      "| a | b |
      |---|---|
      | 1 | 2 |

      | {Column 1} |
      | -------- |
      |          |"
    `);
  });

  test("uses an empty line as is", () => {
    expect(press(insertTable(2, 1), "above\n\n‸\n\nbelow")).toMatchInlineSnapshot(`
      "above

      | {Column 1} |
      | -------- |
      |          |

      below"
    `);
  });
});

describe("tableNextCell", () => {
  test("selects the next cell's content", () => {
    expect(press(tableNextCell, table.replace("a", "a‸"))).toMatchInlineSnapshot(`
      "| a   | {b}   |
      | --- | --- |
      | 1   | 2   |"
    `);
  });

  test("wraps to the next row", () => {
    expect(press(tableNextCell, table.replace("b", "b‸"))).toMatchInlineSnapshot(`
      "| a   | b   |
      | --- | --- |
      | {1}   | 2   |"
    `);
  });

  test("adds a row after the last cell", () => {
    expect(press(tableNextCell, table.replace("2", "2‸"))).toMatchInlineSnapshot(`
      "| a   | b   |
      | --- | --- |
      | 1   | 2   |
      | |    |     |"
    `);
  });

  test("aligns the table as it moves", () => {
    expect(press(tableNextCell, "|name‸|x|\n|-|-:|\n|longer| 1 |")).toMatchInlineSnapshot(`
      "| name   |   {x} |
      | ------ | --: |
      | longer |   1 |"
    `);
  });

  test("does nothing outside a table", () => {
    expect(press(tableNextCell, "text‸\n\n" + table)).toBe("not in a table");
  });
});

describe("tablePreviousCell", () => {
  test("wraps to the end of the previous row", () => {
    expect(press(tablePreviousCell, table.replace("1", "1‸"))).toMatchInlineSnapshot(`
      "| a   | {b}   |
      | --- | --- |
      | 1   | 2   |"
    `);
  });

  test("stays in the first cell", () => {
    expect(press(tablePreviousCell, table.replace("a", "a‸"))).toMatchInlineSnapshot(`
      "| {a}   | b   |
      | --- | --- |
      | 1   | 2   |"
    `);
  });
});

describe("rows and columns", () => {
  test("adds a row below the cursor", () => {
    expect(press(addTableRow, table.replace("a", "a‸"))).toMatchInlineSnapshot(`
      "| a   | b   |
      | --- | --- |
      | |    |     |
      | 1   | 2   |"
    `);
  });

  test("deletes the cursor's row", () => {
    expect(press(deleteTableRow, table.replace("1", "1‸"))).toMatchInlineSnapshot(`
      "| {a}   | b   |
      | --- | --- |"
    `);
  });

  test("keeps the header row", () => {
    expect(press(deleteTableRow, table.replace("a", "a‸"))).toBe("not in a table");
  });

  test("adds a column right of the cursor", () => {
    expect(press(addTableColumn, table.replace("a", "a‸"))).toMatchInlineSnapshot(`
      "| a   | |    | b   |
      | --- | --- | --- |
      | 1   |     | 2   |"
    `);
  });

  test("deletes the cursor's column", () => {
    expect(press(deleteTableColumn, table.replace("a", "a‸"))).toMatchInlineSnapshot(`
      "| {b}   |
      | --- |
      | 2   |"
    `);
  });
});

describe("formatTable", () => {
  test("pads cells to their column's width, respecting alignment", () => {
    expect(press(formatTable, "|Left‸|Center|Right|\n|:-|:-:|-:|\n|a|b|c|\n|long text|x|yy|")).toMatchInlineSnapshot(`
      "| Left|      | Center | Right |
      | :-------- | :----: | ----: |
      | a         |   b    |     c |
      | long text |   x    |    yy |"
    `);
  });

  test("keeps the cursor in its cell", () => {
    expect(press(formatTable, "|abc|d|\n|-|-|\n|x|a‸b|cd|")).toMatchInlineSnapshot(`
      "| abc | d   |     |
      | --- | --- | --- |
      | x   | a|b  | cd  |"
    `);
  });

  test("keeps the prefix of tables in block quotes", () => {
    expect(press(formatTable, "> |a‸|b|\n> |-|-|\n> |1|2|")).toMatchInlineSnapshot(`
      "> | a|   | b   |
      > | --- | --- |
      > | 1   | 2   |"
    `);
  });

  test("keeps escaped pipes inside cells", () => {
    expect(press(formatTable, "|a\\|b‸|c|\n|-|-|")).toMatchInlineSnapshot(`
      "| a\\|b| | c   |
      | ---- | --- |"
    `);
  });
});
