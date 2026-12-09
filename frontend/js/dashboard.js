const token = getToken();
let currentUser = getUser();

if (!token || !currentUser) {
  window.location.replace('/');
  throw new Error('Redirecting to portal login...');
}

renderLangButtons('langSwitcher');
document.getElementById('brandTitle').textContent = t('brand');

function flash(message, isError = false) {
  const box = document.getElementById('flashBox');
  const txt = document.getElementById('flashText');
  txt.textContent = message;
  box.className = isError
    ? 'mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800'
    : 'mb-4 flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-900';
}

window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.message) {
    flash(event.reason.message, true);
    event.preventDefault();
  }
});

function openMobileSidebar() {
  document.getElementById('sidebar').classList.remove('-translate-x-full');
  document.getElementById('sidebarOverlay')?.classList.remove('hidden');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.add('-translate-x-full');
  document.getElementById('sidebarOverlay')?.classList.add('hidden');
}

document.getElementById('openSidebar').onclick = openMobileSidebar;
document.getElementById('closeSidebar').onclick = closeMobileSidebar;
if (document.getElementById('sidebarOverlay')) {
  document.getElementById('sidebarOverlay').onclick = closeMobileSidebar;
}

// Notifications
async function loadNotifications() {
  try {
    const res = await apiRequest('/communication/notifications');
    const { notifications, unreadCount } = res.data;
    const badge = document.getElementById('notifCount');
    if (unreadCount > 0) {
      badge.textContent = unreadCount;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
    const list = document.getElementById('notifList');
    list.innerHTML = notifications.length
      ? notifications
          .slice(0, 12)
          .map(
            (n) => `<div class="rounded-xl p-2.5 ${n.isRead ? 'bg-slate-50 text-slate-600' : 'bg-teal-50 text-slate-900'}">
              <p class="font-bold">${escapeHtml(n.title)}</p>
              <p class="mt-0.5">${escapeHtml(n.message)}</p>
            </div>`
          )
          .join('')
      : '<p class="py-4 text-center text-slate-400">No notifications yet.</p>';
  } catch {
    // ignore
  }
}

document.getElementById('notifBtn').onclick = () => {
  document.getElementById('notifPanel').classList.toggle('hidden');
};
document.getElementById('markReadBtn').onclick = async () => {
  await apiRequest('/communication/notifications/all/read', { method: 'PATCH' });
  loadNotifications();
};

function showToast(title, message) {
  const wrap = document.getElementById('toastContainer');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast-in rounded-2xl border border-teal-200 bg-white p-3.5 shadow-xl';
  el.innerHTML = `<p class="text-xs font-extrabold text-teal-800">${escapeHtml(title)}</p><p class="mt-0.5 text-xs text-slate-600">${escapeHtml(message)}</p>`;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 5500);
}

if (typeof io !== 'undefined') {
  const socket = io(API_ORIGIN || undefined, { auth: { token } });
  socket.on('notification:new', (notif) => {
    loadNotifications();
    if (notif?.title) showToast(notif.title, notif.message || '');
  });
  socket.on('doubt:created', (d) => {
    if (currentUser.role === 'TEACHER') {
      showToast(`Question from ${d.studentName}`, d.title);
      if (activeTab === 'communication') renderTab();
    }
  });
  socket.on('doubt:replied', () => {
    if (activeTab === 'communication') renderTab();
  });
}

// Navigation & Role Tabs
const ROLE_TABS = {
  ADMIN: [
    { id: 'overview', label: 'Analytics & Overview' },
    { id: 'users', label: 'Users Management' },
    { id: 'schools', label: 'Schools Registry' },
    { id: 'curriculum', label: 'Subjects & Courses' },
    { id: 'communication', label: 'Announcements & Doubts' },
    { id: 'profile', label: 'My Profile' },
  ],
  TEACHER: [
    { id: 'overview', label: 'Class Insights' },
    { id: 'students', label: 'All Students' },
    { id: 'materials', label: 'Courses & Study Materials' },
    { id: 'exams', label: 'Examinations & Reports' },
    { id: 'assignments', label: 'Assignments & Grading' },
    { id: 'communication', label: 'Student Questions & Alerts' },
    { id: 'profile', label: 'My Profile' },
  ],
  STUDENT: [
    { id: 'overview', label: t('overview') },
    { id: 'courses', label: t('courses') },
    { id: 'exams', label: t('exams') },
    { id: 'assignments', label: t('assignments') },
    { id: 'communication', label: 'Ask Teacher & Alerts' },
    { id: 'ai', label: t('ai') },
    { id: 'profile', label: 'My Profile' },
  ],
};

let activeTab = 'overview';
let activeExamSession = null;
let examTimer = null;
let adminUserRoleFilter = '';
let teacherStudentClassFilter = '';
let teacherStudentSearch = '';
let studentCourseLang = '';
let studentCourseSearch = '';
let teacherExamQuestions = [
  { questionText: '', questionType: 'MCQ', optionsText: 'Option A, Option B, Option C, Option D', correctAnswer: '', marks: 5 },
];

function renderSidebar() {
  const tabs = ROLE_TABS[currentUser.role] || ROLE_TABS.STUDENT;
  const nav = document.getElementById('sidebarNav');
  nav.innerHTML = tabs
    .map(
      (tb) => `<button onclick="switchTab('${tb.id}')" class="flex w-full items-center rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
        activeTab === tb.id ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
      }">${escapeHtml(tb.label)}</button>`
    )
    .join('');
  const activeObj = tabs.find((x) => x.id === activeTab);
  document.getElementById('activeTabTitle').textContent = activeObj ? activeObj.label : 'Dashboard';
}

window.switchTab = function switchTab(tabId) {
  activeTab = tabId;
  renderSidebar();
  renderTab();
  closeMobileSidebar();
};

function statCard(title, value, subtitle = '') {
  return `<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
    <p class="text-xs font-bold uppercase text-slate-500">${escapeHtml(title)}</p>
    <p class="mt-2 text-3xl font-extrabold text-slate-900">${escapeHtml(value)}</p>
    ${subtitle ? `<p class="mt-1 text-xs text-slate-500">${escapeHtml(subtitle)}</p>` : ''}
  </div>`;
}

function barChartCard(title, items, labelKey, valKey, unit = '', maxVal = null) {
  const max = maxVal || Math.max(10, ...items.map((x) => Number(x[valKey] || 0)));
  return `<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
    <h3 class="mb-4 text-base font-bold">${escapeHtml(title)}</h3>
    ${
      items.length === 0
        ? '<p class="py-6 text-center text-sm text-slate-400">No data yet.</p>'
        : `<div class="space-y-3">${items
            .map((it) => {
              const v = Number(it[valKey] || 0);
              const pct = Math.min(100, Math.round((v / max) * 100));
              return `<div>
                <div class="mb-1 flex justify-between text-xs font-semibold">
                  <span>${escapeHtml(it[labelKey])}</span>
                  <span class="text-teal-700">${v}${unit}</span>
                </div>
                <div class="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div class="h-full rounded-full bg-teal-600" style="width:${pct}%"></div>
                </div>
              </div>`;
            })
            .join('')}</div>`
    }
  </div>`;
}

