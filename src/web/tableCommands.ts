import { EditorSelection } from "@codemirror/state";
import {
  addTableColumn,
  addTableRow,
  deleteTableColumn,
  deleteTableRow,
  insertTable,
  tableNextCell,
  tablePreviousCell,
  type TableCommand,
} from "../core/tables.ts";
import { registerCommands } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

/** Registers table commands (insert table, Tab between cells, add/delete rows and columns). */
export function setupTableCommands(): void {
  registerCommands(
    { id: "tableNextCell", label: "Next table cell", group: "Table", key: "Tab", run: runTableCommand(tableNextCell) },
    {
      id: "tablePreviousCell",
      label: "Previous table cell",
      group: "Table",
      key: "Shift-Tab",
      run: runTableCommand(tablePreviousCell),
    },
    { id: "table", label: "Insert table", group: "Insert", key: "Mod-Alt-t", run: runTableCommand(insertTable(3, 3)) },
    { id: "tableAddRow", label: "Add row", group: "Table", run: runTableCommand(addTableRow) },
    { id: "tableAddColumn", label: "Add column", group: "Table", run: runTableCommand(addTableColumn) },
    { id: "tableDeleteRow", label: "Delete row", group: "Table", run: runTableCommand(deleteTableRow) },
    { id: "tableDeleteColumn", label: "Delete column", group: "Table", run: runTableCommand(deleteTableColumn) },
  );
}

function runTableCommand(command: TableCommand) {
  return ({ view }: AppContext) => {
    const { from, to } = view.state.selection.main;
    const edit = command(view.state.doc.toString(), { from, to });
    if (!edit) return false;
    view.dispatch({
      changes: edit.changes,
      selection: EditorSelection.single(edit.selection.from, edit.selection.to),
      scrollIntoView: true,
      userEvent: "input",
    });
    return true;
  };
}
