const stressInputSchema = [
	{
		key: "anxiety_level",
		label: "Anxiety level",
		min: 0,
		max: 5
	},
	{
		key: "self_esteem",
		label: "Self esteem",
		min: 0,
		max: 5
	},
	{
		key: "mental_health_history",
		label: "Mental health history",
		min: 0,
		max: 5
	},
	{
		key: "depression",
		label: "Depression",
		min: 0,
		max: 5
	},
	{
		key: "headache",
		label: "Headache",
		min: 0,
		max: 5
	},
	{
		key: "blood_pressure",
		label: "Blood pressure",
		min: 0,
		max: 5
	},
	{
		key: "sleep_quality",
		label: "Sleep quality",
		min: 0,
		max: 5
	},
	{
		key: "breathing_problem",
		label: "Breathing problem",
		min: 0,
		max: 5
	},
	{
		key: "noise_level",
		label: "Noise level",
		min: 0,
		max: 5
	},
	{
		key: "living_conditions",
		label: "Living conditions",
		min: 0,
		max: 5
	},
	{
		key: "safety",
		label: "Safety",
		min: 0,
		max: 5
	},
	{
		key: "basic_needs",
		label: "Basic needs",
		min: 0,
		max: 5
	},
	{
		key: "academic_performance",
		label: "Academic performance",
		min: 0,
		max: 5
	},
	{
		key: "study_load",
		label: "Study load",
		min: 0,
		max: 5
	},
	{
		key: "teacher_student_relationship",
		label: "Teacher student relationship",
		min: 0,
		max: 5
	},
	{
		key: "future_career_concerns",
		label: "Future career concerns",
		min: 0,
		max: 5
	},
	{
		key: "social_support",
		label: "Social support",
		min: 0,
		max: 5
	},
	{
		key: "peer_pressure",
		label: "Peer pressure",
		min: 0,
		max: 5
	},
	{
		key: "extracurricular_activities",
		label: "Extracurricular activities",
		min: 0,
		max: 5
	},
	{
		key: "bullying",
		label: "Bullying",
		min: 0,
		max: 5
	}
];

function normalizeNumber(value, field) {
	if (value === "" || value === null || value === undefined) {
		throw new Error(`${field.label} is required.`);
	}

	const numberValue = Number(value);

	if (!Number.isFinite(numberValue)) {
		throw new Error(`${field.label} must be a valid number.`);
	}

	if (typeof field.min === "number" && numberValue < field.min) {
		throw new Error(`${field.label} must be at least ${field.min}.`);
	}

	if (typeof field.max === "number" && numberValue > field.max) {
		throw new Error(`${field.label} must be at most ${field.max}.`);
	}

	return numberValue;
}

function buildStressFeatureVector(payload) {
	if (Array.isArray(payload)) {
		if (payload.length !== stressInputSchema.length) {
			throw new Error(`Stress model expects exactly ${stressInputSchema.length} values.`);
		}

		return stressInputSchema.map((field, index) => normalizeNumber(payload[index], field));
	}

	if (!payload || typeof payload !== "object") {
		throw new Error("Stress input must be provided as an object.");
	}

	return stressInputSchema.map((field) => normalizeNumber(payload[field.key], field));
}

module.exports = {
	buildStressFeatureVector,
	stressInputSchema
};