// ==================== ADMIN VIEWS ====================
async function renderAdminTab(container) {
  if (activeTab === 'overview') {
    const res = await apiRequest('/admin/analytics');
    const { summary, charts } = res.data;
    container.innerHTML = `
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        ${statCard('Total Students', summary.totalStudents, 'Classes 6–12')}
        ${statCard('Total Teachers', summary.totalTeachers, `${summary.totalSchools} Schools`)}
        ${statCard('Courses & Materials', summary.totalCourses, `${summary.materialsCount} Study Items`)}
        ${statCard('Exam Pass Rate', `${summary.passRate}%`, `Avg Score: ${summary.avgExamPercentage}%`)}
      </div>
      <div class="grid gap-6 lg:grid-cols-2">
        ${barChartCard('Students by Class (6–12)', charts.classDistribution, 'classLevel', 'students')}
        ${barChartCard('Materials by Language', charts.materialsByLanguage, 'language', 'count')}
      </div>`;
  } else if (activeTab === 'users') {
    const query = adminUserRoleFilter ? `&role=${adminUserRoleFilter}` : '';
    const res = await apiRequest(`/admin/users?limit=50${query}`);
    const users = res.data.items || [];
    container.innerHTML = `
      <form id="adminCreateUser" class="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-6">
        <input id="uName" required placeholder="Full Name" class="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        <input id="uEmail" type="email" required placeholder="Email" class="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        <select id="uRole" class="rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <option value="STUDENT">Student</option><option value="TEACHER">Teacher</option><option value="ADMIN">Admin</option>
        </select>
        <select id="uClass" class="rounded-xl border border-slate-200 px-3 py-2 text-sm">
          ${[6, 7, 8, 9, 10, 11, 12].map((c) => `<option value="${c}">Class ${c}</option>`).join('')}
        </select>
        <input id="uPass" type="password" placeholder="Password" class="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        <button class="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white">Add User</button>
      </form>
      <div class="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="font-bold">Platform Users (${users.length})</h3>
          <select id="adminRoleSelect" class="rounded-xl border px-3 py-1.5 text-xs font-bold">
            <option value="" ${adminUserRoleFilter === '' ? 'selected' : ''}>All Roles</option>
            <option value="STUDENT" ${adminUserRoleFilter === 'STUDENT' ? 'selected' : ''}>Students</option>
            <option value="TEACHER" ${adminUserRoleFilter === 'TEACHER' ? 'selected' : ''}>Teachers</option>
            <option value="ADMIN" ${adminUserRoleFilter === 'ADMIN' ? 'selected' : ''}>Admins</option>
          </select>
        </div>
        <table class="w-full text-left text-sm">
          <thead class="border-b text-xs uppercase text-slate-500"><tr><th class="py-2">Name</th><th>Email</th><th>Role</th><th>Status</th><th class="text-right">Actions</th></tr></thead>
          <tbody class="divide-y">${users
            .map(
              (u) => `<tr>
              <td class="py-2.5 font-semibold">${escapeHtml(u.fullName)}</td>
              <td>${escapeHtml(u.email)}</td>
              <td><span class="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold">${u.role}</span></td>
              <td>${u.isActive ? '<span class="text-emerald-700 font-bold text-xs">Active</span>' : '<span class="text-rose-600 font-bold text-xs">Inactive</span>'}</td>
              <td class="text-right space-x-2">
                <button onclick="adminToggleUser('${u.id}')" class="rounded border px-2 py-1 text-xs">Toggle</button>
                <button onclick="adminDeleteUser('${u.id}')" class="rounded border border-rose-200 px-2 py-1 text-xs text-rose-600">Delete</button>
              </td>
            </tr>`
            )
            .join('')}</tbody>
        </table>
      </div>`;
    document.getElementById('adminRoleSelect').onchange = (e) => {
      adminUserRoleFilter = e.target.value;
      renderTab();
    };
    document.getElementById('adminCreateUser').onsubmit = async (e) => {
      e.preventDefault();
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: document.getElementById('uName').value,
          email: document.getElementById('uEmail').value,
          role: document.getElementById('uRole').value,
          classLevel: Number(document.getElementById('uClass').value),
          password: document.getElementById('uPass').value || 'Nabha@1234',
        }),
      });
      flash('User created!');
      renderTab();
    };
  } else if (activeTab === 'schools') {
    const res = await apiRequest('/admin/schools?limit=50');
    const schools = res.data.items || [];
    container.innerHTML = `
      <form id="schoolForm" class="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-5">
        <input id="sName" required placeholder="School Name" class="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2" />
        <input id="sCode" required placeholder="Code (NBH-03)" class="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        <input id="sTown" required placeholder="Village/Town" class="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        <button class="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white">Register School</button>
      </form>
      <div class="grid gap-4 md:grid-cols-3">${schools
        .map(
          (s) => `<div class="rounded-2xl border border-slate-200 bg-white p-5">
          <span class="rounded bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">${escapeHtml(s.code)}</span>
          <h4 class="mt-2 font-bold">${escapeHtml(s.name)}</h4>
          <p class="text-xs text-slate-500">${escapeHtml(s.villageOrTown)}, ${escapeHtml(s.district)}</p>
          <p class="mt-3 text-xs font-semibold text-slate-600">${s._count?.students || 0} Students • ${s._count?.teachers || 0} Teachers</p>
        </div>`
        )
        .join('')}</div>`;
    document.getElementById('schoolForm').onsubmit = async (e) => {
      e.preventDefault();
      await apiRequest('/admin/schools', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('sName').value,
          code: document.getElementById('sCode').value,
          villageOrTown: document.getElementById('sTown').value,
        }),
      });
      flash('School registered!');
      renderTab();
    };
  } else if (activeTab === 'curriculum') {
    const [subRes, cRes, uRes] = await Promise.all([
      apiRequest('/admin/subjects'),
      apiRequest('/courses?limit=50'),
      apiRequest('/admin/users?role=TEACHER&limit=50'),
    ]);
    const subjects = subRes.data.subjects || [];
    const courses = cRes.data.items || [];
    const teachers = uRes.data.items || [];
    container.innerHTML = `
      <div class="grid gap-6 lg:grid-cols-2">
        <form id="subForm" class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 class="font-bold">Add Subject</h3>
          <div class="grid gap-2 sm:grid-cols-3">
            <input id="subName" required placeholder="Subject Name" class="rounded-xl border px-3 py-2 text-sm" />
            <input id="subCode" required placeholder="Code (MATH-09)" class="rounded-xl border px-3 py-2 text-sm" />
            <select id="subCls" class="rounded-xl border px-3 py-2 text-sm">
              ${[6, 7, 8, 9, 10, 11, 12].map((c) => `<option value="${c}">Class ${c}</option>`).join('')}
            </select>
          </div>
          <button class="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white">Create Subject</button>
        </form>
        <form id="crsForm" class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 class="font-bold">Create &amp; Assign Course</h3>
          <div class="grid gap-2 sm:grid-cols-2">
            <input id="cTitle" required placeholder="Course Title" class="rounded-xl border px-3 py-2 text-sm" />
            <input id="cCode" required placeholder="Course Code" class="rounded-xl border px-3 py-2 text-sm" />
            <select id="cSub" required class="rounded-xl border px-3 py-2 text-sm">
              <option value="">Select Subject</option>
              ${subjects.map((s) => `<option value="${s.id}">Class ${s.classLevel} - ${escapeHtml(s.name)}</option>`).join('')}
            </select>
            <select id="cTeacher" required class="rounded-xl border px-3 py-2 text-sm">
              <option value="">Assign Teacher</option>
              ${teachers.map((tc) => `<option value="${tc.id}">${escapeHtml(tc.fullName)}</option>`).join('')}
            </select>
          </div>
          <button class="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white">Assign Course</button>
        </form>
      </div>
      <div class="grid gap-4 md:grid-cols-3">${courses
        .map(
          (c) => `<div class="rounded-2xl border border-slate-200 bg-white p-4">
          <span class="rounded bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">Class ${c.classLevel} • ${c.language}</span>
          <h4 class="mt-2 font-bold">${escapeHtml(c.title)}</h4>
          <p class="text-xs text-slate-500">Teacher: ${escapeHtml(c.teacher?.user?.fullName || '—')}</p>
        </div>`
        )
        .join('')}</div>`;
    document.getElementById('subForm').onsubmit = async (e) => {
      e.preventDefault();
      await apiRequest('/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('subName').value,
          code: document.getElementById('subCode').value,
          classLevel: Number(document.getElementById('subCls').value),
        }),
      });
      flash('Subject added!');
      renderTab();
    };
    document.getElementById('crsForm').onsubmit = async (e) => {
      e.preventDefault();
      const sub = subjects.find((s) => s.id === document.getElementById('cSub').value);
      await apiRequest('/courses', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('cTitle').value,
          code: document.getElementById('cCode').value,
          subjectId: document.getElementById('cSub').value,
          teacherId: document.getElementById('cTeacher').value,
          classLevel: sub?.classLevel || 10,
        }),
      });
      flash('Course created and assigned!');
      renderTab();
    };
  } else if (activeTab === 'communication') {
    await renderCommunicationPanel(container, true);
  }
}

