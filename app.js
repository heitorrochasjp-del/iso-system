const CONFIG = {
  API_URL: "",
  SCHOOL_NAME: "ISO Centro Educacional",
};

const STORAGE_KEYS = {
  classes: "iso_classes",
  attendance: "iso_attendance",
};

const state = {
  classes: [],
  attendance: [],
  newStudents: [],
  currentAttendance: {},
  selectedClassId: "",
};

const els = {};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  cacheElements();
  bindEvents();
  fillMonths();
  setDefaultDates();
  await loadData();
  renderAll();
}

function cacheElements() {
  document.querySelectorAll("[id]").forEach((element) => {
    els[element.id] = element;
  });
}

function bindEvents() {
  document.querySelectorAll("[data-screen]").forEach((button) => {
    button.addEventListener("click", () => showScreen(button.dataset.screen));
  });

  els.addStudentButton.addEventListener("click", addStudent);
  els.studentName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addStudent();
    }
  });

  els.classForm.addEventListener("submit", saveClass);
  els.clearClassForm.addEventListener("click", clearClassForm);
  els.attendanceClass.addEventListener("change", handleClassSelection);
  els.attendanceDate.addEventListener("change", resetAttendanceForSelectedDate);
  els.attendanceForm.addEventListener("submit", saveAttendance);
  els.downloadAttendance.addEventListener("click", downloadCurrentAttendance);
  els.reportForm.addEventListener("submit", handleReportDownload);
  els.previewReport.addEventListener("click", previewReport);
  els.clearReport.addEventListener("click", clearReport);
}

function setDefaultDates() {
  const today = new Date();
  els.attendanceDate.value = toDateInput(today);
  els.reportMonth.value = String(today.getMonth() + 1);
  els.reportYear.value = String(today.getFullYear());
}

function fillMonths() {
  const months = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];

  els.reportMonth.innerHTML = months
    .map((month, index) => `<option value="${index + 1}">${month}</option>`)
    .join("");
}

async function loadData() {
  try {
    if (CONFIG.API_URL) {
      const data = await apiRequest("listAll");
      state.classes = data.classes || [];
      state.attendance = data.attendance || [];
      els.connectionStatus.textContent = "Conectado ao Sheets";
      return;
    }
  } catch (error) {
    notify(`Não foi possível carregar o Google Sheets. Usando modo local.`);
  }

  state.classes = readStorage(STORAGE_KEYS.classes);
  state.attendance = readStorage(STORAGE_KEYS.attendance);
  els.connectionStatus.textContent = "Modo local";
}

async function persistData() {
  if (!CONFIG.API_URL) {
    writeStorage(STORAGE_KEYS.classes, state.classes);
    writeStorage(STORAGE_KEYS.attendance, state.attendance);
  }
}

async function apiRequest(action, payload = {}) {
  const response = await fetch(CONFIG.API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  });

  const data = await response.json();
  if (!data.ok) {
    throw new Error(data.error || "Erro no servidor");
  }
  return data;
}

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function showScreen(screenName) {
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.classList.toggle("active", screen.id === `screen-${screenName}`);
  });

  document.querySelectorAll(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.screen === screenName);
  });
}

function addStudent() {
  const name = normalizeName(els.studentName.value);
  if (!name) {
    notify("Digite o nome do aluno.");
    return;
  }

  if (state.newStudents.some((student) => student.toLowerCase() === name.toLowerCase())) {
    notify("Esse aluno já foi adicionado.");
    return;
  }

  state.newStudents.push(name);
  els.studentName.value = "";
  renderNewStudents();
}

async function saveClass(event) {
  event.preventDefault();
  const name = normalizeName(els.className.value);

  if (!name) {
    notify("Informe o nome da turma.");
    return;
  }

  if (state.newStudents.length === 0) {
    notify("Adicione pelo menos um aluno.");
    return;
  }

  const classData = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    nome: name,
    alunos: [...state.newStudents],
  };

  try {
    if (CONFIG.API_URL) {
      const result = await apiRequest("saveClass", { classData });
      classData.id = result.classData.id;
    }
    state.classes.push(classData);
    await persistData();
    clearClassForm();
    renderAll();
    notify("Turma salva com sucesso.");
  } catch (error) {
    notify(`Erro ao salvar turma: ${error.message}`);
  }
}

function clearClassForm() {
  els.className.value = "";
  els.studentName.value = "";
  state.newStudents = [];
  renderNewStudents();
}

function removeNewStudent(index) {
  state.newStudents.splice(index, 1);
  renderNewStudents();
}

