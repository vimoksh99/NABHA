const bcrypt = require('bcryptjs');
const { connectDatabases, disconnectDatabases } = require('./config/db');
const School = require('./models/School');
const User = require('./models/User');
const Subject = require('./models/Subject');
const Course = require('./models/Course');
const Enrollment = require('./models/Enrollment');
const Assignment = require('./models/Assignment');
const LearningMaterial = require('./models/LearningMaterial');
const QuestionBank = require('./models/QuestionBank');
const Examination = require('./models/Examination');
const ExamAttempt = require('./models/ExamAttempt');
const Announcement = require('./models/Announcement');
const DoubtThread = require('./models/DoubtThread');

async function seed() {
  await connectDatabases();
  console.log('Seeding Nabha Vidya MongoDB data...');
  await LearningMaterial.syncIndexes();

  const passwordHash = await bcrypt.hash('Nabha@1234', 10);

  const school1 = await School.findOneAndUpdate(
    { code: 'NBH-GHS-01' },
    {
      $setOnInsert: {
        name: 'Government Senior Secondary School, Nabha',
        code: 'NBH-GHS-01',
        villageOrTown: 'Nabha',
        district: 'Patiala',
        state: 'Punjab',
        address: 'Patiala Gate Road, Nabha, Punjab 147201',
        contactPhone: '+91-1765-220101',
        principalName: 'Harpreet Kaur Gill',
      },
    },
    { upsert: true, new: true }
  );

  await School.findOneAndUpdate(
    { code: 'NBH-BHD-02' },
    {
      $setOnInsert: {
        name: 'Government High School, Bhadson',
        code: 'NBH-BHD-02',
        villageOrTown: 'Bhadson',
        district: 'Patiala',
        state: 'Punjab',
        address: 'Nabha-Bhadson Road, Block Nabha, Punjab 147202',
        contactPhone: '+91-1765-245112',
        principalName: 'Rajinder Singh Sandhu',
      },
    },
    { upsert: true, new: true }
  );

  const admin = await User.findOneAndUpdate(
    { email: 'admin@nabhavidya.org' },
    {
      $setOnInsert: {
        email: 'admin@nabhavidya.org',
        passwordHash,
        role: 'ADMIN',
        fullName: 'Dr. Gurpreet Singh',
        phone: '+91-98150-10001',
        preferredLanguage: 'EN',
      },
    },
    { upsert: true, new: true }
  );

  const teacher = await User.findOneAndUpdate(
    { email: 'teacher@nabhavidya.org' },
    {
      $setOnInsert: {
        email: 'teacher@nabhavidya.org',
        passwordHash,
        role: 'TEACHER',
        fullName: 'Simranjeet Kaur',
        phone: '+91-98150-20002',
        preferredLanguage: 'PA',
        teacherProfile: {
          schoolId: school1._id,
          employeeId: 'TCH-NBH-101',
          qualification: 'M.Sc. Physics, B.Ed.',
          specialization: 'Science & Mathematics (Classes 8-12)',
          experienceYears: 8,
          bio: 'Dedicated rural STEM educator helping Nabha students master concepts in English and Punjabi.',
        },
      },
    },
    { upsert: true, new: true }
  );

  const student = await User.findOneAndUpdate(
    { email: 'student@nabhavidya.org' },
    {
      $setOnInsert: {
        email: 'student@nabhavidya.org',
        passwordHash,
        role: 'STUDENT',
        fullName: 'Arshdeep Singh',
        phone: '+91-98150-30003',
        preferredLanguage: 'PA',
        studentProfile: {
          schoolId: school1._id,
          classLevel: 10,
          rollNumber: 'NBH10-024',
          section: 'A',
          guardianName: 'Balwinder Singh',
          guardianPhone: '+91-98150-30099',
        },
      },
    },
    { upsert: true, new: true }
  );

  const subjectDefs = [
    { name: 'Mathematics', code: 'MATH-10', classLevel: 10, description: 'Algebra, Geometry & Trigonometry' },
    { name: 'Science', code: 'SCI-10', classLevel: 10, description: 'Physics, Chemistry & Biology' },
    { name: 'Punjabi', code: 'PAN-10', classLevel: 10, description: 'Punjabi Literature & Grammar' },
    { name: 'English', code: 'ENG-10', classLevel: 10, description: 'Reading & Writing Skills' },
  ];

  const subjects = [];
  for (const s of subjectDefs) {
    const doc = await Subject.findOneAndUpdate(
      { code: s.code },
      { $setOnInsert: s },
      { upsert: true, new: true }
    );
    subjects.push(doc);
  }

  const mathCourse = await Course.findOneAndUpdate(
    { code: 'CRS-MATH10-01' },
    {
      $setOnInsert: {
        title: 'Class 10 Mathematics – Complete PSEB/NCERT',
        code: 'CRS-MATH10-01',
        description: 'Chapter-by-chapter interactive mathematics course in English & Punjabi.',
        classLevel: 10,
        subjectId: subjects[0]._id,
        teacherId: teacher._id,
        schoolId: school1._id,
        language: 'EN',
        totalChapters: 4,
      },
    },
    { upsert: true, new: true }
  );

  const sciCourse = await Course.findOneAndUpdate(
    { code: 'CRS-SCI10-01' },
    {
      $setOnInsert: {
        title: 'Class 10 Science – Physics & Chemistry Essentials',
        code: 'CRS-SCI10-01',
        description: 'Light, Electricity, Chemical Reactions, and Life Processes.',
        classLevel: 10,
        subjectId: subjects[1]._id,
        teacherId: teacher._id,
        schoolId: school1._id,
        language: 'PA',
        totalChapters: 3,
      },
    },
    { upsert: true, new: true }
  );

  await Enrollment.findOneAndUpdate(
    { studentId: student._id, courseId: mathCourse._id },
    { $setOnInsert: { studentId: student._id, courseId: mathCourse._id, progressPercent: 50, completedLessonsCount: 1 } },
    { upsert: true }
  );

  await Enrollment.findOneAndUpdate(
    { studentId: student._id, courseId: sciCourse._id },
    { $setOnInsert: { studentId: student._id, courseId: sciCourse._id, progressPercent: 0 } },
    { upsert: true }
  );

  const asgCount = await Assignment.countDocuments({ courseId: mathCourse._id });
  if (asgCount === 0) {
    await Assignment.create({
      courseId: mathCourse._id,
      teacherId: teacher._id,
      title: 'Quadratic Equations Practice Worksheet',
      description: 'Solve 10 quadratic equations using factorization and quadratic formula.',
      chapterNumber: 1,
      maxMarks: 25,
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      language: 'EN',
    });
  }

  const sciMatCount = await LearningMaterial.countDocuments({ courseId: String(sciCourse._id) });
  if (sciMatCount === 0) {
    await LearningMaterial.create({
      courseId: String(sciCourse._id),
      teacherId: String(teacher._id),
      classLevel: 10,
      subjectName: 'Science',
      chapterNumber: 1,
      chapterTitle: 'Electricity & Ohm Law',
      title: 'Ohm Law & Solar Circuits (Punjabi/English)',
      description: 'Voltage, current, resistance, and household solar examples.',
      materialType: 'NOTES',
      language: 'PA',
      textContent: 'Ohm Law: V = I * R. Current is directly proportional to potential difference at constant temperature.',
      tags: ['electricity', 'physics', 'ohm law'],
    });
  }
  const matCount = await LearningMaterial.countDocuments({ courseId: String(mathCourse._id) });
  if (matCount === 0) {
    await LearningMaterial.create({
      courseId: String(mathCourse._id),
      teacherId: String(teacher._id),
      classLevel: 10,
      subjectName: 'Mathematics',
      chapterNumber: 1,
      chapterTitle: 'Real Numbers & Euclid Lemma',
      title: 'Chapter 1: Real Numbers Notes (English)',
      description: 'Euclid division algorithm, HCF, LCM, and irrationality proofs.',
      materialType: 'NOTES',
      language: 'EN',
      textContent: 'Euclid Division Lemma states that given positive integers a and b, there exist unique integers q and r satisfying a = bq + r, 0 <= r < b.',
      tags: ['real numbers', 'euclid', 'class 10'],
    });
  }

  const examCount = await Examination.countDocuments({ courseId: mathCourse._id });
  if (examCount === 0) {
    const exam = await Examination.create({
      courseId: mathCourse._id,
      teacherId: teacher._id,
      title: 'Class 10 Mathematics – Chapter 1 & 2 Unit Test',
      description: 'Timed online assessment with MCQ, True/False, and Short Answer.',
      classLevel: 10,
      durationMinutes: 20,
      totalMarks: 20,
      passingMarks: 8,
    });

    const qb = await QuestionBank.create({
      courseId: String(mathCourse._id),
      teacherId: String(teacher._id),
      examId: String(exam._id),
      title: 'Chapter 1 & 2 Assessment Questions',
      classLevel: 10,
      subjectName: 'Mathematics',
      questions: [
        {
          questionText: 'What is the HCF of 96 and 404 by prime factorization?',
          questionType: 'MCQ',
          options: ['2', '4', '8', '16'],
          correctAnswer: '4',
          marks: 5,
        },
        {
          questionText: 'If discriminant D = b^2 - 4ac > 0, the quadratic equation has two distinct real roots.',
          questionType: 'TRUE_FALSE',
          options: ['True', 'False'],
          correctAnswer: 'True',
          marks: 5,
        },
        {
          questionText: 'What is the degree of a quadratic polynomial?',
          questionType: 'MCQ',
          options: ['1', '2', '3', '0'],
          correctAnswer: '2',
          marks: 5,
        },
        {
          questionText: 'What is the value of 5^0?',
          questionType: 'SHORT_ANSWER',
          options: [],
          correctAnswer: '1',
          marks: 5,
        },
      ],
    });

    exam.questionBankId = qb._id;
    await exam.save();

    // Seed a demo quiz attempt for Arshdeep Singh so Teacher can view & upload marks right away
    await ExamAttempt.create({
      examId: exam._id,
      studentId: student._id,
      startedAt: new Date(Date.now() - 15 * 60 * 1000),
      submittedAt: new Date(Date.now() - 5 * 60 * 1000),
      status: 'SUBMITTED',
      objectiveMarks: 15,
      subjectiveMarks: 0,
      totalMarksObtained: 15,
      percentage: 75,
      isPassed: true,
      teacherRemarks: 'Great MCQ accuracy! Short answer review pending.',
      answersJson: {
        [String(qb.questions[0]._id)]: '4',
        [String(qb.questions[1]._id)]: 'True',
        [String(qb.questions[2]._id)]: '2',
        [String(qb.questions[3]._id)]: 'Any non-zero number raised to power 0 is 1',
      },
      evaluationSummary: [
        {
          questionId: String(qb.questions[0]._id),
          questionText: qb.questions[0].questionText,
          questionType: 'MCQ',
          studentAnswer: '4',
          correctAnswer: '4',
          maxMarks: 5,
          awardedMarks: 5,
          isCorrect: true,
        },
        {
          questionId: String(qb.questions[1]._id),
          questionText: qb.questions[1].questionText,
          questionType: 'TRUE_FALSE',
          studentAnswer: 'True',
          correctAnswer: 'True',
          maxMarks: 5,
          awardedMarks: 5,
          isCorrect: true,
        },
        {
          questionId: String(qb.questions[2]._id),
          questionText: qb.questions[2].questionText,
          questionType: 'MCQ',
          studentAnswer: '2',
          correctAnswer: '2',
          maxMarks: 5,
          awardedMarks: 5,
          isCorrect: true,
        },
        {
          questionId: String(qb.questions[3]._id),
          questionText: qb.questions[3].questionText,
          questionType: 'SHORT_ANSWER',
          studentAnswer: 'Any non-zero number raised to power 0 is 1',
          correctAnswer: '1',
          maxMarks: 5,
          awardedMarks: 0,
          isCorrect: false,
        },
      ],
    });
  } else {
    // Ensure demo student has at least one submitted attempt on existing Math exam if none exist
    const mathExam = await Examination.findOne({ courseId: mathCourse._id });
    if (mathExam) {
      const attCount = await ExamAttempt.countDocuments({ examId: mathExam._id, studentId: student._id });
      if (attCount === 0) {
        await ExamAttempt.create({
          examId: mathExam._id,
          studentId: student._id,
          startedAt: new Date(Date.now() - 15 * 60 * 1000),
          submittedAt: new Date(Date.now() - 5 * 60 * 1000),
          status: 'SUBMITTED',
          objectiveMarks: 15,
          subjectiveMarks: 0,
          totalMarksObtained: 15,
          percentage: 75,
          isPassed: true,
          teacherRemarks: 'Great MCQ accuracy! Short answer review pending.',
        });
      }
    }
  }

  // 2nd Demo Quiz: Science Quiz ready for Student to attempt
  const sciExamCount = await Examination.countDocuments({ courseId: sciCourse._id });
  if (sciExamCount === 0) {
    const sciExam = await Examination.create({
      courseId: sciCourse._id,
      teacherId: teacher._id,
      title: 'Class 10 Science – Electricity & Ohm Law Quiz',
      description: 'Quick 15-minute practice quiz on Voltage, Current, Resistance & Solar Circuits.',
      classLevel: 10,
      durationMinutes: 15,
      totalMarks: 15,
      passingMarks: 6,
    });

    const sciQb = await QuestionBank.create({
      courseId: String(sciCourse._id),
      teacherId: String(teacher._id),
      examId: String(sciExam._id),
      title: 'Electricity & Circuits Quiz Bank',
      classLevel: 10,
      subjectName: 'Science',
      questions: [
        {
          questionText: 'What is the SI unit of electrical resistance?',
          questionType: 'MCQ',
          options: ['Volt', 'Ampere', 'Ohm', 'Watt'],
          correctAnswer: 'Ohm',
          marks: 5,
        },
        {
          questionText: 'According to Ohm Law, V = I × R at constant temperature.',
          questionType: 'TRUE_FALSE',
          options: ['True', 'False'],
          correctAnswer: 'True',
          marks: 5,
        },
        {
          questionText: 'If V = 12V and R = 4 Ohm, calculate current I (in Amperes).',
          questionType: 'SHORT_ANSWER',
          options: [],
          correctAnswer: '3',
          marks: 5,
        },
      ],
    });

    sciExam.questionBankId = sciQb._id;
    await sciExam.save();
  }

  const annCount = await Announcement.countDocuments();
  if (annCount === 0) {
    await Announcement.create({
      title: 'Welcome to Nabha Vidya Digital Term 2026!',
      message: 'All Classes 6-12 students from Nabha & Bhadson schools can access multilingual notes, live doubt sessions, and Gemini AI Tutor support.',
      targetRole: 'ALL',
      authorId: String(admin._id),
      authorName: admin.fullName,
      authorRole: 'ADMIN',
      priority: 'IMPORTANT',
    });
  }

  const doubtCount = await DoubtThread.countDocuments();
  if (doubtCount === 0) {
    await DoubtThread.create({
      courseId: String(mathCourse._id),
      studentId: String(student._id),
      studentName: student.fullName,
      classLevel: 10,
      subjectName: 'Mathematics',
      title: 'Confusion in proving √2 is irrational',
      question: 'Madam, why do we assume √2 = a/b where a and b are coprime?',
      status: 'ANSWERED',
      replies: [
        {
          senderId: String(teacher._id),
          senderName: teacher.fullName,
          senderRole: 'TEACHER',
          message: 'Every rational number reduces to simplest coprime form. Finding a common factor 2 creates the contradiction!',
        },
      ],
    });
  }

  console.log('Seed completed! Demo credentials (Password: Nabha@1234):');
  console.log('  Admin:   admin@nabhavidya.org');
  console.log('  Teacher: teacher@nabhavidya.org');
  console.log('  Student: student@nabhavidya.org');

  await disconnectDatabases();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