window.adminToggleUser = async (id) => {
  await apiRequest(`/admin/users/${id}/toggle-status`, { method: 'PATCH' });
  renderTab();
};
window.adminDeleteUser = async (id) => {
  await apiRequest(`/admin/users/${id}`, { method: 'DELETE' });
  renderTab();
};

// ==================== TEACHER VIEWS ====================
function renderTeacherQuestionRows() {
  const wrap = document.getElementById('tQuestionsWrap');
  if (!wrap) return;
  wrap.innerHTML = teacherExamQuestions
    .map(
      (q, idx) => `<div class="grid gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-6">
      <input onchange="updateTQ(${idx}, 'questionText', this.value)" value="${escapeHtml(q.questionText)}" required placeholder="Question ${idx + 1}" class="rounded-lg border bg-white px-3 py-1.5 text-sm sm:col-span-2" />
      <select onchange="updateTQ(${idx}, 'questionType', this.value)" class="rounded-lg border bg-white px-2 py-1.5 text-xs font-bold">
        <option value="MCQ" ${q.questionType === 'MCQ' ? 'selected' : ''}>MCQ</option>
        <option value="TRUE_FALSE" ${q.questionType === 'TRUE_FALSE' ? 'selected' : ''}>True / False</option>
        <option value="SHORT_ANSWER" ${q.questionType === 'SHORT_ANSWER' ? 'selected' : ''}>Short Answer</option>
      </select>
      <input onchange="updateTQ(${idx}, 'correctAnswer', this.value)" value="${escapeHtml(q.correctAnswer)}" required placeholder="Correct Answer" class="rounded-lg border bg-white px-3 py-1.5 text-sm" />
      <input type="number" min="1" onchange="updateTQ(${idx}, 'marks', Number(this.value))" value="${q.marks}" placeholder="Marks" class="rounded-lg border bg-white px-3 py-1.5 text-sm" />
      <button type="button" onclick="removeTQ(${idx})" class="rounded-lg border border-rose-200 bg-white px-2 py-1 text-xs font-bold text-rose-600">Remove</button>
      ${
        q.questionType === 'MCQ'
          ? `<input onchange="updateTQ(${idx}, 'optionsText', this.value)" value="${escapeHtml(q.optionsText)}" placeholder="Comma options (A, B, C, D)" class="rounded-lg border bg-white px-3 py-1.5 text-xs sm:col-span-6" />`
          : ''
      }
    </div>`
    )
    .join('');
}

window.updateTQ = (idx, key, val) => {
  teacherExamQuestions[idx][key] = val;
  if (key === 'questionType') renderTeacherQuestionRows();
};
window.addTQ = () => {
  teacherExamQuestions.push({
    questionText: '',
    questionType: 'MCQ',
    optionsText: 'Option A, Option B, Option C, Option D',
    correctAnswer: '',
    marks: 5,
  });
  renderTeacherQuestionRows();
};
window.removeTQ = (idx) => {
  if (teacherExamQuestions.length > 1) {
    teacherExamQuestions.splice(idx, 1);
    renderTeacherQuestionRows();
  }
};

