const SHEET_NAMES = {
  classes: "Turmas",
  attendance: "Chamadas",
};

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || "{}");
    const action = body.action;

    if (action === "listAll") {
      return jsonResponse({
        ok: true,
        classes: listClasses(),
        attendance: listAttendance(),
      });
    }

    if (action === "saveClass") {
      const classData = saveClass(body.classData);
      return jsonResponse({ ok: true, classData });
    }

    if (action === "saveAttendance") {
      const attendanceData = saveAttendance(body.attendanceData);
      return jsonResponse({ ok: true, attendanceData });
    }

    if (action === "deleteClass") {
      deleteClass(body.classId);
      return jsonResponse({ ok: true });
    }

    throw new Error("Ação inválida.");
  } catch (error) {
    return jsonResponse({ ok: false, error: error.message });
  }
}

function doGet() {
  return jsonResponse({
    ok: true,
    message: "API do Sistema ISO ativa.",
    classes: listClasses(),
    attendance: listAttendance(),
  });
}

function setupSheets() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const classesSheet = getOrCreateSheet(spreadsheet, SHEET_NAMES.classes);
  const attendanceSheet = getOrCreateSheet(spreadsheet, SHEET_NAMES.attendance);

  classesSheet.clear();
  classesSheet.appendRow(["id", "nome", "alunosJson", "criadoEm"]);

  attendanceSheet.clear();
  attendanceSheet.appendRow(["id", "data", "turmaId", "turma", "frequenciaJson", "observacao", "salvoEm"]);
}

function listClasses() {
  const sheet = getOrCreateSheet(SpreadsheetApp.getActiveSpreadsheet(), SHEET_NAMES.classes);
  const rows = getDataRows(sheet);

  return rows.map((row) => ({
    id: String(row[0]),
    nome: String(row[1]),
    alunos: safeJsonParse(row[2], []),
  }));
}

function listAttendance() {
  const sheet = getOrCreateSheet(SpreadsheetApp.getActiveSpreadsheet(), SHEET_NAMES.attendance);
  const rows = getDataRows(sheet);

  return rows.map((row) => ({
    id: String(row[0]),
    data: String(row[1]),
    turmaId: String(row[2]),
    turma: String(row[3]),
    frequencia: safeJsonParse(row[4], {}),
    observacao: String(row[5] || ""),
  }));
}

function saveClass(classData) {
  if (!classData || !classData.nome || !Array.isArray(classData.alunos) || classData.alunos.length === 0) {
    throw new Error("Dados da turma inválidos.");
  }

  const sheet = getOrCreateSheet(SpreadsheetApp.getActiveSpreadsheet(), SHEET_NAMES.classes);
  const data = {
    id: classData.id || Utilities.getUuid(),
    nome: String(classData.nome).trim(),
    alunos: classData.alunos.map((student) => String(student).trim()).filter(Boolean),
  };

  sheet.appendRow([data.id, data.nome, JSON.stringify(data.alunos), new Date()]);
  return data;
}

function saveAttendance(attendanceData) {
  if (!attendanceData || !attendanceData.data || !attendanceData.turmaId || !attendanceData.frequencia) {
    throw new Error("Dados da chamada inválidos.");
  }

  const sheet = getOrCreateSheet(SpreadsheetApp.getActiveSpreadsheet(), SHEET_NAMES.attendance);
  const id = attendanceData.id || `${attendanceData.data}_${attendanceData.turmaId}`;
  const rows = sheet.getDataRange().getValues();
  const existingRow = rows.findIndex((row, index) => index > 0 && String(row[0]) === String(id));
  const values = [
    id,
    attendanceData.data,
    attendanceData.turmaId,
    attendanceData.turma,
    JSON.stringify(attendanceData.frequencia),
    attendanceData.observacao || "",
    new Date(),
  ];

  if (existingRow >= 0) {
    sheet.getRange(existingRow + 1, 1, 1, values.length).setValues([values]);
  } else {
    sheet.appendRow(values);
  }

  return attendanceData;
}

function deleteClass(classId) {
  if (!classId) {
    throw new Error("Turma inválida.");
  }

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  deleteRowsByValue(getOrCreateSheet(spreadsheet, SHEET_NAMES.classes), 1, classId);
  deleteRowsByValue(getOrCreateSheet(spreadsheet, SHEET_NAMES.attendance), 3, classId);
}

function deleteRowsByValue(sheet, column, value) {
  const values = sheet.getDataRange().getValues();

  for (let row = values.length; row >= 2; row -= 1) {
    if (String(values[row - 1][column - 1]) === String(value)) {
      sheet.deleteRow(row);
    }
  }
}

function getOrCreateSheet(spreadsheet, name) {
  return spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
}

function getDataRows(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  return values.slice(1).filter((row) => row.some((cell) => cell !== ""));
}

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
