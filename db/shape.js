// يحوّل صف المشارك + قائمة الإجابات إلى الكائن الذي تستخدمه الواجهة والتصدير Excel
function shapeParticipant(base, attempts){
  attempts = attempts || [];
  const total = Number(attempts.reduce((s, a) => s + Number(a.elapsedSeconds || 0), 0).toFixed(3));
  return {
    id: base.id,
    number: base.number,
    gender: base.gender || '',
    ageRange: base.ageRange || '',
    education: base.education || '',
    priorExperience: base.priorExperience || '',
    startedAt: base.startedAt || null,
    finishedAt: base.finishedAt || null,
    readabilityDiff: base.readabilityDiff || '',
    readabilityNotes: base.readabilityNotes || '',
    attempts,
    attemptsCount: attempts.length,
    totalSeconds: total,
    averageSeconds: Number((attempts.length ? (total / attempts.length) : 0).toFixed(3))
  };
}
module.exports = { shapeParticipant };