async function renderTeacherTab(container) {
  if (activeTab === 'overview') {
    const [pRes, cRes, eRes] = await Promise.all([
      apiRequest('/progress/teacher'),
      apiRequest('/courses?mine=true&limit=50'),
      apiRequest('/exams?limit=50'),
    ]);
    const insights = pRes.data.studentInsights || [];
    container.innerHTML = `
      <div class="grid gap-4 sm:grid-cols-3">
        ${statCard('My Courses', (cRes.data.items || []).length)}
        ${statCard('Online Exams', (eRes.data.items || []).length)}
        ${statCard('Students Needing Support', insights.filter((i) => i.needsSupport).length, 'Completion < 30% or Score < 40%')}
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 class="mb-3 font-bold">Student Performance Tracker</h3>
        <div class="overflow-x-auto"><table class="w-full text-left text-sm">
          <thead class="border-b text-xs uppercase text-slate-500"><tr><th class="py-2">Student</th><th>Course</th><th>Progress</th><th>Avg Exam</th><th>Status</th></tr></thead>
          <tbody class="divide-y">${insights
            .map(
              (r) => `<tr>
              <td class="py-2 font-semibold">${escapeHtml(r.studentName)}</td>
              <td>${escapeHtml(r.courseTitle)}</td>
              <td class="font-bold text-teal-700">${r.progressPercent}%</td>
              <td>${r.averageExamScore !== null ? `${r.averageExamScore}%` : '—'}</td>
              <td><span class="rounded-full px-2 py-0.5 text-xs font-bold ${r.needsSupport ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${r.needsSupport ? 'Needs Support' : 'On Track'}</span></td>
            </tr>`
            )
            .join('')}</tbody>
        </table></div>
      </div>`;
  } else if (activeTab === 'students') {
    const params = new URLSearchParams();
    if (teacherStudentClassFilter) params.set('classLevel', teacherStudentClassFilter);
    if (teacherStudentSearch) params.set('search', teacherStudentSearch);
    const res = await apiRequest(`/progress/students/all?${params.toString()}`);
    const students = res.data.students || [];
    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h3 class="text-base font-bold">All Registered Students (${students.length})</h3>
          <p class="text-xs text-slate-500">Complete student directory across Classes 6–12</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <input id="tsSearch" value="${escapeHtml(teacherStudentSearch)}" placeholder="Search name, email, roll..." class="rounded-xl border px-3 py-1.5 text-xs" />
          <select id="tsClass" class="rounded-xl border px-3 py-1.5 text-xs font-bold">
            <option value="" ${teacherStudentClassFilter === '' ? 'selected' : ''}>All Classes (6–12)</option>
            ${[6, 7, 8, 9, 10, 11, 12].map((c) => `<option value="${c}" ${String(teacherStudentClassFilter) === String(c) ? 'selected' : ''}>Class ${c}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        ${
          students.length === 0
            ? '<p class="py-8 text-center text-sm text-slate-400">No students match your filter.</p>'
            : `<table class="w-full text-left text-sm">
              <thead class="border-b text-xs uppercase text-slate-500">
                <tr><th class="py-2">Student</th><th>Class / Roll</th><th>School</th><th>Courses</th><th>Lessons</th><th>Avg Score</th><th>Status</th></tr>
              </thead>
              <tbody class="divide-y">${students
                .map(
                  (st) => `<tr>
                  <td class="py-3"><p class="font-bold text-slate-900">${escapeHtml(st.fullName)}</p><p class="text-xs text-slate-500">${escapeHtml(st.email)}</p></td>
                  <td class="text-xs font-semibold">Class ${st.classLevel} • ${escapeHtml(st.rollNumber)}</td>
                  <td class="text-xs text-slate-600">${escapeHtml(st.schoolName)}</td>
                  <td class="text-xs font-bold">${st.enrolledCourses} (${st.avgCourseProgress}%)</td>
                  <td class="text-xs">${st.completedLessons}</td>
                  <td class="text-xs font-bold text-teal-700">${st.avgExamScore !== null ? `${st.avgExamScore}%` : '—'}</td>
                  <td><span class="rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.needsSupport ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${st.needsSupport ? 'Needs Support' : 'Active'}</span></td>
                </tr>`
                )
                .join('')}</tbody>
            </table>`
        }
      </div>`;
    document.getElementById('tsClass').onchange = (e) => {
      teacherStudentClassFilter = e.target.value;
      renderTab();
    };
    document.getElementById('tsSearch').onchange = (e) => {
      teacherStudentSearch = e.target.value.trim();
      renderTab();
    };
  } else if (activeTab === 'materials') {
    const [cRes, sRes, mRes] = await Promise.all([
      apiRequest('/courses?mine=true&limit=50'),
      apiRequest('/admin/subjects'),
      apiRequest('/materials?limit=50'),
    ]);
    const courses = cRes.data.items || [];
    const subjects = sRes.data.subjects || [];
    const materials = mRes.data.items || [];
    container.innerHTML = `
      <div class="grid gap-6 lg:grid-cols-2">
        <form id="tCourseForm" class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 class="font-bold">Create Course</h3>
          <div class="grid gap-2 sm:grid-cols-2">
            <input id="tcTitle" required placeholder="Course Title" class="rounded-xl border px-3 py-2 text-sm" />
            <input id="tcCode" required placeholder="Code (SCI-10)" class="rounded-xl border px-3 py-2 text-sm" />
            <select id="tcSub" required class="rounded-xl border px-3 py-2 text-sm">
              <option value="">Select Subject</option>
              ${subjects.map((s) => `<option value="${s.id}">Class ${s.classLevel} - ${escapeHtml(s.name)}</option>`).join('')}
            </select>
            <select id="tcLang" class="rounded-xl border px-3 py-2 text-sm"><option value="EN">English</option><option value="PA">Punjabi</option><option value="HI">Hindi</option></select>
          </div>
          <button class="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white">Create Course</button>
        </form>
        <form id="tMatForm" class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 class="font-bold">Upload Study Material</h3>
          <div class="grid gap-2 sm:grid-cols-2">
            <select id="tmCourse" required class="rounded-xl border px-3 py-2 text-sm">
              <option value="">Select Course</option>
              ${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}
            </select>
            <input id="tmTitle" required placeholder="Material Title" class="rounded-xl border px-3 py-2 text-sm" />
            <input id="tmChap" required placeholder="Chapter Title" class="rounded-xl border px-3 py-2 text-sm" />
            <div class="flex gap-2">
              <select id="tmType" class="w-1/2 rounded-xl border px-2 py-2 text-sm"><option value="NOTES">Notes</option><option value="PDF">PDF</option><option value="VIDEO">Video</option><option value="IMAGE">Diagram</option><option value="ACTIVITY">Activity</option></select>
              <select id="tmLang" class="w-1/2 rounded-xl border px-2 py-2 text-sm"><option value="EN">EN</option><option value="PA">PA</option><option value="HI">HI</option></select>
            </div>
          </div>
          <input id="tmUrl" placeholder="External / Video URL (optional)" class="w-full rounded-xl border px-3 py-2 text-sm" />
          <textarea id="tmText" rows="2" placeholder="Text summary for Gemini AI RAG..." class="w-full rounded-xl border px-3 py-2 text-sm"></textarea>
          <div class="flex items-center justify-between gap-2">
            <input id="tmFile" type="file" class="text-xs" />
            <button class="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white">Upload Material</button>
          </div>
        </form>
      </div>
      <div class="grid gap-4 md:grid-cols-3">${materials
        .map(
          (m) => `<div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="flex items-center justify-between">
            <span class="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">${m.materialType} • ${m.language}</span>
            <button onclick="deleteMaterial('${m._id}')" class="text-xs font-bold text-rose-600 hover:underline">Delete</button>
          </div>
          <h4 class="mt-2 font-bold">${escapeHtml(m.title)}</h4>
          <p class="text-xs text-slate-500">Ch. ${m.chapterNumber}: ${escapeHtml(m.chapterTitle)}</p>
          ${m.fileUrl ? `<a href="${escapeHtml(`${API_ORIGIN}${m.fileUrl}`)}" target="_blank" class="mt-2 inline-block text-xs font-bold text-teal-700 hover:underline">View File</a>` : ''}
        </div>`
        )
        .join('')}</div>`;
    document.getElementById('tCourseForm').onsubmit = async (e) => {
      e.preventDefault();
      const sub = subjects.find((s) => s.id === document.getElementById('tcSub').value);
      await apiRequest('/courses', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('tcTitle').value,
          code: document.getElementById('tcCode').value,
          subjectId: document.getElementById('tcSub').value,
          classLevel: sub?.classLevel || 10,
          language: document.getElementById('tcLang').value,
        }),
      });
      flash('Course created!');
      renderTab();
    };
    document.getElementById('tMatForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData();
      fd.append('courseId', document.getElementById('tmCourse').value);
      fd.append('title', document.getElementById('tmTitle').value);
      fd.append('chapterTitle', document.getElementById('tmChap').value);
      fd.append('materialType', document.getElementById('tmType').value);
      fd.append('language', document.getElementById('tmLang').value);
      fd.append('externalUrl', document.getElementById('tmUrl').value);
      fd.append('textContent', document.getElementById('tmText').value);
      const f = document.getElementById('tmFile').files[0];
      if (f) fd.append('file', f);
      await apiRequest('/materials', { method: 'POST', body: fd });
      flash('Material uploaded!');
      renderTab();
    };
  } else if (activeTab === 'exams') {
    const [cRes, eRes] = await Promise.all([apiRequest('/courses?mine=true&limit=50'), apiRequest('/exams?limit=50')]);
    const courses = cRes.data.items || [];
    const exams = eRes.data.items || [];
    container.innerHTML = `
      <form id="tExamForm" class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h3 class="font-bold">Create Online Exam (Auto-Evaluated)</h3>
        <div class="grid gap-2 sm:grid-cols-3">
          <select id="exCourse" required class="rounded-xl border px-3 py-2 text-sm">
            <option value="">Select Course</option>
            ${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}
          </select>
          <input id="exTitle" required placeholder="Exam Title" class="rounded-xl border px-3 py-2 text-sm" />
          <input id="exDur" type="number" value="20" min="5" placeholder="Duration (mins)" class="rounded-xl border px-3 py-2 text-sm" />
        </div>
        <div id="tQuestionsWrap" class="space-y-2"></div>
        <div class="flex gap-2">
          <button type="button" onclick="addTQ()" class="rounded-xl border px-4 py-2 text-xs font-bold">+ Add Question</button>
          <button class="rounded-xl bg-teal-700 px-5 py-2 text-xs font-bold text-white">Publish Exam</button>
        </div>
      </form>
      <div class="grid gap-6 lg:grid-cols-2">
        <div class="space-y-2 rounded-2xl border bg-white p-5">
          <h3 class="font-bold">Published Exams</h3>
          ${exams
            .map(
              (ex) => `<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
              <div><p class="font-bold">${escapeHtml(ex.title)}</p><p class="text-xs text-slate-500">${ex.durationMinutes} mins • ${ex.totalMarks} Marks • ${ex.isPublished ? 'Pushed' : 'Draft'}</p></div>
              <div class="flex flex-wrap gap-1.5">
                <button onclick="pushExam('${ex.id}')" class="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100">Push Exam</button>
                <button onclick="viewExamReport('${ex.id}')" class="rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100">Marks / Results</button>
                <button onclick="deleteExam('${ex.id}')" class="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-600">Delete</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
        <div id="examReportBox" class="rounded-2xl border bg-white p-5"><p class="text-sm text-slate-400">Select an exam to view student results.</p></div>
      </div>`;
    renderTeacherQuestionRows();
    document.getElementById('tExamForm').onsubmit = async (e) => {
      e.preventDefault();
      const formatted = teacherExamQuestions.map((q) => ({
        questionText: q.questionText,
        questionType: q.questionType,
        options:
          q.questionType === 'TRUE_FALSE'
            ? ['True', 'False']
            : q.questionType === 'MCQ'
            ? q.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
        correctAnswer: q.correctAnswer.trim(),
        marks: Number(q.marks || 1),
      }));
      const total = formatted.reduce((s, q) => s + q.marks, 0);
      await apiRequest('/exams', {
        method: 'POST',
        body: JSON.stringify({
          courseId: document.getElementById('exCourse').value,
          title: document.getElementById('exTitle').value,
          durationMinutes: Number(document.getElementById('exDur').value),
          passingMarks: Math.max(1, Math.ceil(total * 0.35)),
          questions: formatted,
        }),
      });
      teacherExamQuestions = [
        { questionText: '', questionType: 'MCQ', optionsText: 'Option A, Option B, Option C, Option D', correctAnswer: '', marks: 5 },
      ];
      flash('Examination published!');
      renderTab();
    };
  } else if (activeTab === 'assignments') {
    const [cRes, aRes] = await Promise.all([apiRequest('/courses?mine=true&limit=50'), apiRequest('/assignments?limit=50')]);
    const courses = cRes.data.items || [];
    const assignments = aRes.data.items || [];
    container.innerHTML = `
      <form id="tAsgForm" class="grid gap-3 rounded-2xl border bg-white p-5 sm:grid-cols-4">
        <select id="asgCourse" required class="rounded-xl border px-3 py-2 text-sm">
          <option value="">Select Course</option>
          ${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}
        </select>
        <input id="asgTitle" required placeholder="Assignment Title" class="rounded-xl border px-3 py-2 text-sm" />
        <input id="asgDue" type="date" required class="rounded-xl border px-3 py-2 text-sm" />
        <input id="asgMarks" type="number" value="25" class="rounded-xl border px-3 py-2 text-sm" />
        <textarea id="asgDesc" required rows="2" placeholder="Instructions..." class="rounded-xl border px-3 py-2 text-sm sm:col-span-3"></textarea>
        <button class="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white">Create Assignment</button>
      </form>
      <div class="grid gap-6 lg:grid-cols-2">
        <div class="space-y-2 rounded-2xl border bg-white p-5">
          <h3 class="font-bold">Assignments</h3>
          ${assignments
            .map(
              (a) => `<div class="flex items-center justify-between rounded-xl border p-3">
              <div><p class="font-bold">${escapeHtml(a.title)}</p><p class="text-xs text-slate-500">${a._count?.submissions || 0} submissions</p></div>
              <button onclick="viewSubmissions('${a.id}')" class="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">Evaluate</button>
            </div>`
            )
            .join('')}
        </div>
        <div id="submissionsBox" class="rounded-2xl border bg-white p-5"><p class="text-sm text-slate-400">Select an assignment to grade submissions.</p></div>
      </div>`;
    document.getElementById('tAsgForm').onsubmit = async (e) => {
      e.preventDefault();
      await apiRequest('/assignments', {
        method: 'POST',
        body: JSON.stringify({
          courseId: document.getElementById('asgCourse').value,
          title: document.getElementById('asgTitle').value,
          dueDate: document.getElementById('asgDue').value,
          maxMarks: Number(document.getElementById('asgMarks').value),
          description: document.getElementById('asgDesc').value,
        }),
      });
      flash('Assignment created!');
      renderTab();
    };
  } else if (activeTab === 'communication') {
    await renderCommunicationPanel(container, true);
  }
}

window.deleteMaterial = async (id) => {
  await apiRequest(`/materials/${id}`, { method: 'DELETE' });
  flash('Material deleted.');
  renderTab();
};

window.deleteExam = async (id) => {
  await apiRequest(`/exams/${id}`, { method: 'DELETE' });
  flash('Examination deleted.');
  renderTab();
};

window.pushExam = async (examId) => {
  const res = await apiRequest(`/exams/${examId}/push`, { method: 'POST' });
  flash(res.message || 'Exam pushed to students!');
  renderTab();
};

window.viewExamReport = async (examId) => {
  const res = await apiRequest(`/exams/${examId}/reports`);
  const box = document.getElementById('examReportBox');
  const maxMarks = res.data.exam.totalMarks;
  box.innerHTML = `<h3 class="mb-3 font-bold">${escapeHtml(res.data.exam.title)} (Max: ${maxMarks} Marks)</h3>` +
    (res.data.attempts.length
      ? res.data.attempts
          .map(
            (a) => `<div class="mb-3 rounded-xl border bg-slate-50 p-3 text-xs">
            <div class="flex justify-between">
              <span class="font-bold text-slate-900">${escapeHtml(a.student.user?.fullName || 'Student')}</span>
              <span class="font-bold ${a.isPassed ? 'text-emerald-700' : 'text-rose-600'}">${a.totalMarksObtained}/${maxMarks} (${a.percentage}%) • ${a.status}</span>
            </div>
            <div class="mt-2 flex flex-wrap gap-2">
              <input id="em_${a.id}" type="number" min="0" max="${maxMarks}" value="${a.totalMarksObtained}" placeholder="Marks" class="w-24 rounded-lg border bg-white px-2 py-1" />
              <input id="er_${a.id}" value="${escapeHtml(a.teacherRemarks || '')}" placeholder="Teacher remarks..." class="flex-1 rounded-lg border bg-white px-2 py-1" />
              <button onclick="uploadExamMarks('${a.id}', '${examId}')" class="rounded-lg bg-teal-700 px-3 py-1 font-bold text-white hover:bg-teal-800">Upload Marks</button>
            </div>
          </div>`
          )
          .join('')
      : '<p class="text-xs text-slate-400">No student attempts yet.</p>');
};

window.uploadExamMarks = async (attemptId, examId) => {
  const marks = Number(document.getElementById(`em_${attemptId}`).value || 0);
  const remarks = document.getElementById(`er_${attemptId}`).value;
  await apiRequest(`/exams/attempts/${attemptId}/grade`, {
    method: 'PUT',
    body: JSON.stringify({ totalMarksObtained: marks, teacherRemarks: remarks }),
  });
  flash('Student marks uploaded and notified!');
  viewExamReport(examId);
};

window.viewSubmissions = async (assignmentId) => {
  const res = await apiRequest(`/assignments/${assignmentId}/submissions`);
  const box = document.getElementById('submissionsBox');
  box.innerHTML = `<h3 class="mb-2 font-bold">Submissions</h3>` +
    (res.data.submissions.length
      ? res.data.submissions
          .map(
            (s) => `<div class="mb-3 rounded-xl border bg-slate-50 p-3 text-xs">
            <p class="font-bold">${escapeHtml(s.student.user?.fullName)} (${s.status})</p>
            ${s.submissionText ? `<p class="mt-1">${escapeHtml(s.submissionText)}</p>` : ''}
            ${s.fileUrl ? `<a href="${escapeHtml(`${API_ORIGIN}${s.fileUrl}`)}" target="_blank" class="mt-1 inline-block font-bold text-teal-700 underline">Download File</a>` : ''}
            <div class="mt-2 flex gap-2">
              <input id="gm_${s.id}" type="number" value="${s.marksObtained ?? ''}" placeholder="Marks" class="w-20 rounded border bg-white px-2 py-1" />
              <input id="gf_${s.id}" value="${escapeHtml(s.feedback || '')}" placeholder="Feedback" class="flex-1 rounded border bg-white px-2 py-1" />
              <button onclick="gradeSub('${s.id}')" class="rounded bg-teal-700 px-3 py-1 font-bold text-white">Save</button>
            </div>
          </div>`
          )
          .join('')
      : '<p class="text-xs text-slate-400">No submissions yet.</p>');
};

window.gradeSub = async (subId) => {
  await apiRequest(`/assignments/submissions/${subId}/grade`, {
    method: 'PUT',
    body: JSON.stringify({
      marksObtained: Number(document.getElementById(`gm_${subId}`).value || 0),
      feedback: document.getElementById(`gf_${subId}`).value,
    }),
  });
  flash('Submission graded!');
};

// ==================== STUDENT VIEWS ====================
async function renderStudentTab(container) {
  if (activeTab === 'overview') {
    const res = await apiRequest('/progress/student');
    const { summary, courseProgress, subjectPerformance } = res.data;
    container.innerHTML = `
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        ${statCard('Enrolled Courses', summary.enrolledCourses, `${summary.averageCourseCompletion}% Avg Completion`)}
        ${statCard('Completed Lessons', summary.completedLessons)}
        ${statCard('Exams Attempted', summary.examsAttempted, `Avg Score: ${summary.averageExamScore}%`)}
        ${statCard('Assignments Submitted', summary.assignmentsSubmitted)}
      </div>
      <div class="grid gap-6 lg:grid-cols-2">
        ${barChartCard('Course Completion Progress', courseProgress, 'courseTitle', 'progressPercent', '%', 100)}
        ${barChartCard('Subject-Wise Exam Performance', subjectPerformance, 'subject', 'averagePercentage', '%', 100)}
      </div>`;
  } else if (activeTab === 'courses') {
    const params = new URLSearchParams({ limit: '50' });
    if (studentCourseLang) params.set('language', studentCourseLang);
    if (studentCourseSearch) params.set('search', studentCourseSearch);
    const res = await apiRequest(`/courses?${params.toString()}`);
    const courses = res.data.items || [];
    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <input id="courseSearchInput" value="${escapeHtml(studentCourseSearch)}" placeholder="Search courses..." class="w-full rounded-xl border bg-white px-3.5 py-2 text-sm sm:w-64" />
        <select id="courseLangFilter" class="rounded-xl border bg-white px-3 py-2 text-xs font-bold">
          <option value="" ${studentCourseLang === '' ? 'selected' : ''}>All Languages (EN / PA / HI)</option>
          <option value="EN" ${studentCourseLang === 'EN' ? 'selected' : ''}>English</option>
          <option value="PA" ${studentCourseLang === 'PA' ? 'selected' : ''}>Punjabi (ਪੰਜਾਬੀ)</option>
          <option value="HI" ${studentCourseLang === 'HI' ? 'selected' : ''}>Hindi (हिन्दी)</option>
        </select>
      </div>
      <div class="grid gap-4 md:grid-cols-3">${courses
        .map(
          (c) => `<div class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <span class="rounded bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">Class ${c.classLevel} • ${c.language}</span>
            <h4 class="mt-2 font-bold">${escapeHtml(c.title)}</h4>
            <p class="text-xs text-slate-500">Teacher: ${escapeHtml(c.teacher?.user?.fullName || '—')}</p>
          </div>
          <div class="mt-4 flex gap-2">
            <button onclick="openCourseDetail('${c.id}')" class="flex-1 rounded-xl border py-2 text-xs font-bold hover:bg-slate-50">Open Lessons</button>
            ${!c.enrollment ? `<button onclick="enrollCourse('${c.id}')" class="rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white">Enroll</button>` : `<span class="self-center text-xs font-bold text-emerald-700">${c.enrollment.progressPercent}%</span>`}
          </div>
        </div>`
        )
        .join('')}</div>
      <div id="courseDetailBox"></div>`;
    document.getElementById('courseLangFilter').onchange = (e) => {
      studentCourseLang = e.target.value;
      renderTab();
    };
    document.getElementById('courseSearchInput').onchange = (e) => {
      studentCourseSearch = e.target.value.trim();
      renderTab();
    };
  } else if (activeTab === 'exams') {
    if (activeExamSession) {
      const { exam, questions } = activeExamSession;
      container.innerHTML = `
        <div class="rounded-2xl border border-teal-300 bg-white p-6">
          <div class="mb-4 flex items-center justify-between border-b pb-3">
            <h3 class="text-lg font-extrabold">${escapeHtml(exam.title)}</h3>
            <span id="examClock" class="rounded-xl bg-amber-100 px-3 py-1.5 text-sm font-extrabold text-amber-900">Timer Active</span>
          </div>
          <div class="space-y-4">${questions
            .map(
              (q, idx) => `<div class="rounded-xl bg-stone-50 p-4">
              <p class="font-bold">Q${idx + 1}. ${escapeHtml(q.questionText)} (${q.marks} marks)</p>
              ${
                q.options?.length
                  ? `<div class="mt-2 grid gap-2 sm:grid-cols-2">${q.options
                      .map(
                        (opt) => `<label class="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm">
                        <input type="radio" name="eq_${q._id}" value="${escapeHtml(opt)}" /> <span>${escapeHtml(opt)}</span>
                      </label>`
                      )
                      .join('')}</div>`
                  : `<input id="eq_text_${q._id}" class="mt-2 w-full rounded-lg border bg-white px-3 py-2 text-sm" placeholder="Your answer..." />`
              }
            </div>`
            )
            .join('')}</div>
          <button onclick="submitActiveExam()" class="mt-5 rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-bold text-white">Submit Examination</button>
        </div>`;
    } else {
      const [eRes, rRes] = await Promise.all([apiRequest('/exams?limit=50'), apiRequest('/exams/my-results')]);
      const exams = eRes.data.items || [];
      const results = rRes.data.attempts || [];
      container.innerHTML = `
        <div class="grid gap-6 lg:grid-cols-2">
          <div class="space-y-3 rounded-2xl border bg-white p-5">
            <h3 class="font-bold">Available Examinations</h3>
            ${exams
              .map(
                (ex) => `<div class="flex items-center justify-between rounded-xl border p-3">
                <div><p class="font-bold">${escapeHtml(ex.title)}</p><p class="text-xs text-slate-500">${ex.durationMinutes} mins • ${ex.totalMarks} Marks</p></div>
                <button onclick="startExam('${ex.id}')" class="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white">Attempt</button>
              </div>`
              )
              .join('')}
          </div>
          <div class="space-y-2 rounded-2xl border bg-white p-5">
            <h3 class="font-bold">My Quiz &amp; Exam History</h3>
            ${
              results.length === 0
                ? '<p class="text-xs text-slate-400">No quizzes attempted yet.</p>'
                : results
                    .map(
                      (r) => `<div class="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                      <div class="flex items-center justify-between">
                        <span class="font-bold">${escapeHtml(r.exam?.title || 'Quiz')}</span>
                        <span class="font-bold ${r.isPassed ? 'text-emerald-700' : 'text-rose-600'}">${r.totalMarksObtained}/${r.exam?.totalMarks || 0} (${r.percentage}%) • ${r.status}</span>
                      </div>
                      ${r.teacherRemarks ? `<p class="mt-1 text-slate-600"><strong>Teacher:</strong> ${escapeHtml(r.teacherRemarks)}</p>` : ''}
                    </div>`
                    )
                    .join('')
            }
          </div>
        </div>`;
    }
  } else if (activeTab === 'assignments') {
    const res = await apiRequest('/assignments?limit=50');
    const list = res.data.items || [];
    container.innerHTML = `<div class="grid gap-4 md:grid-cols-2">${list
      .map((a) => {
        const sub = a.submissions?.[0];
        return `<div class="rounded-2xl border bg-white p-5">
          <div class="flex justify-between">
            <h4 class="font-bold">${escapeHtml(a.title)}</h4>
            ${sub ? `<span class="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">${sub.status} ${sub.marksObtained ?? ''}</span>` : ''}
          </div>
          <p class="mt-1 text-xs text-slate-500">Max ${a.maxMarks} Marks • Due ${new Date(a.dueDate).toLocaleDateString()}</p>
          <p class="mt-2 text-xs">${escapeHtml(a.description)}</p>
          <div class="mt-3 space-y-2">
            <div class="flex gap-2">
              <input id="sub_${a.id}" placeholder="Write solution..." class="flex-1 rounded-xl border px-3 py-2 text-xs" />
              <button onclick="submitAsg('${a.id}')" class="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white">Submit</button>
            </div>
            <input id="subfile_${a.id}" type="file" class="text-xs text-slate-500" />
          </div>
        </div>`;
      })
      .join('')}</div>`;
  } else if (activeTab === 'communication') {
    await renderCommunicationPanel(container, false);
  } else if (activeTab === 'ai') {
    container.innerHTML = `
      <div class="grid gap-6 lg:grid-cols-3">
        <div class="space-y-3 rounded-2xl border bg-white p-5">
          <h3 class="font-bold text-teal-800">Nabha Vidya AI Guru (Google Gemini)</h3>
          <p class="text-xs text-slate-500">Uses GOOGLE_API_KEY &amp; course embeddings to explain topics, simplify concepts, and generate practice questions.</p>
          <select id="aiMode" class="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="EXPLAIN">Step-by-Step Explanation</option>
            <option value="SIMPLIFY">Simplify Topic</option>
            <option value="PRACTICE">Practice Questions</option>
            <option value="QA">Quick Q&amp;A</option>
          </select>
          <select id="aiLang" class="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="EN">English</option><option value="PA">Punjabi (ਪੰਜਾਬੀ)</option><option value="HI">Hindi (हिन्दी)</option>
          </select>
        </div>
        <div class="flex h-[480px] flex-col rounded-2xl border bg-white lg:col-span-2">
          <div id="aiMessages" class="flex-1 space-y-3 overflow-y-auto p-5 text-sm">
            <p class="text-center text-slate-400">Ask any question from Classes 6–12!</p>
          </div>
          <form id="aiForm" class="flex gap-2 border-t p-4">
            <input id="aiPrompt" required placeholder="Ask Gemini AI Guru..." class="flex-1 rounded-xl border px-4 py-2 text-sm" />
            <button class="rounded-xl bg-teal-700 px-5 py-2 text-sm font-bold text-white">Ask</button>
          </form>
        </div>
      </div>`;
    document.getElementById('aiForm').onsubmit = async (e) => {
      e.preventDefault();
      const p = document.getElementById('aiPrompt').value.trim();
      const box = document.getElementById('aiMessages');
      box.innerHTML += `<div class="flex justify-end"><div class="max-w-[80%] rounded-2xl bg-teal-700 px-4 py-2.5 text-white">${escapeHtml(p)}</div></div>`;
      document.getElementById('aiPrompt').value = '';
      const res = await apiRequest('/ai/ask', {
        method: 'POST',
        body: JSON.stringify({
          prompt: p,
          mode: document.getElementById('aiMode').value,
          language: document.getElementById('aiLang').value,
        }),
      });
      box.innerHTML += `<div class="flex justify-start"><div class="max-w-[85%] whitespace-pre-wrap rounded-2xl border bg-stone-50 px-4 py-2.5">${escapeHtml(res.data.answer)}</div></div>`;
      box.scrollTop = box.scrollHeight;
    };
  }
}

