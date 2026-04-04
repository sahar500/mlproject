function clampScore(value) {
  if (!Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function asNumber(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function getInputValue(inputs, key) {
  const value = inputs?.[key];
  return value === undefined || value === null || value === "" ? null : asNumber(value);
}

function addRecommendation(items, title, points, priority) {
  if (!Array.isArray(points) || points.length !== 2) return;
  items.push({ title, points, priority });
}

function hasAnalysis(scores) {
  return [scores.todayStressScore, scores.todayVoiceScore, scores.todaySentimentRisk].some(
    (value) => Number.isFinite(value)
  );
}

function buildRuleBasedRecommendations(scores) {
  const stress = clampScore(scores.todayStressScore);
  const voice = clampScore(scores.todayVoiceScore);
  const sentimentRisk = clampScore(scores.todaySentimentRisk);
  const inputs = scores.todayStressInputs || {};

  if (!hasAnalysis({ todayStressScore: stress, todayVoiceScore: voice, todaySentimentRisk: sentimentRisk })) {
    return [];
  }

  const items = [];
  const strongestSignal = Math.max(
    ...( [stress, voice, sentimentRisk].filter((value) => Number.isFinite(value)) )
  );

  const sleepQuality = getInputValue(inputs, "sleep_quality");
  const basicNeeds = getInputValue(inputs, "basic_needs");
  const socialSupport = getInputValue(inputs, "social_support");
  const safety = getInputValue(inputs, "safety");
  const anxiety = getInputValue(inputs, "anxiety_level");
  const depression = getInputValue(inputs, "depression");
  const studyLoad = getInputValue(inputs, "study_load");
  const futureCareer = getInputValue(inputs, "future_career_concerns");
  const peerPressure = getInputValue(inputs, "peer_pressure");
  const headache = getInputValue(inputs, "headache");
  const breathingProblem = getInputValue(inputs, "breathing_problem");
  const bloodPressure = getInputValue(inputs, "blood_pressure");

  const sleepPressure =
    (Number.isFinite(sleepQuality) && sleepQuality <= 2) ||
    (Number.isFinite(basicNeeds) && basicNeeds <= 2) ||
    (Number.isFinite(stress) && stress >= 60);

  const cognitiveLoadPressure =
    (Number.isFinite(anxiety) && anxiety >= 3) ||
    (Number.isFinite(depression) && depression >= 3) ||
    (Number.isFinite(studyLoad) && studyLoad >= 4) ||
    (Number.isFinite(futureCareer) && futureCareer >= 3) ||
    (Number.isFinite(peerPressure) && peerPressure >= 3) ||
    (Number.isFinite(stress) && stress >= 60);

  const physicalStrainPressure =
    (Number.isFinite(headache) && headache >= 3) ||
    (Number.isFinite(breathingProblem) && breathingProblem >= 3) ||
    (Number.isFinite(bloodPressure) && bloodPressure >= 3) ||
    (Number.isFinite(voice) && voice >= 60);

  const supportMoodPressure =
    (Number.isFinite(socialSupport) && socialSupport <= 2) ||
    (Number.isFinite(safety) && safety <= 2) ||
    (Number.isFinite(sentimentRisk) && sentimentRisk >= 60) ||
    (Number.isFinite(stress) && stress >= 60);

  addRecommendation(
    items,
    strongestSignal >= 67 ? "Stabilize Daily Rhythm" : "Maintain Daily Rhythm",
    strongestSignal >= 67
      ? [
        "Fix sleep and wake time within a 30-minute window.",
        "Keep two short recovery pauses in the day."]
      : [
        "Keep a consistent routine for sleep, meals, and breaks.",
        "Protect one low-stimulation block for recovery today."
      ],
    strongestSignal >= 67 ? "high" : "medium"
  );

  if (cognitiveLoadPressure) {
    addRecommendation(
      items,
      "Reduce Cognitive Load",
      [
        "Break one major task into 25-minute chunks.",
        "Remove one non-essential commitment before the day ends."
      ],
      Number.isFinite(stress) && stress >= 80 ? "high" : "medium"
    );
  }

  if (physicalStrainPressure) {
    addRecommendation(
      items,
      "Ease Physical Strain",
      [
        "Use a 60-second breathing reset before demanding sessions.",
        "Hydrate and shorten continuous speaking or study windows."
      ],
      Number.isFinite(voice) && voice >= 80 ? "high" : "medium"
    );
  }

  if (supportMoodPressure) {
    addRecommendation(
      items,
      "Rebuild Support and Mood",
      [
        "Reach out to one trusted person or mentor today.",
        "Do one short mood-lifting activity for 10 to 15 minutes."
      ],
      Number.isFinite(sentimentRisk) && sentimentRisk >= 80 ? "high" : "medium"
    );
  }

  if (items.length < 2) {
    if (Number.isFinite(voice) && voice >= 60) {
      addRecommendation(
        items,
        "Protect Vocal Recovery",
        [
          "Speak a little slower in meetings and avoid long uninterrupted calls.",
          "Keep water nearby and pause briefly between speaking bursts."
        ],
        voice >= 80 ? "high" : "medium"
      );
    } else if (Number.isFinite(sentimentRisk) && sentimentRisk >= 60) {
      addRecommendation(
        items,
        "Rebalance Mood",
        [
          "Write down one controllable stressor and one next step.",
          "Take a short walk or stretch break before the day closes."
        ],
        sentimentRisk >= 80 ? "high" : "medium"
      );
    } else if (Number.isFinite(stress) && stress >= 60) {
      addRecommendation(
        items,
        "Protect Focus",
        [
          "Cap deep work blocks at 50 minutes before a reset.",
          "Avoid stacking more than one tough task back to back."
        ],
        stress >= 80 ? "high" : "medium"
      );
    }
  }

  return items.slice(0, 4);
}

exports.generateRecommendations = async (scores) => {
  const normalizedScores = {
    todayStressScore: clampScore(scores?.todayStressScore),
    todayVoiceScore: clampScore(scores?.todayVoiceScore),
    todaySentimentRisk: clampScore(scores?.todaySentimentRisk),
    todayStressInputs: scores?.todayStressInputs || null,
    todayAnalysisCount: Number(scores?.todayAnalysisCount) || 0
  };

  if (normalizedScores.todayAnalysisCount <= 0) {
    return {
      source: "rule-based",
      items: []
    };
  }

  return {
    source: "rule-based",
    items: buildRuleBasedRecommendations(normalizedScores)
  };
};