async function deleteClass(classId) {
  const turma = state.classes.find((item) => item.id === classId);
  if (!turma) return;

  const canDelete = window.confirm(`Apagar a turma "${turma.nome}" e as chamadas dela?`);
  if (!canDelete) return;

  try {
    if (CONFIG.API_URL) {
      await apiRequest("deleteClass", { classId });
    }

    state.classes = state.classes.filter((item) => item.id !== classId);
    state.attendance = state.attendance.filter((item) => item.turmaId !== classId);

    if (els.attendanceClass.value === classId) {
      els.attendanceClass.value = "";
      state.currentAttendance = {};
      els.attendanceNotes.value = "";
    }

    await persistData();
    renderAll();
    notify("Turma apagada com sucesso.");
  } catch (error) {
    notify(`Erro ao apagar turma: ${error.message}`);
  }
}

function handleClassSelection() {
  state.selectedClassId = els.attendanceClass.value;
  state.currentAttendance = {};
  renderAttendanceList();
}

function resetAttendanceForSelectedDate() {
  state.currentAttendance = {};
  els.attendanceNotes.value = "";
  renderAttendanceList();
}

function markAttendance(student, status) {
  state.currentAttendance[student] = status;
  renderAttendanceList();
}

async function saveAttendance(event) {
  event.preventDefault();
  const record = buildCurrentAttendanceRecord();
  if (!record) return;

  const existingIndex = state.attendance.findIndex(
    (item) => item.data === record.data && item.turmaId === record.turmaId
  );

  try {
    if (CONFIG.API_URL) {
      await apiRequest("saveAttendance", { attendanceData: record });
    }

    if (existingIndex >= 0) {
      state.attendance[existingIndex] = record;
    } else {
      state.attendance.push(record);
    }

    await persistData();
    renderAll();
    notify("Chamada salva com sucesso.");
  } catch (error) {
    notify(`Erro ao salvar chamada: ${error.message}`);
  }
}

function buildCurrentAttendanceRecord() {
  const selectedClass = getSelectedClass();
  if (!selectedClass) {
    notify("Selecione uma turma.");
    return null;
  }

  const missing = selectedClass.alunos.filter((student) => !state.currentAttendance[student]);
  if (missing.length > 0) {
    notify("Marque todos os alunos antes de salvar.");
    return null;
  }

  return {
    id: `${els.attendanceDate.value}_${selectedClass.id}`,
    data: els.attendanceDate.value,
    turmaId: selectedClass.id,
    turma: selectedClass.nome,
    observacao: els.attendanceNotes.value.trim(),
    frequencia: { ...state.currentAttendance },
  };
}

function downloadCurrentAttendance() {
  const record = buildCurrentAttendanceRecord();
  if (!record) return;
  const text = formatAttendanceReport(record);
  downloadText(text, `chamada-${slugify(record.turma)}-${record.data}.txt`);
}

function handleReportDownload(event) {
  event.preventDefault();
  const report = buildGeneralReport();
  els.reportPreview.textContent = report;
  downloadText(report, `relatorio-geral-${els.reportYear.value}-${pad(els.reportMonth.value)}.txt`);
}

function previewReport() {
  els.reportPreview.textContent = buildGeneralReport();
}

function clearReport() {
  els.reportPreview.textContent = "A prévia do relatório aparecerá aqui.";
  notify("Relatório apagado da tela.");
}