window.openCourseDetail = async (courseId) => {
  const res = await apiRequest(`/courses/${courseId}`);
  const { course, materials, completedMaterialIds } = res.data;
  const box = document.getElementById('courseDetailBox');
  box.innerHTML = `<div class="rounded-2xl border border-teal-200 bg-white p-6">
    <h3 class="text-lg font-extrabold">${escapeHtml(course.title)} — Chapter Materials</h3>
    <div class="mt-4 space-y-3">${
      materials.length
        ? materials
            .map((m) => {
              const done = completedMaterialIds.includes(String(m._id));
              return `<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-stone-50 p-4">
                <div>
                  <span class="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold">Ch.${m.chapterNumber} • ${m.materialType} • ${m.language}</span>
                  <h4 class="mt-1 font-bold">${escapeHtml(m.title)}</h4>
                  <p class="text-xs text-slate-600">${escapeHtml(m.description || m.textContent || '')}</p>
                </div>
                <div class="flex gap-2">
                  ${m.fileUrl || m.externalUrl ? `<a href="${escapeHtml(m.externalUrl || `${API_ORIGIN}${m.fileUrl}`)}" target="_blank" class="rounded-lg border bg-white px-3 py-1.5 text-xs font-bold">Open</a>` : ''}
                  <button onclick="completeLesson('${courseId}', '${m._id}', ${m.chapterNumber})" class="rounded-lg px-3 py-1.5 text-xs font-bold ${done ? 'bg-emerald-100 text-emerald-800' : 'bg-teal-700 text-white'}">${done ? 'Completed' : 'Mark Complete'}</button>
                </div>
              </div>`;
            })
            .join('')
        : '<p class="text-sm text-slate-500">No materials uploaded yet.</p>'
    }</div></div>`;
};

