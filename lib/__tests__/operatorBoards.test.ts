/** UI-PERSONAL (OC-5): orden del selector del operativo, permiso de archivos y selección inicial. */
import { canUseFilesOn, initialOperatorBoard, orderOperatorBoards } from "../operatorBoards";

const boards = [{ id: "b1", name: "Torres del Sol" }, { id: "b2", name: "arboledas" }, { id: "b3", name: "Bosques" }, { id: "b4", name: "Zafiro" }];
const tasks = [{ boardId: "b4", status: "OPEN" }, { boardId: "b1", status: "DONE" }, { boardId: "b3", status: "ARCHIVED" }];

describe("orderOperatorBoards", () => {
  it("primero los que tienen tareas (no archivadas) y luego los demás, A–Z sin importar mayúsculas", () => {
    expect(orderOperatorBoards(boards, tasks).map((x) => [x.board.id, x.withTasks])).toEqual([
      ["b1", true], ["b4", true], ["b2", false], ["b3", false],
    ]);
  });
  it("sin tareas conocidas, todo A–Z", () => {
    expect(orderOperatorBoards(boards, null).map((x) => x.board.id)).toEqual(["b2", "b3", "b1", "b4"]);
  });
});

describe("canUseFilesOn", () => {
  it("solo donde tiene una tarea suya no archivada", () => {
    expect(canUseFilesOn("b4", tasks)).toBe(true);
    expect(canUseFilesOn("b1", tasks)).toBe(true);
    expect(canUseFilesOn("b3", tasks)).toBe(false);
    expect(canUseFilesOn("b2", tasks)).toBe(false);
    expect(canUseFilesOn("b2", [])).toBe(false);
  });
  it("si no se pudieron cargar las tareas, decide el servidor (true)", () => {
    expect(canUseFilesOn("b2", null)).toBe(true);
  });
});

describe("initialOperatorBoard", () => {
  it("?boardId → recordado → primero con tareas → primero A–Z; ignora ids que no existen", () => {
    expect(initialOperatorBoard(boards, tasks, "b3", "b2")).toBe("b3");
    expect(initialOperatorBoard(boards, tasks, "zz", "b2")).toBe("b2");
    expect(initialOperatorBoard(boards, tasks, null, "zz")).toBe("b1");
    expect(initialOperatorBoard(boards, [], null, null)).toBe("b2");
    expect(initialOperatorBoard([], tasks, "b1", "b1")).toBe("");
  });
});