function buildGeneralReport() {
  const month = Number(els.reportMonth.value);
  const year = Number(els.reportYear.value);
  const absenceLimit = Number(els.absenceLimit.value);
  const monthRecords = state.attendance.filter((record) => {
    const date = parseDate(record.data);
    return date && date.getMonth() + 1 === month && date.getFullYear() === year;
  });

  const totalStudents = state.classes.reduce((sum, item) => sum + item.alunos.length, 0);
  let totalPresence = 0;
  let totalAbsence = 0;
  const classSummaries = state.classes.map((classData) => {
    const records = monthRecords.filter(
      (record) => record.turmaId === classData.id || record.turma === classData.nome
    );
    const studentAbsences = Object.fromEntries(classData.alunos.map((student) => [student, 0]));
    const absenceDetails = [];
    let presences = 0;
    let absences = 0;

    records.forEach((record) => {
      classData.alunos.forEach((student) => {
        const status = record.frequencia[student];
        if (status === "Presente") presences += 1;
        if (status === "Faltou") {
          absences += 1;
          studentAbsences[student] = (studentAbsences[student] || 0) + 1;
          absenceDetails.push({
            student,
            date: record.data,
          });
        }
      });
    });

    totalPresence += presences;
    totalAbsence += absences;

    return {
      classData,
      lessons: unique(records.map((record) => record.data)).length,
      presences,
      absences,
      absenceDetails: absenceDetails.sort((a, b) => a.date.localeCompare(b.date) || a.student.localeCompare(b.student)),
      excessiveAbsences: Object.entries(studentAbsences)
        .filter(([, total]) => total >= absenceLimit)
        .sort((a, b) => b[1] - a[1]),
    };
  });

  const totalMarks = totalPresence + totalAbsence;
  const generalPresenceRate = totalMarks ? Math.round((totalPresence / totalMarks) * 100) : 0;
  const monthName = els.reportMonth.options[els.reportMonth.selectedIndex].text;
  const mostAbsentClass = [...classSummaries]
    .filter((summary) => summary.presences + summary.absences > 0)
    .sort((a, b) => percentage(b.absences, b.presences + b.absences) - percentage(a.absences, a.presences + a.absences))[0];

  const lines = [
    "====================================",
    "   RELATÓRIO GERAL DE FREQUÊNCIA",
    `   ${CONFIG.SCHOOL_NAME}`,
    `   Período: ${monthName}/${year}`,
    `   Gerado em: ${formatDateTime(new Date())}`,
    "====================================",
    "",
    "RESUMO GERAL",
    "------------------------------------",
    `Total de turmas: ${state.classes.length}`,
    `Total de alunos: ${totalStudents}`,
    `Chamadas no mês: ${monthRecords.length}`,
    `Média de presença geral: ${generalPresenceRate}%`,
    "",
    "====================================",
    "RELATÓRIO POR TURMA",
    "====================================",
    "",
  ];

  classSummaries.forEach((summary) => {
    const marks = summary.presences + summary.absences;
    const presenceRate = marks ? Math.round((summary.presences / marks) * 100) : 0;
    const absenceRate = marks ? Math.round((summary.absences / marks) * 100) : 0;

    lines.push(
      `TURMA: ${summary.classData.nome.toUpperCase()}`,
      "------------------------------------",
      `Total de alunos: ${summary.classData.alunos.length}`,
      `Aulas no mês: ${summary.lessons}`,
      `Presenças: ${summary.presences} (${presenceRate}%)`,
      `Faltas: ${summary.absences} (${absenceRate}%)`,
      "",
      "Faltas por data:"
    );

    if (summary.absenceDetails.length === 0) {
      lines.push("  Nenhuma falta registrada no período.");
    } else {
      summary.absenceDetails.forEach((absence) => {
        lines.push(`  - ${formatDate(absence.date)}: ${absence.student}`);
      });
    }

    lines.push(
      "",
      `Lista de faltosos (${absenceLimit} ou mais faltas):`
    );

    if (summary.excessiveAbsences.length === 0) {
      lines.push("  Nenhum aluno com faltas excessivas.");
    } else {
      summary.excessiveAbsences.forEach(([student, total]) => {
        lines.push(`  - ${student} (${total} faltas)`);
      });
    }

    lines.push("------------------------------------", "");
  });

  lines.push("RECOMENDAÇÕES:");
  if (mostAbsentClass) {
    lines.push(`- ${mostAbsentClass.classData.nome} tem o maior índice de faltas no período.`);
  } else {
    lines.push("- Ainda não há chamadas registradas no período.");
  }
  lines.push("- Entrar em contato com responsáveis dos alunos com faltas excessivas.");
  lines.push("", "Relatório gerado pelo Sistema ISO");

  return lines.join("\n");
}

function formatAttendanceReport(record) {
  const present = Object.entries(record.frequencia).filter(([, status]) => status === "Presente");
  const absent = Object.entries(record.frequencia).filter(([, status]) => status === "Faltou");

  const lines = [
    "====================================",
    "   RELATÓRIO DE CHAMADA",
    `   ${CONFIG.SCHOOL_NAME}`,
    "====================================",
    "",
    `Turma: ${record.turma}`,
    `Data: ${formatDate(record.data)}`,
    `Presentes: ${present.length}`,
    `Faltas: ${absent.length}`,
    "",
    "FREQUÊNCIA",
    "------------------------------------",
  ];

  Object.entries(record.frequencia).forEach(([student, status]) => {
    lines.push(`${student}: ${status}`);
  });

  if (record.observacao) {
    lines.push("", "OBSERVAÇÃO", "------------------------------------", record.observacao);
  }

  return lines.join("\n");
}

function renderAll() {
  renderNewStudents();
  renderSavedClasses();
  renderClassOptions();
  renderAttendanceList();
  renderDashboard();
}

function renderNewStudents() {
  els.newClassStudents.innerHTML = state.newStudents
    .map(
      (student, index) => `
        <li class="student-item">
          <span>${escapeHtml(student)}</span>
          <button class="remove-button" type="button" aria-label="Remover ${escapeHtml(student)}" data-remove-student="${index}">×</button>
        </li>
      `
    )
    .join("");

  els.emptyStudentList.hidden = state.newStudents.length > 0;
  els.studentCounter.textContent = `${state.newStudents.length} ${state.newStudents.length === 1 ? "aluno" : "alunos"}`;

  document.querySelectorAll("[data-remove-student]").forEach((button) => {
    button.addEventListener("click", () => removeNewStudent(Number(button.dataset.removeStudent)));
  });
}