window.enrollCourse = async (id) => {
  await apiRequest(`/courses/${id}/enroll`, { method: 'POST' });
  flash('Enrolled in course!');
  renderTab();
};

window.completeLesson = async (courseId, materialId, chapterNumber) => {
  await apiRequest('/progress/lesson', {
    method: 'POST',
    body: JSON.stringify({ courseId, materialId, chapterNumber, isCompleted: true }),
  });
  flash('Lesson marked completed!');
  openCourseDetail(courseId);
};

window.startExam = async (examId) => {
  const res = await apiRequest(`/exams/${examId}/start`, { method: 'POST' });
  activeExamSession = res.data;
  await renderTab();
  if (examTimer) clearInterval(examTimer);
  const updateClock = () => {
    const clock = document.getElementById('examClock');
    if (!clock || !activeExamSession) return;
    const secs = Math.max(
      0,
      Math.floor((new Date(activeExamSession.expiresAt).getTime() - Date.now()) / 1000)
    );
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    clock.textContent = `${m}:${s} left`;
    if (secs <= 0) {
      clearInterval(examTimer);
      examTimer = null;
      window.submitActiveExam();
    }
  };
  updateClock();
  examTimer = setInterval(updateClock, 1000);
};

window.submitActiveExam = async () => {
  if (!activeExamSession) return;
  if (examTimer) {
    clearInterval(examTimer);
    examTimer = null;
  }
  const answers = {};
  for (const q of activeExamSession.questions) {
    if (q.options?.length) {
      const checked = document.querySelector(`input[name="eq_${q._id}"]:checked`);
      answers[q._id] = checked ? checked.value : '';
    } else {
      const inp = document.getElementById(`eq_text_${q._id}`);
      answers[q._id] = inp ? inp.value : '';
    }
  }
  const res = await apiRequest(`/exams/attempts/${activeExamSession.attempt.id}/submit`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
  const ev = res.data.evaluation;
  activeExamSession = null;
  flash(`Exam Evaluated: ${ev.totalMarksObtained}/${ev.maxPossibleMarks} (${ev.percentage}%) — ${ev.isPassed ? 'PASSED' : 'NEEDS PRACTICE'}`);
  renderTab();
};

window.submitAsg = async (id) => {
  const text = document.getElementById(`sub_${id}`).value;
  const file = document.getElementById(`subfile_${id}`)?.files?.[0];
  const fd = new FormData();
  if (text) fd.append('submissionText', text);
  if (file) fd.append('file', file);
  await apiRequest(`/assignments/${id}/submit`, {
    method: 'POST',
    body: fd,
  });
  flash('Assignment submitted!');
  renderTab();
};

// ==================== SHARED COMMUNICATION PANEL ====================
async function renderCommunicationPanel(container, canAnnounce) {
  const [dRes, aRes, cRes, tRes] = await Promise.all([
    apiRequest('/communication/doubts'),
    apiRequest('/communication/announcements'),
    apiRequest('/courses?limit=50'),
    apiRequest('/communication/teachers'),
  ]);
  const doubts = dRes.data.doubts || [];
  const anns = aRes.data.announcements || [];
  const courses = cRes.data.items || [];
  const teachers = tRes.data.teachers || [];

  container.innerHTML = `
    <div class="grid gap-6 lg:grid-cols-2">
      <div class="space-y-4 rounded-2xl border bg-white p-5">
        <h3 class="font-bold">Announcements</h3>
        ${
          canAnnounce
            ? `<form id="annForm" class="space-y-2 rounded-xl bg-stone-50 p-3">
              <input id="annTitle" required placeholder="Announcement Title" class="w-full rounded-lg border bg-white px-3 py-1.5 text-sm" />
              <textarea id="annMsg" required rows="2" placeholder="Message..." class="w-full rounded-lg border bg-white px-3 py-1.5 text-sm"></textarea>
              <button class="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-bold text-white">Broadcast</button>
            </form>`
            : ''
        }
        ${anns
          .map(
            (a) => `<div class="rounded-xl border bg-slate-50 p-3 text-xs">
            <p class="font-bold">${escapeHtml(a.title)}</p>
            <p class="mt-1">${escapeHtml(a.message)}</p>
          </div>`
          )
          .join('')}
      </div>
      <div class="space-y-4 rounded-2xl border bg-white p-5">
        <h3 class="font-bold">${currentUser.role === 'STUDENT' ? 'Ask a Teacher Directly' : 'Student Questions & Doubts Inbox'}</h3>
        ${
          currentUser.role === 'STUDENT'
            ? `<form id="dbtForm" class="space-y-2.5 rounded-xl bg-teal-50/60 p-3.5">
              <select id="dbtTeacher" required class="w-full rounded-lg border bg-white px-3 py-2 text-sm">
                <option value="">Select Teacher to Send Question</option>
                ${teachers.map((tc) => `<option value="${tc.id}">${escapeHtml(tc.fullName)} (${escapeHtml(tc.specialization)})</option>`).join('')}
              </select>
              <select id="dbtCourse" class="w-full rounded-lg border bg-white px-3 py-1.5 text-xs">
                <option value="">Related Course (Optional)</option>
                ${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}
              </select>
              <input id="dbtTitle" required placeholder="Question Subject / Topic" class="w-full rounded-lg border bg-white px-3 py-1.5 text-sm" />
              <textarea id="dbtQ" required rows="2" placeholder="Write your question clearly..." class="w-full rounded-lg border bg-white px-3 py-1.5 text-sm"></textarea>
              <button class="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800">Send Question to Teacher</button>
            </form>`
            : ''
        }
        ${
          doubts.length === 0
            ? '<p class="py-4 text-center text-xs text-slate-400">No questions yet.</p>'
            : doubts
                .map(
                  (d) => `<div class="rounded-xl border p-3 text-xs">
                  <div class="flex flex-wrap items-center justify-between gap-1">
                    <p class="font-bold text-slate-900">${escapeHtml(d.title)}</p>
                    <span class="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">${d.status}</span>
                  </div>
                  <p class="mt-0.5 text-[11px] text-slate-500">
                    From: <strong>${escapeHtml(d.studentName)}</strong> (Class ${d.classLevel})
                    ${d.teacherName ? ` &rarr; To: <strong>${escapeHtml(d.teacherName)}</strong>` : ''}
                  </p>
                  <p class="mt-1.5 text-slate-700">${escapeHtml(d.question)}</p>
                  ${(d.replies || []).map((r) => `<div class="mt-2 rounded bg-slate-50 p-2"><strong>${escapeHtml(r.senderName)} (${r.senderRole}):</strong> ${escapeHtml(r.message)}</div>`).join('')}
                  <div class="mt-2 flex gap-2">
                    <input id="rep_${d._id}" placeholder="Write reply..." class="flex-1 rounded border px-2 py-1" />
                    <button onclick="replyDoubt('${d._id}')" class="rounded bg-slate-900 px-3 py-1 font-bold text-white">Send</button>
                  </div>
                </div>`
                )
                .join('')
        }
      </div>
    </div>`;

  if (canAnnounce) {
    document.getElementById('annForm').onsubmit = async (e) => {
      e.preventDefault();
      await apiRequest('/communication/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('annTitle').value,
          message: document.getElementById('annMsg').value,
        }),
      });
      flash('Announcement sent!');
      renderTab();
    };
  }
  if (currentUser.role === 'STUDENT') {
    document.getElementById('dbtForm').onsubmit = async (e) => {
      e.preventDefault();
      const res = await apiRequest('/communication/doubts', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: document.getElementById('dbtTeacher').value,
          courseId: document.getElementById('dbtCourse').value || null,
          title: document.getElementById('dbtTitle').value,
          question: document.getElementById('dbtQ').value,
        }),
      });
      flash(res.message || 'Question sent to teacher!');
      renderTab();
    };
  }
}

