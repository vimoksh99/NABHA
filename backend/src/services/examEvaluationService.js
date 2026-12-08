function normalizeAnswer(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function evaluateExamAnswers(questions, submittedAnswers = {}, passingMarks = 35) {
  let objectiveMarks = 0;
  let subjectiveMarks = 0;
  let maxPossibleMarks = 0;
  let requiresManualReview = false;

  const breakdown = questions.map((q) => {
    const qId = String(q._id || q.id);
    const studentAnswer = submittedAnswers[qId] ?? '';
    const marks = Number(q.marks || 1);
    maxPossibleMarks += marks;

    if (q.questionType === 'MCQ' || q.questionType === 'TRUE_FALSE') {
      const isCorrect = normalizeAnswer(studentAnswer) === normalizeAnswer(q.correctAnswer);
      const awarded = isCorrect ? marks : 0;
      objectiveMarks += awarded;
      return {
        questionId: qId,
        questionText: q.questionText,
        questionType: q.questionType,
        studentAnswer,
        correctAnswer: q.correctAnswer,
        maxMarks: marks,
        awardedMarks: awarded,
        isCorrect,
        autoEvaluated: true,
        explanation: q.explanation || '',
      };
    }

    // SHORT_ANSWER: check exact match or keyword overlap, flag for teacher review if needed
    const normalizedStudent = normalizeAnswer(studentAnswer);
    const normalizedCorrect = normalizeAnswer(q.correctAnswer);
    let awarded = 0;
    let isCorrect = false;
    if (normalizedStudent && normalizedStudent === normalizedCorrect) {
      awarded = marks;
      isCorrect = true;
    } else if (normalizedStudent.length > 0) {
      requiresManualReview = true;
    }
    subjectiveMarks += awarded;

    return {
      questionId: qId,
      questionText: q.questionText,
      questionType: q.questionType,
      studentAnswer,
      correctAnswer: q.correctAnswer,
      maxMarks: marks,
      awardedMarks: awarded,
      isCorrect,
      autoEvaluated: false,
      explanation: q.explanation || '',
    };
  });

  const totalMarksObtained = objectiveMarks + subjectiveMarks;
  const percentage = maxPossibleMarks > 0
    ? Math.round((totalMarksObtained / maxPossibleMarks) * 10000) / 100
    : 0;
  const isPassed = totalMarksObtained >= passingMarks;

  return {
    objectiveMarks,
    subjectiveMarks,
    totalMarksObtained,
    maxPossibleMarks,
    percentage,
    isPassed,
    requiresManualReview,
    breakdown,
  };
}

module.exports = {
  normalizeAnswer,
  evaluateExamAnswers,
};