function renderSavedClasses() {
  els.savedClassCounter.textContent = `${state.classes.length} ${state.classes.length === 1 ? "turma" : "turmas"}`;

  if (state.classes.length === 0) {
    els.savedClasses.innerHTML = `<p class="empty-state">Nenhuma turma salva ainda.</p>`;
    return;
  }

  els.savedClasses.innerHTML = state.classes
    .map(
      (classData) => `
        <article class="class-item">
          <div>
            <strong>${escapeHtml(classData.nome)}</strong>
            <small>${classData.alunos.length} ${classData.alunos.length === 1 ? "aluno" : "alunos"}</small>
          </div>
          <div class="class-actions">
            <button class="secondary-button" type="button" data-start-attendance="${escapeHtml(classData.id)}">Fazer chamada</button>
            <button class="danger-button" type="button" data-delete-class="${escapeHtml(classData.id)}">Apagar</button>
          </div>
        </article>
      `
    )
    .join("");

  document.querySelectorAll("[data-start-attendance]").forEach((button) => {
    button.addEventListener("click", () => {
      showScreen("chamada");
      els.attendanceClass.value = button.dataset.startAttendance;
      handleClassSelection();
    });
  });

  document.querySelectorAll("[data-delete-class]").forEach((button) => {
    button.addEventListener("click", () => deleteClass(button.dataset.deleteClass));
  });
}

function renderClassOptions() {
  const currentValue = els.attendanceClass.value;
  els.attendanceClass.innerHTML = `<option value="">Selecione uma turma</option>`;
  state.classes.forEach((classData) => {
    const option = document.createElement("option");
    option.value = classData.id;
    option.textContent = classData.nome;
    els.attendanceClass.appendChild(option);
  });
  els.attendanceClass.value = currentValue;
}

function renderAttendanceList() {
  const selectedClass = getSelectedClass();
  els.attendanceList.innerHTML = "";

  if (!selectedClass) {
    els.emptyAttendanceList.hidden = false;
    updateAttendanceCounters(0, 0, 0);
    return;
  }

  const existing = state.attendance.find(
    (item) => item.data === els.attendanceDate.value && item.turmaId === selectedClass.id
  );

  if (existing && Object.keys(state.currentAttendance).length === 0) {
    state.currentAttendance = { ...existing.frequencia };
    els.attendanceNotes.value = existing.observacao || "";
  }

  els.emptyAttendanceList.hidden = true;
  els.attendanceList.innerHTML = selectedClass.alunos
    .map((student) => {
      const status = state.currentAttendance[student] || "";
      return `
        <article class="attendance-item">
          <strong>${escapeHtml(student)}</strong>
          <div class="attendance-actions">
            <button class="status-button present ${status === "Presente" ? "active" : ""}" type="button" data-status-student="${escapeHtml(student)}" data-status="Presente">Presente</button>
            <button class="status-button absent ${status === "Faltou" ? "active" : ""}" type="button" data-status-student="${escapeHtml(student)}" data-status="Faltou">Faltou</button>
          </div>
        </article>
      `;
    })
    .join("");

  document.querySelectorAll("[data-status-student]").forEach((button) => {
    button.addEventListener("click", () => markAttendance(button.dataset.statusStudent, button.dataset.status));
  });

  const present = Object.values(state.currentAttendance).filter((status) => status === "Presente").length;
  const absent = Object.values(state.currentAttendance).filter((status) => status === "Faltou").length;
  updateAttendanceCounters(present, absent, selectedClass.alunos.length - present - absent);
}

function renderDashboard() {
  els.metricTurmas.textContent = state.classes.length;
  els.metricAlunos.textContent = state.classes.reduce((sum, classData) => sum + classData.alunos.length, 0);
  els.metricChamadas.textContent = state.attendance.length;
}

function updateAttendanceCounters(present, absent, pending) {
  els.presentCount.textContent = present;
  els.absentCount.textContent = absent;
  els.pendingCount.textContent = Math.max(0, pending);
}

function getSelectedClass() {
  return state.classes.find((classData) => classData.id === els.attendanceClass.value);
}

function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function unique(values) {
  return [...new Set(values)];
}

function percentage(part, total) {
  return total ? (part / total) * 100 : 0;
}

function parseDate(value) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toDateInput(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function formatDate(value) {
  const date = parseDate(value);
  if (!date) return value;
  return date.toLocaleDateString("pt-BR");
}

function formatDateTime(date) {
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function notify(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(notify.timeout);
  notify.timeout = window.setTimeout(() => els.toast.classList.remove("show"), 3200);
}