function renderProfileTab(container) {
  container.innerHTML = `
    <div class="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <h3 class="text-lg font-extrabold text-slate-900">Account &amp; Language Settings</h3>
      <p class="mt-1 text-xs text-slate-500">${escapeHtml(currentUser.email)} • ${currentUser.role} Portal</p>
      <form id="profileForm" class="mt-5 space-y-4">
        <div>
          <label class="mb-1 block text-xs font-bold text-slate-700">Full Name</label>
          <input id="profName" required value="${escapeHtml(currentUser.fullName)}" class="w-full rounded-xl border px-3.5 py-2 text-sm" />
        </div>
        <div>
          <label class="mb-1 block text-xs font-bold text-slate-700">Phone</label>
          <input id="profPhone" value="${escapeHtml(currentUser.phone || '')}" class="w-full rounded-xl border px-3.5 py-2 text-sm" />
        </div>
        <div>
          <label class="mb-1 block text-xs font-bold text-slate-700">Preferred Language</label>
          <select id="profLang" class="w-full rounded-xl border px-3.5 py-2 text-sm">
            <option value="EN" ${currentUser.preferredLanguage === 'EN' ? 'selected' : ''}>English</option>
            <option value="PA" ${currentUser.preferredLanguage === 'PA' ? 'selected' : ''}>Punjabi (ਪੰਜਾਬੀ)</option>
            <option value="HI" ${currentUser.preferredLanguage === 'HI' ? 'selected' : ''}>Hindi (हिन्दी)</option>
          </select>
        </div>
        <button class="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800">Save Changes</button>
      </form>
    </div>`;
  document.getElementById('profileForm').onsubmit = async (e) => {
    e.preventDefault();
    const res = await apiRequest('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: document.getElementById('profName').value.trim(),
        phone: document.getElementById('profPhone').value.trim(),
        preferredLanguage: document.getElementById('profLang').value,
      }),
    });
    currentUser = res.data.user;
    localStorage.setItem('nabha_user', JSON.stringify(currentUser));
    document.getElementById('userName').textContent = currentUser.fullName;
    flash('Profile updated!');
  };
}

window.replyDoubt = async (id) => {
  const msg = document.getElementById(`rep_${id}`).value;
  if (!msg.trim()) return;
  await apiRequest(`/communication/doubts/${id}/reply`, {
    method: 'POST',
    body: JSON.stringify({ message: msg }),
  });
  renderTab();
};

async function renderTab() {
  const container = document.getElementById('tabContent');
  try {
    if (activeTab === 'profile') {
      renderProfileTab(container);
      return;
    }
    if (currentUser.role === 'ADMIN') await renderAdminTab(container);
    else if (currentUser.role === 'TEACHER') await renderTeacherTab(container);
    else await renderStudentTab(container);
  } catch (err) {
    flash(err.message, true);
  }
}

(async function init() {
  try {
    const me = await apiRequest('/auth/me');
    currentUser = me.data.user;
    localStorage.setItem('nabha_user', JSON.stringify(currentUser));
  } catch {
    logout();
    return;
  }

  document.getElementById('roleBadge').textContent = `${currentUser.role} Portal`;
  document.getElementById('userName').textContent = currentUser.fullName;
  document.getElementById('userEmail').textContent = currentUser.email;
  if (currentUser.studentProfile?.classLevel) {
    document.getElementById('userExtra').textContent = `Class ${currentUser.studentProfile.classLevel}`;
  }

  renderSidebar();
  loadNotifications();
  renderTab();
})();
